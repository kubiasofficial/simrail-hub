import {seasonalIcon} from '../services/winter';
import {validRadioCommand,radioSnapshot,EMPTY_RADIO_STATE,type RadioRemoteState} from '../types/radioRemote';
import {GameNoticeWindow} from './GameNoticeWindow';
import {MinimapWindow} from './MinimapWindow';
import {MinimapFeed,type MinimapTarget} from './MinimapFeed';
import {gameNotice,GameNoticeHistory} from '../types/gameNotice';
import type {SettingsService} from '../services/SettingsService';
import {runtimeIdentity} from './runtimeIdentity';
import {pathToFileURL} from 'node:url';
import {appDocument,externalHttps} from '../services/windowSecurity';
import { app, BrowserWindow, ipcMain, shell, session,dialog } from 'electron';
import { join } from 'node:path';
import { registerGameIpc } from './gameIpc';
import { createContext } from './appContext';
import { registerCallIpc } from './callIpc';
import { registerServerIpc } from './serverIpc';
import { IPC, type AppInfo, type WindowState } from '../types/ipc';

// Resolve identity before acquiring the lock, creating SQLite or Chromium sessions.
app.setName(runtimeIdentity.name);
if(runtimeIdentity.channel==='test') {
 if(!app.commandLine.hasSwitch('user-data-dir'))app.setPath('userData',join(app.getPath('appData'),runtimeIdentity.profileName));
 app.setPath('sessionData',app.getPath('userData'));
}
if(process.platform==='win32')app.setAppUserModelId(runtimeIdentity.appId);

const isDev = !app.isPackaged && process.argv.includes('--dev');
const DEV_URL = 'http://localhost:5173';
const gameNoticeWindow=new GameNoticeWindow();
let minimapFeed:MinimapFeed|undefined;
const minimapWindow=new MinimapWindow(()=>minimapFeed?.stop());
const gameNoticeHistory=new GameNoticeHistory();
let mainWindow: BrowserWindow | null = null;
let dashboardWindow:BrowserWindow|null=null;
const detachedPanels=new Map<'map'|'radio',BrowserWindow>();
let sharedRadio:RadioRemoteState=EMPTY_RADIO_STATE;
const ENTRY=pathToFileURL(join(__dirname,'../../dist/index.html')).href;
function trustedFrame(e:Electron.IpcMainInvokeEvent){return appWindows.has(e.sender.id)&&e.senderFrame===e.sender.mainFrame&&appDocument(e.senderFrame.url,ENTRY,isDev?DEV_URL:undefined);}
const appWindows = new Set<number>();

function senderIsMain(e: Electron.IpcMainInvokeEvent): boolean {
  return !!mainWindow && e.sender === mainWindow.webContents && trustedFrame(e);
}

const WEB_PREFS = {
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
  autoplayPolicy: 'no-user-gesture-required'
  , offscreen: !app.isPackaged && process.argv.includes('--verify-hidden'), backgroundThrottling: false
} as const;

function secureWindow(win: BrowserWindow): void {
  if(runtimeIdentity.channel==='test')win.on('page-title-updated',event=>event.preventDefault());
  const contentsId=win.webContents.id;
  appWindows.add(contentsId);
  win.on('closed', () => appWindows.delete(contentsId));
  win.webContents.setWindowOpenHandler(({ url }) => { if (externalHttps(url)) void shell.openExternal(url); return { action: 'deny' }; });
  const emit=()=>win.webContents.send(IPC.winStateChanged,{maximized:win.isMaximized(),minimized:win.isMinimized()});
  win.on('minimize',emit);win.on('restore',emit);win.on('maximize',emit);win.on('unmaximize',emit);
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  win.webContents.on('will-frame-navigate',e=>{if(!appDocument(e.url,ENTRY,isDev?DEV_URL:undefined))e.preventDefault();});
  win.webContents.on('will-navigate', (e, url) => {
    const allowed = appDocument(url,ENTRY,isDev?DEV_URL:undefined);
    if (!allowed) e.preventDefault();
  });
}

