import {CabWeather} from '@/components/CabWeather';
import {CabDisplay} from '@/components/CabDisplay';
import {CabRadio} from '@/components/CabRadio';
import {CategoryGuideButton} from '@/components/CategoryGuideButton';
import {InstrumentDisplay,InstrumentVehicle} from '@/components/InstrumentDisplay';
import {useMusicRadio} from '@/stores/musicRadio';
import {AppDialog} from '@/components/AppDialog';
import {MusicRadioMini} from '@/components/MusicRadioMini';
import {trainCategory} from '@/services/trainCategory';
import {fmtSod} from '@/services/onboard';
import '../styles/instrumentDisplay.css';
import {SteamDrivingNotice} from '@/components/SteamDrivingNotice';
import {TrainTelemetry} from '@/components/TrainTelemetry';
import type {ServiceAnnouncementId} from '@/services/serviceAnnouncements';
import {takeoverOrigin} from '@/services/takeoverOrigin';
import {DrivingButton} from '@/components/DrivingControls';
import {useSteamAccount} from '@/stores/steamAccount';
import {useDriving} from '@/stores/driving';
import {MusicRadioButton} from '@/components/MusicRadio';
import {playablePassengerStops} from '@/services/seasonalAnnouncements';
import {AutomaticServices} from '@/services/automaticServices';
import {useOnboardRoute} from '@/hooks/useOnboardRoute';
import {useDispatcher} from '@/hooks/useDispatcher';
import {useDispatcherState} from '@/stores/dispatcher';
import {OnboardMap} from '@/components/OnboardMap';
import {DispatcherPanel} from '@/components/DispatcherPanel';
import {ScheduleDialog} from '@/components/ScheduleDialog';
import {useJourneyLibrary} from '@/stores/journeyLibrary';
import {TrainPicker} from '@/components/TrainPicker';
import {JourneyPanel} from '@/components/JourneyPanel';
import {useVisualActivity} from '@/hooks/useVisualActivity';
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { ArrowDown, Ellipsis, ExternalLink, Map as MapIcon, Radio, Volume2, X, List, MapPin, Megaphone, Pause, Play, RotateCcw, SkipForward, Square, TrainFront, TriangleAlert, Wifi, WifiOff } from 'lucide-react';
import {ServiceAnnouncementPanel} from '@/components/ServiceAnnouncementPanel';
import { MobilePairing } from '@/components/MobilePairing';
import { VehicleCard } from '@/components/VehicleCard';
import { useTrainFeed, type FeedSource } from '@/hooks/useTrainFeed';
import { useSelection } from '@/stores/selection';
import { pickDefaultServer } from '@/services/serverPrefs';
import { useServers } from '@/stores/servers';
import { useSettings } from '@/stores/settings';
import { useDemo } from '@/stores/demo';
import { useAnnouncer } from '@/stores/announcer';
import { AnnouncementTrigger, type AnnKind } from '@/services/announcements';
import type { DelayClass, OnboardModel } from '@/services/onboard';
import type { Train } from '@/types/trains';
import { isFreightTrain } from '@/services/trainPurpose';

const NA = 'Nedostupné';
const DELAY_TEXT: Record<DelayClass, string> = { none: 'text-slate-400', ontime: 'text-slate-200', early: 'text-emerald-300', late: 'text-amber-300', verylate: 'text-red-300' };

function Conn({ c }: { c: OnboardModel['connection'] }) {
  const map = { live: ['Online', 'text-emerald-300', Wifi], stale: ['Zastaralá data', 'text-amber-300', WifiOff], lost: ['Spojení ztraceno', 'text-red-300', WifiOff], demo: ['DEMO', 'text-amber-300', Wifi] } as const;
  const [label, cls, Icon] = map[c];
  return <span className={`inline-flex items-center gap-1.5 text-xs ${cls}`}><Icon size={14} />{label}</span>;
}

function Station({ label, value, tone }: { label: string; value: string | null; tone?: string }) {
  return (
    <div className="panel rounded-xl px-4 py-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 truncate text-base font-semibold ${value ? tone ?? 'text-white' : 'text-slate-500'}`}>{value ?? NA}</div>
    </div>
  );
}

