import {cabWeatherAvailable} from '../types/railWeather';
import {LauncherPresence} from '../services/LauncherPresence';
import {accountEndpoint} from '../services/accountEndpoint';
import {RailWeatherService} from '../services/RailWeatherService';
import {DiscordAccountService,DISCORD_TEST_ENDPOINT,DISCORD_PUBLIC_ENDPOINT} from '../services/DiscordAccountService';
import {SteamAccountService} from '../services/SteamAccountService';
import {AdminDownloadsService} from '../services/AdminDownloadsService';
import {GameCareerService} from '../services/GameCareerService';
import {readLocalGameStats} from '../services/steamGameStats';
import {RadioMetadataService} from '../services/RadioMetadataService';
import {takeoverOrigin} from '../services/takeoverOrigin';
import {CommunityRelay} from '../services/CommunityRelay';
import {DrivingJournal,cleanText} from '../services/DrivingJournal';
import {DriveCompletion,driveEndpoint} from '../services/DriveCompletion';
import {computeOnboard,DelayTracker} from '../services/onboard';
import {TrainRouteService} from '../services/TrainRouteService';
import {runtimeIdentity} from './runtimeIdentity';
import {net} from 'electron';
import {DlcService} from '../services/DlcService';
import { autoUpdater } from 'electron-updater';
import { AutomaticUpdates } from '../services/AutomaticUpdates';
import { app, dialog, ipcMain, BrowserWindow, powerMonitor, safeStorage, shell } from 'electron';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AppContext } from './appContext';
import type { CallChannel, IpcMap, Res } from '../types/ipc';
import { normalizeSettings } from '../services/settingsSchema';
import { MobileServer } from '../services/MobileServer';
import {LocalRecordings,encodeWav,gongSamples,type RecordingRequest} from '../services/localAudio';
import {playablePassengerStops} from '../services/seasonalAnnouncements';
import {isServiceAnnouncementId} from '../services/serviceAnnouncements';
import { MAX_TEXT } from '../services/TextToSpeechService';
import { ModError } from '../services/ModManager';

type Handler<C extends CallChannel> = (...args: IpcMap[C]['args']) => Promise<IpcMap[C]['result']> | IpcMap[C]['result'];

const str = (v: unknown, max: number, what: string): string => {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) throw new Error(`Neplatný argument „${what}“.`);
  return v;
};
const serverCode=(v:unknown)=>{const s=str(v,40,'server');if(!/^[\w-]+$/.test(s))throw Error('Neplatný server.');return s;};
const trainNumber=(v:unknown)=>{const s=str(v,12,'vlak');if(!/^\d+$/.test(s))throw Error('Neplatné číslo vlaku.');return s;};