/** Samostatné okno palubního počítače (druhý monitor / OBS – klasický rám, aby šlo zachytit okno). */
function openDashboardWindow(server: string | null, train: string | null, activate=true): void {
  const previous=dashboardWindow&&!dashboardWindow.isDestroyed()?dashboardWindow:null;
  const win = previous??new BrowserWindow({ width: 1100, height: 720, minWidth: 700, minHeight: 480, backgroundColor: '#0b1220', title: runtimeIdentity.name+' – Palubní počítač', autoHideMenuBar: true, webPreferences: WEB_PREFS });
  dashboardWindow=win;if(!previous){win.once('closed',()=>{if(dashboardWindow===win)dashboardWindow=null;});secureWindow(win);}
  const q = new URLSearchParams({ ...(server ? { server } : {}), ...(train ? { train } : {}) }).toString();
  const hash = `dashboard${q ? `?${q}` : ''}`;
  if(previous&&activate){if(win.isMinimized())win.restore();win.show();win.focus();}
  if (isDev) void win.loadURL(`${DEV_URL}/#${hash}`);
  else void win.loadFile(join(__dirname, '../../dist/index.html'), { hash });
}

function openDetachedPanel(kind:'map'|'radio',server:string|null,train:string|null):void {
 const existing=detachedPanels.get(kind),previous=existing&&!existing.isDestroyed()?existing:null;
 if(previous&&kind==='radio'){if(previous.isMinimized())previous.restore();previous.show();previous.focus();return;}
 const win=previous??new BrowserWindow({width:kind==='map'?1050:760,height:kind==='map'?720:620,minWidth:kind==='map'?640:540,minHeight:420,frame:true,show:false,backgroundColor:'#0b1620',title:runtimeIdentity.name+(kind==='map'?' – Mapa':' – Rádio'),autoHideMenuBar:true,webPreferences:WEB_PREFS});
 detachedPanels.set(kind,win);if(!previous){secureWindow(win);win.once('closed',()=>detachedPanels.delete(kind));win.once('ready-to-show',()=>{if(!process.argv.includes('--verify-hidden'))win.show();});}
 const q=new URLSearchParams({...(server?{server}:{}),...(train?{train}:{})}).toString(),hash=kind+'-panel'+(q?'?'+q:'');
 if(isDev)void win.loadURL(DEV_URL+'/#'+hash);else void win.loadFile(join(__dirname,'../../dist/index.html'),{hash});
 if(previous){if(win.isMinimized())win.restore();win.show();win.focus();}
}

function createWindow(): void {
  const sz = /^--size=(\d+)x(\d+)$/.exec(process.argv.find((a) => a.startsWith('--size=')) ?? '');
  mainWindow = new BrowserWindow({
    width: sz ? Number(sz[1]) : 1280,
    height: sz ? Number(sz[2]) : 800,
    minWidth: 1000,
    minHeight: sz ? 300 : 640,
    frame: false,
    backgroundColor: '#0b1220',
    show: false,
    title: runtimeIdentity.name,
    icon: join(__dirname, '../../build', 'icon.png'),
    webPreferences: WEB_PREFS
  });
  secureWindow(mainWindow);

  mainWindow.once('ready-to-show', () => { if (!process.argv.includes('--verify-hidden')) mainWindow?.show(); });
  mainWindow.on('closed', () => { mainWindow = null;minimapFeed?.stop();minimapWindow.close();gameNoticeWindow.clear();gameNoticeHistory.clear();for(const panel of detachedPanels.values())if(!panel.isDestroyed())panel.close(); });

  // Testovací přepínač --hash=page=map otevře rovnou zvolenou stránku (používá se při ověřování vzhledu).
  const startHash = process.argv.find((a) => a.startsWith('--hash='))?.slice(7) ?? '';
  if (isDev) void mainWindow.loadURL(`${DEV_URL}/#${startHash}`);
  else void mainWindow.loadFile(join(__dirname, '../../dist/index.html'), { hash: startHash });
}

