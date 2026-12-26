import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {BrowserWindow,screen,type Rectangle} from 'electron';
import {careerNoticeLabels} from '../types/careerNoticeLabels';
import type {GameNotice} from '../types/gameNotice';

// Query Windows once per enabled announcement. This command never reads game memory.
const foregroundScript = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class HubForeground {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
}
"@
[void][HubForeground]::SetThreadDpiAwarenessContext([IntPtr](-4))
$window = [HubForeground]::GetForegroundWindow()
[uint32]$owner = 0
[void][HubForeground]::GetWindowThreadProcessId($window,[ref]$owner)
if ((Get-Process -Id $owner -ErrorAction SilentlyContinue).ProcessName -ne 'SimRail') { exit }
$rect = New-Object HubForeground+Rect
if ([HubForeground]::GetWindowRect($window,[ref]$rect)) {
 [Console]::WriteLine(('{0},{1},{2},{3}' -f $rect.Left,$rect.Top,$rect.Right,$rect.Bottom))
}
`;
const encodedForeground = Buffer.from(foregroundScript,'utf16le').toString('base64');

function foregroundGame():Promise<Rectangle|null>{
 return new Promise(resolve=>{
  const powershell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  execFile(powershell,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',encodedForeground],{windowsHide:true,timeout:5000,maxBuffer:16384},(error,out)=>{
   const match=!error&&/^(-?\d+),(-?\d+),(-?\d+),(-?\d+)$/.exec(out.trim());
   if(!match){resolve(null);return;}
   const [left,top,right,bottom]=match.slice(1).map(Number);
   resolve(right>left&&bottom>top?screen.screenToDipRect(null,{x:left,y:top,width:right-left,height:bottom-top}):null);
  });
 });
}

const escapeHtml=(text:string)=>text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));

const VISIBLE_MS=5000;
const EXIT_MS=180;
const OVERLAY_HEIGHT=58;

function documentFor(notice:GameNotice,animate:boolean,language:string){
 const station=notice.kind==='next-station';
 const career=notice.kind==='career-ride-ended'||notice.kind==='career-duty-ended';
 const careerLabels=careerNoticeLabels[language]??careerNoticeLabels.cs;
 const label=station?'Příští zastávka':career?escapeHtml(careerLabels[notice.kind==='career-ride-ended'?0:1]):'Zpoždění';
 const value=station?escapeHtml(notice.station):notice.kind==='delay'?'+'+notice.delayMin+' min':'Čeká na synchronizaci · obvykle do 60 min';
 const icon=station?'<path d="M2 21h20M4 20V9l8-6 8 6v11M9 20v-3a3 3 0 0 1 6 0v3M7 11h2m6 0h2"/><circle cx="12" cy="8" r="1"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
 return `<!doctype html><html lang="cs"><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
 <title>SimRail Hub · Oznámení</title><style>
 *{box-sizing:border-box}body{margin:0;display:grid;place-items:start center;padding:8px 2px 2px;color:#eff4f6;font:15px "Segoe UI",sans-serif}
 .notice{display:flex;align-items:center;gap:11px;max-width:100%;height:42px;padding:0 13px;border:1px solid #9aadb675;border-radius:8px;
 background:#161e23ed;box-shadow:0 2px 6px #0005;white-space:nowrap;--accent:${station?'#8ddcb1':'#ffc56c'}}
 svg{width:20px;height:20px;flex:none;color:var(--accent)}
 .label{color:#dbe4e9}.value{min-width:0;overflow:hidden;text-overflow:ellipsis;border-left:1px solid #98a7af7a;padding-left:11px;color:${station?'#f4f7f8':'var(--accent)'};font-size:17px;font-weight:650}
 @media(prefers-reduced-motion:no-preference){
 .notice[data-motion="ready"]{opacity:0}
 .notice[data-motion="enter"]{animation:notice-enter 230ms cubic-bezier(.18,.72,.24,1) both}
 .notice[data-motion="exit"]{animation:notice-exit ${EXIT_MS}ms ease-in both}
 @keyframes notice-enter{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
 @keyframes notice-exit{from{opacity:1;transform:none}to{opacity:0;transform:translateY(-3px)}}
 }
 </style><div class="notice"${animate?' data-motion="ready"':''} role="status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg><span class="label">${label}</span><strong class="value">${value}</strong></div></html>`;
}

export class GameNoticeWindow {
 private window:BrowserWindow|null=null;
 private closeTimer:ReturnType<typeof setTimeout>|undefined;
 private revision=0;

 clear(){
  this.revision++;
  clearTimeout(this.closeTimer);
  const win=this.window;
  this.window=null;
  if(win&&!win.isDestroyed())win.destroy();
 }

 async show(notice:GameNotice,animate:boolean,previewBounds?:Rectangle,language='cs'){
  if(process.platform!=='win32')return false;
  this.clear();
  const revision=this.revision;
  const target=previewBounds??await foregroundGame();
  if(!target||revision!==this.revision)return false;
  const center=target.x+target.width/2;
  const display=screen.getDisplayNearestPoint({x:Math.round(center),y:Math.round(target.y+target.height/2)}).bounds;
  const width=Math.min(notice.kind.startsWith('career-')?650:440,display.width);
  const x=Math.round(Math.max(display.x,Math.min(center-width/2,display.x+display.width-width)));
  const y=Math.max(display.y,Math.min(target.y+(previewBounds?14:58),display.y+display.height-OVERLAY_HEIGHT));
  const win=new BrowserWindow({x,y,width,height:OVERLAY_HEIGHT,show:false,frame:false,transparent:true,focusable:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,movable:false,hasShadow:false,
   webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  this.window=win;
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true,'pop-up-menu');
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  try{
   await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(documentFor(notice,animate,language)));
   if(this.window!==win||win.isDestroyed())return false;
   win.showInactive();
   win.moveTop();
   if(animate)void win.webContents.executeJavaScript(
    "requestAnimationFrame(() => { document.querySelector('.notice').dataset.motion = 'enter'; });"
   ).catch(()=>{if(this.window===win)this.clear();});
   this.closeTimer=setTimeout(()=>{
    if(this.window!==win)return;
    if(!animate||win.isDestroyed()){this.clear();return;}
    void win.webContents.executeJavaScript("document.querySelector('.notice').dataset.motion = 'exit';").catch(()=>undefined);
    this.closeTimer=setTimeout(()=>this.clear(),EXIT_MS);
   },animate?VISIBLE_MS-EXIT_MS:VISIBLE_MS);
   return true;
  }catch{
   if(this.window===win)this.clear();
   return false;
  }
 }
}