export function registerCallIpc(ctx: AppContext, openDashboard: (server: string | null, train: string | null) => void, isTrusted: (e: Electron.IpcMainInvokeEvent) => boolean,stopDashboard:()=>void=()=>{},syncIcon:()=>void=()=>{}): TrainRouteService {
  const { settings, tracking, tts, mods, log } = ctx;
  const routes = new TrainRouteService(tracking,join(__dirname,'../../dist/data/rail-network.json'));
  const mobile = new MobileServer(tracking, join(__dirname, '../../dist'),undefined,undefined,(code,number)=>routes.get(code,number),{...runtimeIdentity,version:app.getVersion()});
  const dlc=new DlcService(async(url,init)=>{const r=await net.fetch(url,init);return {ok:r.ok,status:r.status,text:()=>r.text()};});

  const testChannel=runtimeIdentity.channel==='test';
  const localPresenceUrl=!app.isPackaged&&ctx.fixtures?process.env.SIMRAIL_PRESENCE_DEV_URL:undefined;
  const presenceFetch=net.fetch.bind(net) as typeof fetch;
  const presence=localPresenceUrl&&/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/v1\/presence$/.test(localPresenceUrl)
    ? new LauncherPresence(presenceFetch,localPresenceUrl)
    : app.isPackaged&&!testChannel&&!ctx.fixtures?new LauncherPresence(presenceFetch):null;
  let closing=false;
  app.once('before-quit',()=>{closing=true;presence?.setEnabled(false);});
  if(presence)void settings.get().then(saved=>{
    if(!closing)presence.setEnabled(saved.shareLauncherPresence);
  }).catch(()=>{});

  const testUpdateMessage='Testovací verze má vlastní data. Nové testovací sestavení připravujeme samostatně; veřejné aktualizace sem neinstalujeme.';
  const automaticUpdates=new AutomaticUpdates(testChannel?null:autoUpdater,!testChannel&&app.isPackaged&&!process.env.PORTABLE_EXECUTABLE_FILE,testChannel?testUpdateMessage:undefined);
  const updateTimer=setTimeout(()=>void automaticUpdates.check(),15000);
  const updateInterval=setInterval(()=>void automaticUpdates.check(),6*60*60*1000);
  app.on('before-quit',()=>{clearTimeout(updateTimer);clearInterval(updateInterval);});
  ipcMain.handle('update:status',e=>{if(!isTrusted(e))throw Error('Nepovolený odesílatel');return automaticUpdates.status();});
  ipcMain.handle('update:auto-check',e=>{if(!isTrusted(e))throw Error('Nepovolený odesílatel');return automaticUpdates.check();});
  ipcMain.handle('update:install',e=>{if(!isTrusted(e))throw Error('Nepovolený odesílatel');return automaticUpdates.install();});

  app.on('before-quit', () => mobile.stop());
  powerMonitor.on('suspend',()=>mobile.stop());
  const ok = <T>(data: T, message?: string): Res<T> => ({ ok: true, data, message });
  /** Obalí službu: chyby se zalogují a vrátí se srozumitelně v češtině, nikdy nespadne hlavní proces. */
  const safe = async <T>(scope: string, fn: () => Promise<T>): Promise<Res<T>> => {
    try { return ok(await fn()); }
    catch (e) { log.error(scope, 'operace selhala', e); return { ok: false, error: (e as Error).message }; }
  };
  const on = <C extends CallChannel>(channel: C, h: (...a: unknown[]) => unknown) => {
    ipcMain.handle(channel, async (e, ...args: unknown[]) => {
      if (!isTrusted(e)) throw new Error('Nepovolený odesílatel IPC');
      return h(...args);
    });
  };
  const modList = async () => mods.list();
  const bundledRecordings=app.isPackaged?join(process.resourcesPath,'recordings'):join(app.getAppPath(),'assets','recordings');
  const recordings=async()=>new LocalRecordings((await settings.get()).recordingsPath??bundledRecordings,bundledRecordings);
  // Stable accounts have a separate backend; TEST config never changes public or Discord endpoints.
  let accountPromise:Promise<SteamAccountService>|null=null;
  const account=()=>accountPromise??=(async()=>{
    let configured:unknown=null;
    if(testChannel&&!ctx.fixtures){try{configured=JSON.parse(await readFile(join(app.getPath('desktop'),'simrail-hub','.local-config','steam-test.json'),'utf8')).endpoint;}catch{/* explicit TEST activation only */}}
    const endpoint=accountEndpoint(runtimeIdentity.channel,!!ctx.fixtures,configured);
    return new SteamAccountService(ctx.db,{encrypt:text=>{if(!safeStorage.isEncryptionAvailable())throw Error('Šifrování Windows není dostupné.');return safeStorage.encryptString(text).toString('base64');},decrypt:text=>safeStorage.decryptString(Buffer.from(text,'base64'))},net.fetch.bind(net) as typeof fetch,url=>shell.openExternal(url),endpoint);
  })();
  let discordIdentity:DiscordAccountService|null=null;
  const discord=()=>discordIdentity??=new DiscordAccountService(ctx.db,{encrypt:text=>{if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable.');return safeStorage.encryptString(text).toString('base64');},decrypt:text=>safeStorage.decryptString(Buffer.from(text,'base64'))},net.fetch.bind(net) as typeof fetch,url=>shell.openExternal(url),!ctx.fixtures&&(testChannel||runtimeIdentity.channel==='stable'),Date.now,testChannel?DISCORD_TEST_ENDPOINT:DISCORD_PUBLIC_ENDPOINT);
  // Career actions share a single local queue. No renderer can submit XP or a location sample.
  let careerQueue:Promise<unknown>=Promise.resolve(),careerPulsePending=false;
  const careerSerial=<T>(fn:()=>Promise<T>):Promise<T>=>{const next=careerQueue.then(fn,fn);careerQueue=next.catch(()=>{});return next;};
  const careerOpt=()=>!ctx.fixtures&&(testChannel||runtimeIdentity.channel==='stable');
  const gameCareer=new GameCareerService(ctx.db,readLocalGameStats);
  let gameQueue:Promise<unknown>=Promise.resolve();
  const gameSerial=<T>(fn:()=>Promise<T>):Promise<T>=>{const next=gameQueue.then(fn,fn);gameQueue=next.catch(()=>{});return next;};
  const gameIdentity=async()=>!testChannel||ctx.fixtures?null:(await account()).verifiedSteamId();
  on('game-career:status',()=>safe('game-career',()=>gameSerial(async()=>testChannel?gameCareer.status(await gameIdentity()):{enabled:false,steamId:null,stats:null,reason:null,history:[],notice:null})));
  on('game-career:dismiss',id=>safe('game-career',()=>gameSerial(async()=>{const identity=await gameIdentity();if(identity)gameCareer.dismiss(identity,cleanText(id,36));return null;})));
  const startGameCareer=(id:string,kind:import('../types/career').CareerKind,server:string,target:string)=>{if(testChannel&&!ctx.fixtures)void gameSerial(async()=>{const identity=await gameIdentity();if(identity)gameCareer.start(identity,id,kind,server,target);}).catch(()=>{});};
  const endGameCareer=(id:string)=>{if(testChannel&&!ctx.fixtures)void gameSerial(async()=>{const identity=await gameIdentity();if(identity)await gameCareer.end(identity,id);}).catch(()=>{});};
  const startCareer=(id:string,kind:import('../types/career').CareerKind,server:string,target:string)=>{startGameCareer(id,kind,server,target);if(careerOpt())void careerSerial(()=>discord().careerStart(id,kind,server,target)).catch(()=>{});};
  const endCareer=(id:string)=>{endGameCareer(id);if(careerOpt())void careerSerial(()=>discord().careerEnd(id)).catch(()=>{});};
  on('career:status',()=>safe('career',async()=>discord().careerStatus()));
  on('career:link',()=>safe('career',async()=>careerSerial(async()=>{
   if(!careerOpt())throw Error('Kariéra není v této instalaci aktivní.');
   const endpoint=testChannel?'https://simrail-hub-accounts-test.suslik-kuba.workers.dev':'https://simrail-hub-accounts.suslik-kuba.workers.dev';
   return discord().careerLink((await account()).careerProof(endpoint));
  })));
  on('career:delete',confirmed=>safe('career',async()=>{if(confirmed!==true)throw Error('Potvrď smazání kariéry.');return careerSerial(()=>discord().careerDelete());}));
  on('career:dismiss',()=>safe('career',async()=>discord().dismissCareerNotice()));
  on('career:finish',id=>safe('career',async()=>{const j=(await journal()).status();if(j.drive?.id===id||j.duty?.id===id)throw Error('Nejdřív ukonči evidenci jízdy či směny.');return careerSerial(()=>discord().careerEnd(cleanText(id,36)));}));
  const careerTimer=setInterval(()=>{if(!careerOpt()||!discordIdentity||!journalPromise||careerPulsePending)return;careerPulsePending=true;void careerSerial(async()=>{
   const state=(await journal()).status();const active=(await discord().careerStatus()).data?.active;
   if(active&&(state.duty?.id===active.id||!state.interrupted&&state.drive?.id===active.id))await discord().careerPulse(active.id);
  }).catch(()=>{}).finally(()=>{careerPulsePending=false;});},30000);
  app.once('before-quit',()=>clearInterval(careerTimer));
  const adminDownloads=new AdminDownloadsService(net.fetch.bind(net) as typeof fetch);
  const adminAuthorized=()=>testChannel&&!ctx.fixtures?discord().testOwnerAuthorized():Promise.resolve(false);
  on('admin:access',()=>safe('admin',adminAuthorized));
  on('admin:downloads',()=>safe('admin',async()=>{if(!await adminAuthorized())throw Error('Administrator access required');return adminDownloads.get();}));
  on('discord:status',()=>safe('discord-identity',async()=>discord().status()));
  on('discord:connect',()=>safe('discord-identity',async()=>discord().connect()));
  on('discord:verify-community',()=>safe('discord-identity',async()=>discord().connect(true)));
  on('discord:community',()=>safe('discord-identity',async()=>discord().communityMembers()));
  on('discord:visibility',value=>safe('discord-identity',async()=>{if(typeof value!=='boolean')throw Error('Invalid visibility');return discord().membershipVisibility(value);}));
  on('discord:logout',()=>safe('discord-identity',async()=>discord().logout()));
  on('discord:social',action=>safe('discord-identity',async()=>discord().socialAction(action)));
  on('discord:delete',()=>safe('discord-identity',async()=>discord().deleteAccount()));
  on('account:refresh',()=>safe('steam-account',async()=> (await account()).status(true)));
  on('account:status',()=>safe('steam-account',async()=> (await account()).status()));
  on('account:connect',()=>safe('steam-account',async()=> (await account()).connect()));
  on('account:logout',()=>safe('steam-account',async()=> (await account()).logout()));
  on('account:visibility',value=>safe('steam-account',async()=>{if(typeof value!=='boolean')throw Error('Neplatná viditelnost profilu.');return (await account()).visibility(value);}));
  on('account:ranking',period=>safe('steam-account',async()=>{if(!['week','month','all'].includes(String(period)))throw Error('Neplatné období.');return (await account()).ranking(period as import('../types/steamAccount').RankingPeriod);}));
  on('account:end-active',()=>safe('steam-account',async()=> (await account()).endActive()));
  let accountPulseBusy=false;
  const accountTimer=setInterval(()=>{if(!accountPromise||accountPulseBusy)return;accountPulseBusy=true;void accountPromise.then(a=>a.pulse()).catch(()=>{/* account recording must not affect the train or announcements */}).finally(()=>{accountPulseBusy=false;});},60000);
  app.once('before-quit',()=>{if(accountTimer)clearInterval(accountTimer);});
  let community:CommunityRelay|null=null;
  let journalPromise:Promise<DrivingJournal>|null=null;
  const dryRun=testChannel||ctx.fixtures;
  const completion=new DriveCompletion();
  let checkingCompletion=false,lastCompletionCheck=0;
  const journal=()=>journalPromise??=(async()=>{
    if(!dryRun)community=new CommunityRelay(ctx.db,{encrypt:text=>{if(!safeStorage.isEncryptionAvailable())throw Error('Šifrování Windows není dostupné.');return safeStorage.encryptString(text).toString('base64');},decrypt:text=>safeStorage.decryptString(Buffer.from(text,'base64'))},net.fetch.bind(net) as typeof fetch,url=>shell.openExternal(url));
    const service=new DrivingJournal(
      ctx.db,true,(payload,event)=>community?community.send(payload,event):Promise.resolve({kind:'sent',messageId:'dry-run-'+event.id}),
      Date.now,dryRun?'driving.journal.dry-run.v1':undefined
    );
    app.once('before-quit',()=>service.dispose());return service;
  })();
  async function checkDriveEnd(service:DrivingJournal){
    const status=service.status(),drive=status.drive;
    if(!drive||status.interrupted||!drive.endpoint||!drive.driverSteamId){completion.reset();return;}
    if(checkingCompletion||Date.now()-lastCompletionCheck<4500)return;
    checkingCompletion=true;
    lastCompletionCheck=Date.now();
    try{
      const sample=await tracking.getDetail(drive.server,drive.number);
      if(service.status().drive?.id!==drive.id)return;
      const end=completion.observe(drive,sample.ok?sample.data:null,Date.now());
      if(!end)return;
      service.endDrive(drive.id,end.location,true,'',null,end.endedAt);
        endCareer(drive.id);
      if(!dryRun)void account().then(a=>a.end(drive.id)).catch(()=>{});
    }catch{completion.reset();}finally{checkingCompletion=false;}
  }
  const object=(raw:unknown)=>{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Neplatné zadání evidence.');return raw as Record<string,unknown>;};
  const drivingStatus=async()=>{const service=await journal();void checkDriveEnd(service);return {...service.status(),dryRun,connection:community?await community.status():{mode:'disabled' as const,verified:service.status().configured,pending:false,error:null}};};
  on('duty:start',raw=>safe('duty',async()=>{
    const q=object(raw),id=cleanText(q.id,36),nickname=cleanText(q.nickname,80),server=serverCode(q.server),station=cleanText(q.station,150);
    if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))throw Error('Neplatné potvrzení služby.');
    const stations=await tracking.getStations(server);
    if(stations.filter(s=>s.name===station).length!==1)throw Error('Stanici na zvoleném serveru nelze jednoznačně ověřit.');
    const service=await journal();
    const status=service.startDuty({nickname,server,station},id,dryRun||community?.isVerified()===true);if(status.duty?.id===id)startCareer(id,'duty',server,station);return status;
  }));
  on('duty:end',id=>safe('duty',async()=>{
    const service=await journal();
    const status=service.endDuty(cleanText(id,36),dryRun||community?.isVerified()===true);endCareer(cleanText(id,36));return status;
  }));
  on('driving:status',()=>safe('driving',drivingStatus));
  on('driving:connect',()=>safe('driving',async()=>{await journal();if(community)await community.connect();return drivingStatus();}));
  on('driving:resume',id=>safe('driving',async()=>(await journal()).resume(cleanText(id,100))));
  on('driving:retry',(id,confirmed)=>safe('driving',async()=>(await journal()).retry(cleanText(id,100),confirmed===true)));
  on('driving:start',raw=>safe('driving',async()=>{
    const q=object(raw),nickname=cleanText(q.nickname,80),server=serverCode(q.server),number=trainNumber(q.number);await journal();community?.ensureReady();
    const result=await tracking.getDetail(server,number);if(!result.ok||!result.data.train)throw Error('Vlak nyní není dostupný. Ověř jeho číslo a server.');
    const detail=result.data,t=detail.train!;if(q.runId!==null&&(typeof q.runId!=='string'||q.runId!==t.runId))throw Error('Spoj se mezitím změnil. Vyber vlak znovu.');
    const origin=takeoverOrigin(detail);
    if(origin.originSource==='unavailable')throw Error('Pro převzetí chybí čerstvá data vlaku.');
    const driverSteamId=t.type==='user'&&/^\d{17}$/.test(t.steamId??'')?t.steamId!:undefined;
    const announcementEnd=q.announcementEnd===undefined?undefined:cleanText(q.announcementEnd,150);
    if(announcementEnd&&!playablePassengerStops(detail.timetable?.points??[]).some(stop=>stop.name===announcementEnd&&stop.index>=(t.timetableIndex??0)&&stop.name!==origin.origin))throw Error('Zvolená zastávka pro rozloučení už není před vlakem.');
    const status=(await journal()).startDrive({nickname,server,number,runId:t.runId,driverSteamId,endpoint:driveEndpoint(detail),from:detail.timetable?.startStation??t.startStation??'Neuvedeno',to:detail.timetable?.endStation??t.endStation??'Neuvedeno',...origin,...(announcementEnd?{announcementEnd}:{})});
    if(status.drive)startCareer(status.drive.id,'ride',server,number);
      if(!dryRun&&status.drive){const id=status.drive.id;void account().then(a=>a.start(id,server,number)).catch(()=>{/* optional statistics cannot fail a confirmed takeover */});}return status;
  }));
  on('driving:end',raw=>safe('driving',async()=>{
    const q=object(raw),id=cleanText(q.id,100),location=cleanText(q.location,150),note=q.note===''?'':cleanText(q.note,500),service=await journal(),active=service.status().drive;let verified=false;
    if(active){const d=await tracking.getDetail(active.server,active.number);if(d.ok&&d.data.train&&d.data.train.runId===active.runId){const model=computeOnboard({train:d.data.train,timetable:d.data.timetable,stations:d.data.stations,nowSod:d.data.serverSod,tracker:new DelayTracker(),connection:Date.now()-d.data.fetchedAt<15000?'live':'stale'});verified=model.connection==='live'&&model.current===location;}}
    const delay=typeof q.delayMin==='number'&&Number.isFinite(q.delayMin)&&Math.abs(q.delayMin)<=720&&typeof q.delayAt==='number'&&Math.abs(Date.now()-q.delayAt)<=15000?q.delayMin:null;
    const status=service.endDrive(id,location,verified,note,delay);endCareer(id);if(!dryRun)await account().then(a=>a.end(id)).catch(()=>{/* journal delivery is independent */});return status;
  }));
  on('dlc:list',region=>safe('dlc',()=>dlc.get(typeof region==='string'?region:'cz')));
  const radioMetadata=new RadioMetadataService(net.fetch.bind(net) as typeof fetch);
  on('radio:now-playing',id=>safe('radio',()=>radioMetadata.get(typeof id==='string'?id:'')));
  on('audio:radio',closing=>safe('audio',async()=>(await recordings()).radioCue(closing===true)));
  on('audio:gong',()=>safe('audio',async()=>encodeWav(gongSamples())));
  on('recordings:status',()=>safe('audio',async()=>(await recordings()).status()));
  on('recordings:choose',()=>safe('audio',async()=>{const choice=await dialog.showOpenDialog({title:'Složka soukromých nahrávek',properties:['openDirectory'],defaultPath:join(app.getPath('desktop'),'simrail-hub','hlaseni')});if(choice.canceled||!choice.filePaths[0])return null;await settings.update({recordingsPath:choice.filePaths[0]});return (await recordings()).status();}));
  on('recordings:render',(raw,gong)=>safe('audio',async()=>{if(!raw||typeof raw!=='object')throw Error('Neplatné hlášení.');const q=raw as RecordingRequest;if(q.service!==undefined&&!isServiceAnnouncementId(q.service))throw Error('Neplatná nahrávka.');if(!['next-station','approaching','arrived','terminal','delay'].includes(q.kind)||typeof q.isFreight!=='boolean'||(q.station!==null&&typeof q.station!=='string')||(q.trainNumber!==null&&typeof q.trainNumber!=='string'))throw Error('Neplatné hlášení.');if(q.holiday!=null&&q.holiday!=='christmas'&&q.holiday!=='new-year')throw Error('Neplatný svátek hlášení.');if(q.welcome!==undefined&&(!q.welcome||typeof q.welcome!=='object'||![q.welcome.via,q.welcome.destination].every(name=>name===null||typeof name==='string'&&name.length<=160)||![null,'restaurant','minibar'].includes(q.welcome.hospitality)))throw Error('Neplatná trasa uvítání.');return (await recordings()).render(q,gong===true);}));


  const weather=new RailWeatherService((url,init)=>net.fetch(url,init));
  on('weather:nearby',(lat,lon)=>safe('počasí',async()=>cabWeatherAvailable(process.platform)?weather.get(lat,lon):null));
  on('presence:count',()=>presence?.count()??null);
  on('settings:get', () => settings.get());
  on('settings:update', async (patch) => {
    if (typeof patch !== 'object' || patch === null) throw new Error('Neplatná nastavení.');
    const updated=await settings.update(patch as never);
    if(!closing)presence?.setEnabled(updated.shareLauncherPresence);
    if(!closing && 'winter' in patch)syncIcon();
    return updated;
  });
  on('stations:display',(code,name,operations)=>safe('station-display',()=>tracking.getStationDisplay(serverCode(code),str(name,200,'stanice'),operations===true)));
  on('stations:board', (code, name) => safe('stations', () => tracking.getStationBoard(serverCode(code),str(name,200,'stanice'))));
  on('stations:list', (code) => safe('stations', async () => {const notes:string[]=[];const data=await tracking.getStations(serverCode(code),notes);if(notes.length)throw Error(notes.join(' '));return data;}));
  on('mobile:start', (code, train) => safe('mobile', () => mobile.start(serverCode(code), trainNumber(train))));
  on('mobile:stop', () => safe('mobile', async () => { mobile.stop(); return null; }));
  on('trains:spawns',code=>safe('spawn-list',()=>tracking.getSpawns(serverCode(code))));
  on('trains:clock',code=>safe('clock',()=>tracking.getClock(serverCode(code))));
  on('trains:list', (code) => tracking.getTrains(serverCode(code)));
  on('trains:route',(code,num)=>safe('trasa',()=>routes.get(serverCode(code),trainNumber(num))));
  on('dashboard:stop',()=>safe('okno',async()=>{stopDashboard();return null;}));
  on('trains:detail', (code, num) => tracking.getDetail(serverCode(code), trainNumber(num)));

  on('tts:status', () => safe('tts', () => tts.status()));
  on('tts:install-piper', () => safe('tts', async () => { await tts.installPiper(ctx.broadcastProgress); return null; }));
  on('tts:install-voice', (id) => safe('tts', async () => { await tts.installVoice(str(id, 60, 'hlas'), ctx.broadcastProgress); return null; }));
  on('tts:synthesize', (text, voice, rate) => safe('tts', () => tts.synthesize(str(text, MAX_TEXT, 'text'), str(voice, 60, 'hlas'), typeof rate === 'number'&&Number.isFinite(rate) ? rate : 1)));
  on('tts:clear-cache', () => safe('tts', () => tts.clearCache()));
  on('dict:list', () => safe('dict', async () => tts.listPronunciations()));
  on('dict:set', (w, s) => safe('dict', async () => { tts.setPronunciation(str(w, 80, 'slovo'), str(s, 80, 'výslovnost')); return null; }));
  on('dict:delete', (w) => safe('dict', async () => { tts.deletePronunciation(str(w, 80, 'slovo')); return null; }));

  on('mods:list', () => safe('mods', modList));
  on('mods:import', () => safe('mods', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    const r = await dialog.showOpenDialog(win, { title: 'Importovat modifikaci', properties: ['openFile'], filters: [{ name: 'Modifikace SimRail Hub (ZIP)', extensions: ['zip'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    if ((await stat(r.filePaths[0])).size > 1_000_000) throw new ModError('Archiv je příliš velký (max. 1 MB).');
    await mods.importArchive(new Uint8Array(await readFile(r.filePaths[0])));
    return modList();
  }));
  on('mods:set-enabled', (id, en) => safe('mods', async () => { await mods.setEnabled(str(id, 64, 'id'), en === true); return modList(); }));
  on('mods:uninstall', (id) => safe('mods', async () => { await mods.uninstall(str(id, 64, 'id')); return modList(); }));
  on('mods:backup', () => safe('mods', () => mods.backup()));
  on('mods:backups', () => safe('mods', () => mods.listBackups()));
  on('mods:restore', (name) => safe('mods', () => mods.restore(str(name, 80, 'záloha'))));
  on('mods:active', () => safe('mods', () => mods.active()));

  on('dashboard:open', (server, train) => safe('okno', async () => { openDashboard(server===null?null:serverCode(server),train===null?null:trainNumber(train)); return null; }));

  on('diag:info', () => ({
    appVersion: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
    platform: process.platform, arch: process.arch, fixtures: ctx.fixtures, userData: ctx.paths.userData, logFile: log.path, dbFile: ctx.paths.db, modsDir: ctx.paths.mods
  }));
  on('diag:export-logs', () => safe('diag', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    const r = await dialog.showSaveDialog(win, { title: 'Exportovat logy', defaultPath: join(app.getPath('documents'), `simrail-hub-log-${Date.now()}.txt`), filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return null;
    const s = normalizeSettings(await settings.get());
    const header = `SimRail Hub ${app.getVersion()} | Electron ${process.versions.electron} | ${process.platform} ${process.arch}\nNastavení (bez osobních údajů): téma=${s.theme}, obnovení=${s.dataRefreshSeconds}s, TTS=${s.announcements.engine}\n${'-'.repeat(60)}\n`;
    await writeFile(r.filePath, header + log.read());
    return r.filePath;
  }));
  on('update:check', async () => testChannel?{status:'unconfigured',message:testUpdateMessage}:ctx.updates.check((await settings.get()).updates.repo));
  return routes;
}