function registerIpc(settings:SettingsService): void {
  ipcMain.handle('minimap:window',async(e,action:unknown,source:unknown)=>{
   if(!senderIsMain(e)||!['test','stable'].includes(runtimeIdentity.channel)||process.platform!=='win32')
    return {ok:false,error:'Minimapa je dostupná v hlavním okně SimRail Hubu ve Windows.'};
   try{
    switch(action){
     case 'status':break;
     case 'pin':{
      const target=source as MinimapTarget|undefined;
      if(target&&(typeof target.server!=='string'||!/^[\w-]{1,40}$/.test(target.server)||target.server==='demo'
       ||typeof target.number!=='string'||!/^\d{1,12}$/.test(target.number)
       ||typeof target.id!=='string'||!target.id||target.id.length>120
       ||(target.runId!==null&&(typeof target.runId!=='string'||target.runId.length>120))
       ||(target.driver!==null&&(typeof target.driver!=='string'||target.driver.length>32))))return {ok:false,error:'Neplatný výběr vlaku.'};
      if(source!==undefined&&!target)return {ok:false,error:'Neplatný výběr vlaku.'};
      await minimapWindow.pin();
      if(minimapWindow.state()!=='closed')minimapFeed?.start(target);
      break;
     }
     case 'move':minimapWindow.move();break;
     case 'lock':minimapWindow.lock();break;
     case 'close':minimapFeed?.stop();minimapWindow.close();break;
     default:return {ok:false,error:'Neplatné ovládání minimapy.'};
    }
    return {ok:true,data:minimapWindow.state()};
   }catch{return {ok:false,error:'Minimapu se nepodařilo otevřít.'};}
  });
  ipcMain.handle('gameNotice:show',async(e,raw:unknown,preview:unknown,key:unknown)=>{
   if(!senderIsMain(e)||!['test','stable'].includes(runtimeIdentity.channel)||process.platform!=='win32')return {ok:false,error:'Oznámení je dostupné v hlavním okně SimRail Hubu ve Windows.'};
   const input=raw&&typeof raw==='object'?raw as Record<string,unknown>:null;
   const notice=gameNotice(input?.kind,input?.station,input?.delayMin);
   if(!notice||(notice.kind==='career-ride-ended'||notice.kind==='career-duty-ended')&&runtimeIdentity.channel!=='test')return {ok:false,error:'Neplatné oznámení.'};
   const current=await settings.get();
   if(!senderIsMain(e))return {ok:false,error:'Hlavní okno není dostupné.'};
   if(preview!==true&&preview!=='game-test'&&(!current.announcements.gameOverlay||!gameNoticeHistory.accept(key)))return {ok:true,data:false};
   const shown=await gameNoticeWindow.show(notice,current.animations,preview===true?mainWindow?.getBounds():undefined);
   return {ok:true,data:shown};
  });
  ipcMain.handle('gameNotice:clear',(e)=>{
   if(!senderIsMain(e))return {ok:false,error:'Hlavní okno není dostupné.'};
   gameNoticeWindow.clear();return {ok:true,data:null};
  });
  ipcMain.handle(IPC.appInfo, (e): AppInfo => {
    if (!trustedFrame(e)) throw new Error('Nepovolený odesílatel IPC');
    return { version: app.getVersion(), platform: process.platform, electron: process.versions.electron, channel:runtimeIdentity.channel, buildId:runtimeIdentity.buildId };
  });
  ipcMain.handle('panel:open',(e,kind:unknown,server:unknown,train:unknown)=>{
   if(!trustedFrame(e))throw Error('Nepovolený odesílatel IPC.');
   if(kind!=='map'&&kind!=='radio'||server!==null&&(typeof server!=='string'||!/^\w[\w-]{0,39}$/.test(server))||train!==null&&(typeof train!=='string'||!/^\d{1,12}$/.test(train)))return {ok:false,error:'Neplatné zadání okna.'};
   openDetachedPanel(kind,server as string|null,train as string|null);return {ok:true,data:null};
  });
  ipcMain.handle('radio:remote',(e,command:unknown)=>{
   if(!trustedFrame(e))throw Error('Nepovolené ovládání rádia.');
   if(!mainWindow||mainWindow.isDestroyed())return {ok:false,error:'Hlavní přehrávač není dostupný.'};
   if(command!==null){if(!validRadioCommand(command))return {ok:false,error:'Neplatný příkaz rádia.'};mainWindow.webContents.send(IPC.radioCommand,command);}
   return {ok:true,data:sharedRadio};
  });
  ipcMain.handle('radio:publish',(e,raw:unknown)=>{
   if(!senderIsMain(e))return {ok:false,error:'Stav může poslat jen hlavní přehrávač.'};
   const state=radioSnapshot(raw);if(!state)return {ok:false,error:'Neplatný stav přehrávače.'};sharedRadio=state;
   for(const panel of detachedPanels.values())if(!panel.isDestroyed())panel.webContents.send(IPC.radioState,state);
   return {ok:true,data:null};
  });
  ipcMain.handle(IPC.winMinimize, (e) => { if (senderIsMain(e)) mainWindow?.minimize(); });
  ipcMain.handle(IPC.winToggleMaximize, (e): WindowState => {
    if (!senderIsMain(e) || !mainWindow) return { maximized: false };
    if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
    return { maximized: mainWindow.isMaximized() };
  });
  ipcMain.handle(IPC.winClose, (e) => { if (senderIsMain(e)) mainWindow?.close(); });
  ipcMain.handle(IPC.winState, (e): WindowState => {
    if (!trustedFrame(e)) return { maximized: false,minimized:false };
    const win=BrowserWindow.fromWebContents(e.sender);return { maximized:!!win?.isMaximized(),minimized:!!win?.isMinimized() };
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  });
  void app.whenReady().then(() => {
    session.defaultSession.webRequest.onBeforeSendHeaders({urls:['https://tile.openstreetmap.org/*']},(details,callback)=>{callback({requestHeaders:{...details.requestHeaders,'User-Agent':'SimRailHub/'+app.getVersion()+' (+https://github.com/kubiasofficial/simrail-hub)'}});});
    session.defaultSession.setPermissionCheckHandler(()=>false);
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    const ctx = createContext();
    registerIpc(ctx.settings);
    process.on('uncaughtException', (e) => ctx.log.error('main', 'neošetřená výjimka', e));
    process.on('unhandledRejection', (e) => ctx.log.error('main', 'neošetřené odmítnutí', e));
    ctx.log.info('main', `SimRail Hub ${app.getVersion()} spuštěn`);
    registerGameIpc(() => mainWindow, ctx.settings, trustedFrame);
    let activeIcon='icon.png';
    const syncIcon=async()=>{
      const next=seasonalIcon((await ctx.settings.get()).winter.enabled,Date.now());
      if(next===activeIcon || !mainWindow || mainWindow.isDestroyed())return;
      mainWindow.setIcon(join(__dirname,'../../build',next));
      activeIcon=next;
    };
    const routes=registerCallIpc(ctx, openDashboardWindow, trustedFrame,()=>{
      if(dashboardWindow&&!dashboardWindow.isDestroyed()){
        const q=new URLSearchParams(dashboardWindow.webContents.getURL().split('?')[1]??'');
        const code=q.get('server');openDashboardWindow(code==='demo'?null:code,null,false);
      }
    },syncIcon);
    if(['test','stable'].includes(runtimeIdentity.channel)&&process.platform==='win32')minimapFeed=new MinimapFeed(ctx.tracking,routes,(frame,message)=>minimapWindow.render(frame,message),join(__dirname,'../../dist/data/rail-network-lublin.json'),join(__dirname,'../../dist/data/minimap-supplement.json'));
    registerServerIpc(() => mainWindow, ctx.fetchFn, trustedFrame);
    createWindow();
    void syncIcon();
    const timer=setInterval(syncIcon,60000);
    mainWindow?.on('closed',()=>clearInterval(timer));
  }).catch(()=>{dialog.showErrorBox('SimRail Hub nelze spustit','Místní data se nepodařilo otevřít. Původní soubory zůstaly zachované. Zálohujte složku aplikace v AppData a kontaktujte podporu.');app.quit();});
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