export function DashboardPage({ standalone = false, active = true, presentation='dashboard' }: { standalone?: boolean; active?:boolean;presentation?:'dashboard'|'map' }) {
  const sel = useSelection();
  const [workspace,setWorkspace]=useState(false),[showPicker,setShowPicker]=useState(false),[showTools,setShowTools]=useState(false),[instrumentPanel,setInstrumentPanel]=useState<'announcements'|'map'|'radio'|'schedule'|'dispatcher'|'technical'|null>(null);
  const radio=useMusicRadio();
  const [minimapAvailable,setMinimapAvailable]=useState(false);
  useEffect(()=>{let alive=true;void window.simrailHub!.getAppInfo().then(info=>{if(alive){setWorkspace(info.channel==='test'||info.channel==='stable');setMinimapAvailable((info.channel==='test'||info.channel==='stable')&&info.platform==='win32');}}).catch(()=>undefined);return()=>{alive=false;};},[]);
  const activeDrive=useDriving(s=>s.data?.interrupted?null:s.data?.drive);
  const steamId=useSteamAccount(s=>s.data?.connected?s.data.profile?.steamId:null);
  const { snapshot, refresh } = useServers();
  const settings = useSettings((s) => s.settings);
  const updateSettings = useSettings((s) => s.update);
  const demo = useDemo();
  const ann = useAnnouncer();
  const [showSchedule,setShowSchedule]=useState(false);
  const closeSchedule=useCallback(()=>setShowSchedule(false),[]);
  const dispatch=useDispatcherState();
  const [trainsAt,setTrainsAt]=useState(0);
  const [showPassed, setShowPassed] = useState(false);
  const visual=useVisualActivity();
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{if(!active||!visual)return;setNow(Date.now());const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id);},[active,visual]);
  const activeRow = useRef<HTMLLIElement>(null);
  const [trains, setTrains] = useState<Train[]>([]);
  const [listError, setListError] = useState<string | null>(null);

  // Reused OBS windows receive a new hash without necessarily remounting React.
  useEffect(() => {
    if (!standalone) return;
    const readSource=()=>{
      const q=new URLSearchParams(location.hash.split('?')[1]??''),server=q.get('server');
      useSelection.getState().set(server==='demo'?{mode:'demo',train:null}:{mode:'live',server,train:q.get('train')});
    };
    readSource();window.addEventListener('hashchange',readSource);
    return()=>window.removeEventListener('hashchange',readSource);
  }, [standalone]);

  useEffect(() => { void refresh(false); void ann.reloadContent(); }, [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const servers = useMemo(() => (snapshot?.servers ?? []).filter((s) => s.active), [snapshot]);
  const server = sel.server ?? pickDefaultServer(servers, settings.selectedServer);

  useEffect(() => {
    if (sel.mode !== 'live' || !server || standalone&&presentation!=='map') return;
    let alive = true;
    const run = async () => {
      try { const r = await window.simrailHub!.call('trains:list', server); if (!alive) return; if (r.ok) { setTrains(r.data.trains);setTrainsAt(r.data.fetchedAt); setListError(null); } else setListError(r.error); }
      catch (e) { if (alive) setListError((e as Error).message); }
    };
    void run(); const id = setInterval(run, 10_000);
    return () => { alive = false; clearInterval(id); };
  }, [sel.mode, server, standalone,presentation]);

  const src: FeedSource = { mode: sel.mode, server, train: sel.train };
  const feed = useTrainFeed(src);
  const m = feed.model;
  const minimapTrain=sel.mode==='live'&&feed.detail?.train?.number===sel.train&&feed.detail.train?.serverCode===server
   ?feed.detail.train:null;
  const pinMinimap=async()=>{
   if(!minimapTrain)return;
   setShowTools(false);
   try{
    const {serverCode,number,id,runId,steamId}=minimapTrain;
    const result=await window.simrailHub!.call('minimap:window','pin',{server:serverCode,number,id,runId,driver:steamId??null});
    if(!result.ok)setListError(result.error);
   }catch(error){setListError((error as Error).message);}
  };
  const isDemo = sel.mode === 'demo';
  const currentIndex = m?.rows.find(r => r.status === 'target')?.index;
  const scrollSchedule=useCallback(()=>{const row=activeRow.current,dialog=row?.closest('dialog');if(row&&dialog)dialog.scrollTo({top:dialog.scrollTop+row.getBoundingClientRect().top-dialog.getBoundingClientRect().top-dialog.clientHeight/2,behavior:'smooth'});},[]);
  useEffect(() => { if(active&&visual&&showSchedule)scrollSchedule(); }, [currentIndex,active,visual,showSchedule,scrollSchedule]);

  // automatická hlášení
  const trigger = useRef(new AnnouncementTrigger());
  const serviceTrigger=useRef(new AutomaticServices());
  const [availableServices,setAvailableServices]=useState<ServiceAnnouncementId[]>([]);
  useEffect(()=>{let alive=true;const refresh=()=>{void window.simrailHub!.call('recordings:status').then(r=>{if(alive)setAvailableServices(r.ok?r.data.services.filter(s=>s.available).map(s=>s.id):[]);}).catch(()=>{if(alive)setAvailableServices([]);});};
    setAvailableServices([]);refresh();const timer=setInterval(refresh,60000);return()=>{alive=false;clearInterval(timer);};
  },[settings.recordingsPath]);

  const [disabled, setDisabled] = useState<string[]>([]);
  useEffect(() => { trigger.current.reset(); }, [sel.mode, server, sel.train]);
  const auto = settings.announcements.auto;
  useEffect(()=>{if(!auto)useAnnouncer.getState().suspendPassengers();},[auto]);
  useEffect(()=>{if(m?.connection==='lost'||m?.connection==='stale')useAnnouncer.getState().stop();},[m?.connection]);
  const detail = feed.detail;
  const announcementStops=[...new Set(playablePassengerStops(detail?.timetable?.points??[]).filter(point=>point.index>=(detail?.train?.timetableIndex??0)&&point.name!==m?.current).map(point=>point.name))];
  const onboardRoute=useOnboardRoute(server,m?detail?.train??null:null,!isDemo);
  useDispatcher(server,detail,m,trains,trainsAt,onboardRoute.route,standalone,isDemo);
  useEffect(()=>{if(!standalone&&!isDemo&&server&&m&&detail?.train)useJourneyLibrary.getState().observe(server,detail.train,m);},[standalone,isDemo,server,m,detail]);
  useEffect(()=>{if(standalone)return;return()=>useJourneyLibrary.getState().finish();},[standalone,server,sel.train,sel.mode]);
  const freight = !isDemo && isFreightTrain(detail?.train);
  useEffect(() => { ann.resetRun(); }, [sel.mode,server,sel.train,freight]); // stop queued speech when switching to freight
  useEffect(() => {
    if (standalone || !auto || freight || !m || m.connection==='stale'||m.connection==='lost'||!detail?.train) { setDisabled([]); return; }
    const runKey = `${isDemo ? 'demo' : server}:${detail.train.runId ?? detail.train.number}`;
    ann.reconcile(m.current??m.next,m.delayKind==='observed'?m.delayMin:null);
    const r = trigger.current.update({ runKey, index: m.rows.find(row=>row.standing)?.index??detail.train.timetableIndex, speedKmh: detail.train.speedKmh, distToNextStopM: m.current?(m.distanceToCurrentStopM??m.distanceToNextStopM):m.distanceToNextStopM, points: detail.timetable?.points ?? [], destination:detail.timetable?.endStation??detail.train.endStation, delayMin: m.delayKind === 'observed' ? m.delayMin : null });
    setDisabled(r.disabled);
    for (const e of r.events) ann.announce(`${runKey}:${e.key}`, e.kind, { pointId:e.pointId, station: e.station, delayMin: e.delayMin, trainNumber:detail.train.number,isFreight:freight,automatic:true,gameOverlay:!isDemo });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, auto, freight]);

  useEffect(()=>{
    if(standalone)return;
    const train=detail?.train;
    if(!train||!m){serviceTrigger.current.reset();return;}
    const manualDrive=activeDrive&&activeDrive.server===server&&activeDrive.number===train.number&&(!activeDrive.runId||activeDrive.runId===train.runId)?activeDrive:null;
    const driver=isDemo||!!manualDrive||!!steamId&&steamId===train.steamId;
    const run=`${isDemo?'demo':server}:${train.runId??train.number}:${manualDrive?.id??(driver?'driver':'watch')}`;
    const events=serviceTrigger.current.update({run,train,points:detail.timetable?.points??[],model:m,serverSod:detail.serverSod,fetchedAt:detail.fetchedAt,enabled:auto&&settings.announcements.recorded,freight,options:{...settings.announcements,welcome:driver&&settings.announcements.welcome},availableServices,driver,destination:detail.timetable?.endStation,announcementEnd:manualDrive?.announcementEnd});
    for(const event of events)ann.automaticService(run+':service:'+event.key,event.ids,event.valid,event.complete,event.welcome,event.holiday,event.priority);
  },[standalone,detail,m,auto,freight,isDemo,server,settings.announcements,ann.automaticService,availableServices,activeDrive,steamId]);


  const manual = useCallback((kind: AnnKind) => {
    if (!m || freight) return;
    const station = kind === 'arrived' ? m.current ?? m.next : m.next;
    const point=detail?.timetable?.points.find(p=>p.name===station&&p.index===(m.rows.find(r=>r.standing&&r.name===station)?.index??m.rows.find(r=>r.passengerStop&&r.name===station&&r.status!=='passed')?.index));
    ann.announce(`manual:${Date.now()}`, kind, { pointId:point?.pointId, station, delayMin: m.delayMin ?? undefined,trainNumber:m.trainNumber,isFreight:freight });
  }, [m, ann, freight, detail]);

  useEffect(()=>{if(!standalone&&!isDemo&&m&&detail?.train&&feed.updatedAt)useDriving.getState().observe({server:detail.train.serverCode,number:detail.train.number,runId:detail.train.runId,station:m.current,previous:m.previous,next:m.next,delay:m.delayKind==='observed'?m.delayMin:null,at:feed.updatedAt});},[standalone,isDemo,m,detail,feed.updatedAt]);
  const stopWatchingNow=()=>{
    ann.stop();ann.resetRun();trigger.current.reset();demo.setRunning(false);
    sel.set({mode:'live',train:null});
    void window.simrailHub!.call('mobile:stop').catch(()=>undefined);
    void window.simrailHub!.call('dashboard:stop').catch(()=>undefined);
  };

  const stopWatching=()=>{const journal=useDriving.getState();if(journal.data?.drive){journal.openEnd(stopWatchingNow);return;}stopWatchingNow();};

  const displayedSod=typeof detail?.serverSod==='number'?Math.floor(detail.serverSod+((m?.connection==='live'||isDemo)?Math.max(0,now-detail.fetchedAt)/1000:0)):null;
  const serverClock=displayedSod===null?'—':fmtSod(displayedSod)+':'+String(((displayedSod%60)+60)%60).padStart(2,'0');
  const field = 'rounded-lg border border-line bg-ink-800 px-3 py-1.5 text-sm text-slate-200 outline-none focus:border-sky-brand';

  const openPanel=async(kind:'map'|'radio')=>{try{const r=await window.simrailHub!.call('panel:open',kind,isDemo?'demo':server,sel.train);if(!r.ok)setListError(r.error);}catch(e){setListError((e as Error).message);}};
  const announcementPanel=m?(<div className={'onboard-announcements '+(workspace?'instrument-announcements ':'')+'panel rounded-2xl p-4 text-sm'}>
                <div className="mb-3 flex items-center gap-2 font-medium text-white"><Megaphone size={15} className="text-sky-soft" /> Hlášení</div>
                {workspace&&!standalone&&<div className="instrument-volume-controls"><label>Hlasitost hlášení <output>{Math.round(settings.announcements.volume*100)} %</output><input aria-label="Hlasitost hlášení v palubním počítači" type="range" min="0" max="1" step="0.01" value={settings.announcements.volume} onChange={e=>void updateSettings({announcements:{volume:Number(e.target.value)}})}/></label><label>Gong <output>{Math.round(settings.announcements.gongVolume*100)} %</output><input aria-label="Hlasitost gongu v palubním počítači" type="range" min="0" max="1" step="0.01" value={settings.announcements.gongVolume} onChange={e=>void updateSettings({announcements:{gongVolume:Number(e.target.value)}})}/></label><label className="instrument-gong-enable"><input type="checkbox" checked={settings.announcements.gong} onChange={e=>void updateSettings({announcements:{gong:e.target.checked}})}/>Gong před hlášením</label></div>}
                {freight ? <p className="text-sm text-slate-400">Nákladní vlak · hlášení pro cestující jsou vypnutá.</p> : <>
                <label className="mb-3 flex items-center gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={auto} onChange={(e) => void updateSettings({ announcements: { auto: e.target.checked } })} /> Automatická hlášení
                </label>
                {auto&&ann.nextAllowedAt>now&&!ann.playing&&<p className="announcement-cooldown">Další automatické hlášení nejdříve za {Math.ceil((ann.nextAllowedAt-now)/1000)} s</p>}
                {auto && disabled.map((d, i) => <div key={i} className="mb-2 flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-100"><TriangleAlert size={13} className="mt-0.5 shrink-0" />{d}</div>)}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {([['next-station', 'Příští stanice'], ['approaching', 'Blížíme se'], ['arrived', 'Příjezd'], ['terminal', 'Konečná'], ['delay', 'Zpoždění']] as [AnnKind, string][]).map(([k, label]) => (
                    <button key={k} onClick={() => manual(k)} disabled={ ((k === 'next-station' || k === 'approaching') && !m.next) || (k === 'arrived' && !(m.current ?? m.next))}
                      className="rounded-lg border border-line px-2 py-1.5 text-slate-200 hover:bg-white/5 disabled:opacity-40">{label}</button>
                  ))}
                  <button onClick={() => ann.stop()} className="flex items-center justify-center gap-1 rounded-lg border border-line px-2 py-1.5 text-slate-300 hover:bg-white/5"><Square size={11} /> Zastavit</button>
                </div>
                <details className="manual-announcements"><summary>Vlastní hlášení · ruční ovládání</summary><ServiceAnnouncementPanel freight={freight}/></details>
                <div className="mt-3 text-[11px] text-sky-soft" role="status">{ann.lastSource==='recorded'?'Zdroj: vlastní nahrávka':ann.lastSource==='tts'?'Zdroj: syntetický hlas':''}</div>
                {(!workspace||ann.pending>0||ann.lastText)&&<div className="mt-3 min-h-8 text-[11px] text-slate-400">{ann.pending > 0 && <span>Ve frontě: {ann.pending} · </span>}{ann.lastText ? `Naposledy: „${ann.lastText}“` : 'Zatím nic nebylo přehráno.'}</div>}
                {ann.lastError && <div role="alert" className="friendly-error"><strong>Hlášení se nepodařilo přehrát.</strong><p>Zkontrolujte hlas v Nastavení nebo vyzkoušejte systémový hlas.</p><button className="secondary-action" onClick={() => void navigator.clipboard.writeText(ann.lastError ?? '')}>Kopírovat chybu</button><details><summary>Technické podrobnosti</summary>{ann.lastError}</details></div>}
                </>}
              </div>):null;
  if(presentation==='map')return <div className="detached-map-content"><header><MapIcon size={23}/><div><h1>Okolí vlaku {m?.trainNumber??sel.train??'—'}</h1><span>{m?.start??'—'} → {m?.end??'—'}</span></div>{m&&<Conn c={m.connection}/>}</header>{m&&detail?.train?<OnboardMap standalone fetchedAt={Math.min(trainsAt||detail.fetchedAt,detail.fetchedAt)} fresh={(m.connection==='live'||m.connection==='demo')&&!listError} train={detail.train} trains={trains} stations={detail.stations} route={onboardRoute.route} error={onboardRoute.error} alert={dispatch.server===server?dispatch.alert:null} active={active&&visual}/>:<p role="status">{feed.error??'Čekám na polohu vlaku…'}</p>}</div>;
  const cabinetMenus=[
    {id:'schedule',label:'Jízdní řád',icon:List},{id:'radio',label:'Rádio',icon:Radio},
    {id:'announcements',label:'Hlášení',icon:Megaphone},{id:'map',label:'Poloha',icon:MapPin},
  ] as const;
  const cabTab=instrumentPanel==='schedule'||instrumentPanel==='radio'||instrumentPanel==='announcements'?instrumentPanel:null;
  const passengerRows=m?.rows.filter(row=>row.passengerStop)??[];
  const stopIndex=passengerRows.findIndex(row=>row.standing||row.name===m?.next&&row.status!=='passed');
  const shortSchedule=passengerRows.slice(Math.max(0,stopIndex-1),Math.max(3,stopIndex+2));
  const cabinetControls=cabTab?<div className="v2-cab-panel" key={cabTab}>
    <button className="v2-cab-back" onClick={()=>setInstrumentPanel(null)}>‹ {cabinetMenus.find(menu=>menu.id===cabTab)?.label}</button>
    {cabTab==='schedule'?<div className="v2-cab-short-schedule">
      <table><thead><tr><th>Stanice</th><th>Příj.</th><th>Odj.</th></tr></thead><tbody>
       {shortSchedule.map(row=><tr key={row.index} data-passed={row.status==='passed'} data-current={row.standing||row.name===m?.next&&row.status!=='passed'}><th scope="row" data-no-translate>{row.name}</th><td>{row.arrival??'—'}</td><td>{row.departure??'—'}</td></tr>)}
      </tbody></table>
      {!shortSchedule.length&&<p>Jízdní řád není dostupný.</p>}
      <button onClick={()=>setShowSchedule(true)}>Celý jízdní řád</button>
    </div>:cabTab==='radio'?<CabRadio detach={()=>void openPanel('radio')} more={radio.show}/>:announcementPanel}
  </div>:<nav className="v2-cab-menu v2-cab-panel" aria-label="Rychlé funkce palubního PC">
    {cabinetMenus.map(({id,label,icon:Icon})=><button key={id} onClick={()=>setInstrumentPanel(id)}><Icon size={22}/><span>{label}</span><b aria-hidden="true">›</b></button>)}
    <button onClick={()=>setShowTools(true)} aria-label="Další možnosti palubního počítače"><Ellipsis size={21}/><span>Další možnosti</span><b aria-hidden="true">›</b></button>
  </nav>;
  const livePosition=workspace&&!standalone&&instrumentPanel==='map'&&m&&detail?.train
    ?<OnboardMap positionMode fetchedAt={isDemo?detail.fetchedAt:Math.min(trainsAt||detail.fetchedAt,detail.fetchedAt)} fresh={(m.connection==='live'||m.connection==='demo')&&!listError} train={detail.train} trains={trains} stations={detail.stations} route={onboardRoute.route} error={onboardRoute.error} alert={dispatch.server===server?dispatch.alert:null} active={active&&visual}/>
    :null;

  return (
    <div className={`onboard-dashboard ${workspace?'instrument-preview':''} ${workspace&&!standalone?'v2-onboard':''} mx-auto flex max-w-6xl flex-col gap-4 ${standalone ? 'p-5' : ''}`}>
      {/* zdroj dat */}
      {!standalone&&!workspace && <div className="dashboard-toolbar">
        <div className="dashboard-source"><h2>Palubní počítač</h2><div className="source-switch">
        <button onClick={()=>sel.set({mode:'live'})} aria-pressed={!isDemo}>Živá data</button>
        <button onClick={()=>{sel.set({mode:'demo'});demo.restart();demo.setRunning(true);}} aria-pressed={isDemo}>DEMO</button></div>
        {!isDemo&&<select className={field} aria-label="Server" value={server??''} onChange={e=>{ann.stop();sel.set({server:e.target.value,train:null});}}>
        {!servers.length&&<option value="">Servery nejsou dostupné</option>}{servers.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select>}</div>
        <div className="dashboard-controls">
        {!isDemo&&<TrainPicker server={server} trains={trains} selected={sel.train} onSelect={train=>{ann.stop();sel.set({train});}}/>}
        <button className="stop-watching" onClick={stopWatching} disabled={!isDemo&&!sel.train}><Square size={14}/>Přestat sledovat</button>
        {!isDemo&&<MobilePairing server={server} train={sel.train}/>}<MusicRadioButton/><DrivingButton announcementStops={announcementStops} server={server} number={sel.train} runId={detail?.train?.runId??null} location={detail?takeoverOrigin(detail).origin:null} enabled={!isDemo&&m?.connection==='live'}/>
        <button className="secondary-action standalone-button" onClick={()=>void window.simrailHub!.call('dashboard:open',isDemo?'demo':server,isDemo?null:sel.train)} disabled={!isDemo&&!sel.train}><ExternalLink size={14}/>Samostatné okno</button>
        </div></div>}
      {workspace&&!m&&<div className="instrument-empty-toolbar"><h1>Palubní počítač</h1><button className="secondary-action" onClick={()=>setShowPicker(true)}>Vybrat vlak</button><button className="secondary-action" onClick={()=>setShowTools(true)}>Další možnosti</button></div>}
      {workspace&&showPicker&&<AppDialog title="Vybrat vlak" className="workspace-picker-dialog" close={()=>setShowPicker(false)}><label className="instrument-server-label">Server<select aria-label="Server" value={server??''} onChange={e=>{ann.stop();sel.set({server:e.target.value,train:null});}}>{servers.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select></label><TrainPicker server={server} trains={trains} selected={sel.train} onSelect={train=>{ann.stop();sel.set({mode:'live',train});setShowPicker(false);}}/><p>Vyber vlak podle čísla. Filtry a oblíbené najdeš v nabídce výše.</p></AppDialog>}
      {workspace&&showTools&&<AppDialog title="Možnosti palubního počítače" className="workspace-tools-dialog" close={()=>setShowTools(false)}>{minimapAvailable&&!standalone&&<button className="secondary-action" disabled={!minimapTrain} onClick={()=>void pinMinimap()}><MapPin size={15}/>Připnout minimapu nad hru</button>}<button className="secondary-action" onClick={()=>{setShowTools(false);stopWatching();}} disabled={!isDemo&&!sel.train}><Square size={15}/>Přestat sledovat</button><button className="secondary-action" onClick={()=>{setShowTools(false);void window.simrailHub!.call('dashboard:open',isDemo?'demo':server,isDemo?null:sel.train);}} disabled={!isDemo&&!sel.train}><ExternalLink size={15}/>Samostatné okno</button>{!isDemo&&<MobilePairing server={server} train={sel.train}/>}{!standalone&&<><button className="secondary-action" onClick={()=>{setShowTools(false);void openPanel('map');}} disabled={isDemo||!sel.train}><ExternalLink size={15}/> Samostatná mapa</button>{!isDemo&&<SteamDrivingNotice compact driveId={activeDrive?.server===server&&activeDrive?.number===sel.train&&(!activeDrive.runId||activeDrive.runId===detail?.train?.runId)?activeDrive.id:undefined} live={m?.connection==='live'} driverId={detail?.train?.steamId}/>}</>}<button className="secondary-action" onClick={()=>{setInstrumentPanel('dispatcher');setShowTools(false);}}>Dispečer</button><button className="secondary-action" onClick={()=>{setInstrumentPanel('technical');setShowTools(false);}}>Technické údaje jízdy</button><label className="instrument-theme-label">Motiv displeje<select aria-label="Motiv palubního displeje" value={settings.onboardDisplay} onChange={e=>void updateSettings({onboardDisplay:e.target.value as 'dark'|'light'})}><option value="dark">Tmavý displej</option><option value="light">Světlý displej</option></select></label>{isDemo&&<div className="instrument-demo-controls"><button onClick={()=>demo.setRunning(!demo.running)}>{demo.running?'Pauza':'Spustit'}</button><button onClick={()=>demo.restart()}>Restart</button><button onClick={()=>demo.jumpToNextStop()}>Před zastávku</button><button onClick={()=>demo.addDelay(5)}>+5 min zpoždění</button><label>Rychlost DEMO<select value={demo.speed} onChange={e=>demo.setSpeed(Number(e.target.value))}>{[1,5,10,30,60].map(n=><option key={n} value={n}>{n}×</option>)}</select></label></div>}<div className="source-switch"><button onClick={()=>{setShowTools(false);sel.set({mode:'live'});}} aria-pressed={!isDemo}>Živá data</button><button onClick={()=>{setShowTools(false);sel.set({mode:'demo'});demo.restart();demo.setRunning(true);}} aria-pressed={isDemo}>DEMO</button></div><p>Tyto volby nemění řízení ve hře. Při ukončení aktivní evidence nejdřív potvrdíš konec řízení.</p></AppDialog>}


      {listError && !isDemo && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">{listError}</div>}

      {!m ? (
        <div className="panel grid place-items-center gap-2 rounded-2xl p-12 text-center text-slate-400">
          <TrainFront size={28} className="text-slate-500" />
          <div className="text-white">{isDemo ? 'Načítám demo…' : sel.train ? 'Čekám na data vlaku…' : 'Vyberte vlak, nebo zapněte režim DEMO.'}</div>
          {feed.error && <div role="alert" className="max-w-lg text-sm text-amber-200">{feed.error}</div>}
          {feed.notes.map((n, i) => <div key={i} className="max-w-lg text-xs text-slate-500">{n}</div>)}
          <div className="max-w-md text-xs text-slate-500">Bez přímé telemetrie ze hry se vlak vybírá ručně. Data se berou z veřejného API panelu SimRailu.</div>
        </div>
      ) : (
        <>
          {isDemo && <div className="rounded-xl bg-amber-500/90 px-4 py-1.5 text-center text-sm font-bold text-ink-950">DEMO – simulovaná data, nejde o skutečný vlak</div>}

          {!workspace&&!isDemo&&<SteamDrivingNotice driveId={activeDrive?.server===server&&activeDrive?.number===sel.train&&(!activeDrive.runId||activeDrive.runId===detail?.train?.runId)?activeDrive.id:undefined} live={m.connection==='live'} driverId={detail?.train?.steamId} standalone={standalone}/>}
          {!workspace&&<>          <section className="journey-overview journey-summary"><div className="train-compact"><VehicleCard vehicles={feed.detail?.train?.vehicles??[]} number={m.trainNumber}/><p>{m.start??'—'} → {m.end??'—'}</p><Conn c={m.connection}/>{!workspace&&<TrainTelemetry model={m} train={feed.detail?.train??null} active={active&&visual}/>}</div>
          <JourneyPanel layout={workspace?'workspace':'classic'} model={m} train={feed.detail?.train??null} updatedAt={feed.updatedAt} active={active&&visual}/></section>
          <div className="onboard-workspace">
            <div className="onboard-main"><div className="onboard-map-actions"><span>Mapa a provoz na jednom místě</span><button className="secondary-action" onClick={()=>setShowSchedule(true)} aria-haspopup="dialog">Otevřít jízdní řád</button></div>
            <OnboardMap standalone={standalone} fetchedAt={isDemo?detail!.fetchedAt:Math.min(trainsAt||detail!.fetchedAt,detail!.fetchedAt)} fresh={(m.connection==='live'||m.connection==='demo')&&!listError} train={detail!.train!} trains={trains} stations={detail?.stations??[]} route={onboardRoute.route} error={onboardRoute.error} alert={dispatch.server===server?dispatch.alert:null} active={active&&visual}/>
            <details className="onboard-telemetry"><summary>Technické údaje jízdy</summary>{workspace&&<TrainTelemetry model={m} train={feed.detail?.train??null} active={active&&visual}/>}              <div className="panel rounded-2xl p-4 text-sm">
                <div className="mb-2 font-medium text-white">Poloha a jízda</div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
                  <dt className="text-slate-500">Rychlost</dt><dd className="text-slate-200">{m.speedKmh === null ? NA : `${Math.round(m.speedKmh)} km/h`}</dd>
                  <dt className="text-slate-500">Souřadnice</dt><dd className="text-slate-200">{m.lat.toFixed(5)}, {m.lon.toFixed(5)}</dd>
                  <dt className="text-slate-500">K další zastávce (vzdušně)</dt><dd className="text-slate-200">{m.distanceToFollowingStopM === null ? NA : m.distanceToFollowingStopM >= 1000 ? `${(m.distanceToFollowingStopM / 1000).toFixed(1)} km` : `${Math.round(m.distanceToFollowingStopM)} m`}</dd>
                  <dt className="text-slate-500">Stav</dt><dd className="text-slate-200">{{ standing: 'Stojí ve stanici', moving: 'Jede', 'standing-unknown': 'Stojí', unknown: NA }[m.phase]}</dd>
                </dl>
                {feed.notes.filter((n) => !n.startsWith('DEMO')).map((n, i) => <div key={i} className="mt-2 text-[11px] text-slate-500">{n}</div>)}
              </div>

</details>

            </div>

            {/* pravý sloupec */}
            <div className="onboard-side flex flex-col gap-4"><DispatcherPanel standalone={standalone} compact={workspace}/>
              {announcementPanel}

              {workspace&&!standalone&&<MusicRadioMini/>}
              {isDemo && (
                <div className="panel rounded-2xl border-amber-500/30 p-4 text-xs">
                  <div className="mb-3 font-medium text-amber-200">Ovládání DEMO</div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => demo.setRunning(!demo.running)} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-slate-200 hover:bg-white/5">{demo.running ? <Pause size={12} /> : <Play size={12} />}{demo.running ? 'Pauza' : 'Spustit'}</button>
                    <button onClick={() => demo.restart()} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-slate-200 hover:bg-white/5"><RotateCcw size={12} /> Restart</button>
                    <button onClick={() => demo.jumpToNextStop()} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-slate-200 hover:bg-white/5"><SkipForward size={12} /> Před zastávku</button>
                    <button onClick={() => demo.addDelay(5)} className="rounded-lg border border-line px-2.5 py-1.5 text-slate-200 hover:bg-white/5">+5 min zpoždění</button>
                    <button onClick={() => demo.addDelay(12)} className="rounded-lg border border-line px-2.5 py-1.5 text-slate-200 hover:bg-white/5">+12 min</button>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-slate-400">Rychlost:
                    <select className={field} value={demo.speed} onChange={(e) => demo.setSpeed(Number(e.target.value))}>{[1, 5, 10, 30, 60].map((s) => <option key={s} value={s}>{s}×</option>)}</select>
                    Zpoždění při startu:
                    <select className={field} value={demo.initialDelayMin} onChange={(e) => demo.restart(Number(e.target.value))}>{[0, 3, 8, 20].map((s) => <option key={s} value={s}>{s} min</option>)}</select>
                  </div>
                </div>
              )}
            </div>
          </div>
</>}
          {workspace&&!standalone&&<>
            <CabDisplay model={m} detail={detail} route={onboardRoute.route} clock={serverClock} theme={settings.onboardDisplay}
              active={active&&visual&&settings.animations} tools={cabinetControls} onSelect={()=>setShowPicker(true)}
              weather={!isDemo&&detail?.train&&<CabWeather lat={detail.train.lat} lon={detail.train.lon} active={active&&visual} live={m.connection==='live'}/>}
              position={livePosition} onBack={()=>setInstrumentPanel(null)}
              footer={<><span>{activeDrive?'Eviduješ jízdu':'Sleduješ vlak'}{activeDrive&&<small> · {activeDrive.number} · {activeDrive.server.toUpperCase()}</small>}</span><DrivingButton announcementStops={announcementStops} server={server} number={sel.train} runId={detail?.train?.runId??null} location={detail?takeoverOrigin(detail).origin:null} enabled={!isDemo&&m.connection==='live'}/></>}/>
            {instrumentPanel==='dispatcher'&&<section className="instrument-drawer"><button onClick={()=>setInstrumentPanel(null)}>Zavřít dispečera</button><DispatcherPanel standalone={false}/></section>}
            {instrumentPanel==='technical'&&<section className="instrument-drawer"><button onClick={()=>setInstrumentPanel(null)}>Zavřít technické údaje</button><TrainTelemetry model={m} train={detail?.train??null} active={active&&visual}/>{feed.notes.map(note=><p key={note}>{note}</p>)}</section>}
          </>}
          {workspace&&standalone&&<><div className="instrument-layout"><InstrumentVehicle train={detail?.train??null} number={m.trainNumber} select={()=>setShowPicker(true)} disabled={isDemo}/><InstrumentDisplay model={m} train={detail?.train??null} detail={detail} clock={serverClock} server={isDemo?'demo':server} theme={settings.onboardDisplay} active={active&&visual&&settings.animations}/></div>
          <nav className="instrument-actions" aria-label="Ovládání palubního počítače"><button aria-pressed={instrumentPanel==='announcements'} onClick={()=>setInstrumentPanel(p=>p==='announcements'?null:'announcements')}><Megaphone size={29}/><span>Hlášení</span></button><div className="instrument-action-group"><button aria-pressed={instrumentPanel==='map'} onClick={()=>setInstrumentPanel(p=>p==='map'?null:'map')}><MapIcon size={29}/><span>Mapa</span></button><button className="instrument-detach" aria-label="Mapa do samostatného okna" title="Mapa do samostatného okna" disabled={isDemo||!sel.train} onClick={()=>void openPanel('map')}><ExternalLink size={16}/></button></div><div className="instrument-action-group"><button onClick={()=>standalone?void openPanel('radio'):radio.show()} aria-haspopup="dialog"><Radio size={29}/><span>Rádio</span></button><button className="instrument-detach" aria-label="Rádio do samostatného okna" title="Rádio do samostatného okna" onClick={()=>void openPanel('radio')}><ExternalLink size={16}/></button></div>{standalone?<button disabled title="Řízení ovládáš v hlavním okně"><TrainFront size={29}/><span>Převzít vlak</span></button>:<DrivingButton announcementStops={announcementStops} server={server} number={sel.train} runId={detail?.train?.runId??null} location={detail?takeoverOrigin(detail).origin:null} enabled={!isDemo&&m.connection==='live'}/>}<button onClick={()=>setShowSchedule(true)} aria-haspopup="dialog"><List size={29}/><span>Jízdní řád</span></button><button className="instrument-more" onClick={()=>setShowTools(true)} aria-label="Další možnosti palubního počítače" aria-haspopup="dialog"><Ellipsis size={28}/><span>Další</span></button></nav>
          <div className="instrument-announcement-strip"><Volume2 size={20}/><span>{freight?'Nákladní vlak · hlášení cestujícím vypnutá':auto?'Automatická hlášení zapnutá':'Automatická hlášení vypnutá'}{auto&&disabled.length>0&&<small> · Zkontroluj upozornění v panelu Hlášení</small>}</span><span>Hlasitost {Math.round(settings.announcements.volume*100)} %</span><button onClick={()=>setInstrumentPanel('announcements')}>Nastavit</button></div>
          {instrumentPanel&&<section className="instrument-drawer" aria-label={{announcements:'Ovládání hlášení',map:'Mapa sledovaného vlaku',dispatcher:'Ovládání dispečera',technical:'Technické údaje',radio:'Rádio',schedule:'Jízdní řád'}[instrumentPanel]}><header><h2>{{announcements:'Hlášení',map:'Mapa',dispatcher:'Dispečer',technical:'Technické údaje jízdy',radio:'Rádio',schedule:'Jízdní řád'}[instrumentPanel]}</h2><button aria-label="Zavřít ovládací panel" onClick={()=>setInstrumentPanel(null)}><X size={20}/></button></header>{instrumentPanel==='announcements'?(standalone?<p>Automatická hlášení a jejich hlasitost ovládáš v hlavním okně launcheru.</p>:announcementPanel):instrumentPanel==='map'?<OnboardMap standalone={standalone} fetchedAt={isDemo?detail!.fetchedAt:Math.min(trainsAt||detail!.fetchedAt,detail!.fetchedAt)} fresh={(m.connection==='live'||m.connection==='demo')&&!listError} train={detail!.train!} trains={trains} stations={detail?.stations??[]} route={onboardRoute.route} error={onboardRoute.error} alert={dispatch.server===server?dispatch.alert:null} active={active&&visual}/>:instrumentPanel==='dispatcher'?<DispatcherPanel standalone={standalone}/>:<><TrainTelemetry model={m} train={detail?.train??null} active={active&&visual}/><p>Souřadnice: {m.lat.toFixed(5)}, {m.lon.toFixed(5)}</p>{feed.notes.map((n,i)=><p key={i}>{n}</p>)}</>}</section>}
          {!isDemo&&<SteamDrivingNotice compact driveId={activeDrive?.server===server&&activeDrive?.number===sel.train&&(!activeDrive.runId||activeDrive.runId===detail?.train?.runId)?activeDrive.id:undefined} live={m.connection==='live'} driverId={detail?.train?.steamId} standalone={standalone}/>}
          <footer className="instrument-status"><Conn c={m.connection}/><span>{feed.updatedAt?'Poslední data '+new Date(feed.updatedAt).toLocaleTimeString('cs-CZ'):'Čekám na data'}</span><span>Palubní displej</span></footer></>}

          {showSchedule&&<ScheduleDialog onClose={closeSchedule}>            {/* seznam stanic */}
            <div className="panel rounded-2xl p-4">
              {m.rows.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">Jízdní řád vlaku není k dispozici ({NA}).{feed.notes.map((n, i) => <div key={i} className="mt-1 text-xs text-slate-500">{n}</div>)}</div>
              ) : (
                <><div className="schedule-heading"><strong>Jízdní řád</strong><CategoryGuideButton value={detail?.timetable?.category}/><button className="secondary-action" onClick={() => setShowPassed(!showPassed)}>{showPassed ? 'Skrýt projeté stanice' : 'Zobrazit projeté stanice'}</button><button className="secondary-action" onClick={scrollSchedule}>Aktuální poloha</button></div><div className="schedule-columns"><span>Stanice</span><span>Plán</span><span>Odhad</span></div><ol className="relative">
                  {m.rows.filter(r => showPassed || r.status !== 'passed').map((r) => (
                    <li ref={r.status === 'target' ? activeRow : undefined} key={r.index} className={'relative pl-8 schedule-row '+r.status+(r.standing?' standing':'')+(r.passengerStop&&r.name===m.next?' next-stop':'')}>
                      <span className="absolute bottom-0 left-[11px] top-0 w-px bg-line" />
                      {r.status === 'target' && m.phase === 'moving' && (
                        <span className="absolute -top-1 left-[3px] z-10 text-sky-soft" aria-hidden><ArrowDown size={16} className="flow-arrow" /></span>
                      )}
                      <span className={`absolute left-1.5 top-3.5 z-0 rounded-full ${!r.passengerStop ? 'h-2 w-2 translate-x-[3px] border border-slate-500 bg-ink-900' : `h-3 w-3 translate-x-[1px] ${r.status === 'passed' ? 'bg-slate-600' : r.standing ? 'bg-emerald-400' : 'bg-sky-brand'}`}`} />
                      <div className={`my-0.5 flex items-center gap-3 rounded-xl border px-3 py-2 ${r.standing ? 'border-emerald-400/70 bg-emerald-400/5 shadow-[0_0_0_1px_rgba(52,211,153,.25)]' : r.status === 'target' ? 'border-sky-brand/40 bg-sky-brand/5' : 'border-transparent'}`}>
                        <div className="min-w-0 flex-1">
                          <div className={`truncate ${!r.passengerStop ? 'text-sm text-slate-500' : r.status === 'passed' ? 'text-slate-500' : 'font-medium text-white'}`}>{r.name}</div>
                          {r.passengerStop && <div className="text-[10px] text-slate-400">PH · zastávka pro cestující</div>}
                          {r.isStop === true && !r.passengerStop && <div className="text-[10px] text-slate-500">Technický pobyt · bez hlášení</div>}
                          {r.isStop === false && <div className="text-[10px] text-slate-600">průjezd</div>}
                          {r.isStop === null && <div className="text-[10px] text-slate-600">typ zastavení neznámý</div>}
                        </div>
                        <div className="w-24 text-right text-xs text-slate-400">{r.arrival ? <div>příj. {r.arrival}</div> : null}{r.departure ? <div>odj. {r.departure}</div> : null}</div>
                        <div className={`schedule-estimated w-20 text-right text-sm font-medium ${r.estimated ? DELAY_TEXT[m.delayClass] : 'text-slate-600'}`}><span key={r.estimated}>{r.status !== 'passed' && r.estimated ? r.estimated : ''}</span></div>
                      </div>
                    </li>
                  ))}
                </ol></>
              )}
            </div>

</ScheduleDialog>}

        </>
      )}
    </div>
  );
}
