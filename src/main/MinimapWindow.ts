import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {app,BrowserWindow,screen} from 'electron';
import type {MinimapFrame} from './MinimapFeed';

const WIDTH=248,HEIGHT=166,INSET=16;
type Position={x:number;y:number};

const documentHtml=`<!doctype html><html lang="cs"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-minimap'; style-src 'unsafe-inline'">
<title>Minimapa SimRail Hub TEST</title><style>
*{box-sizing:border-box}body{margin:0;color:#e5f6ef;font:13px "Segoe UI",sans-serif}
main{height:100vh;border:1px solid #6ca89b90;border-radius:10px;overflow:hidden;background:#142522ee;display:grid;grid-template-rows:33px 1fr}
header{display:flex;justify-content:space-between;align-items:center;padding:0 10px;border-bottom:1px solid #89cdb038;color:#9be2c0;font-weight:650;-webkit-app-region:drag}
.subject{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
small{font-size:9px;color:#c3d3cc;flex:none;margin-left:6px}
.map{position:relative;min-height:0}svg{display:block;width:100%;height:100%;overflow:hidden}
p{position:absolute;inset:0;display:grid;place-items:center;margin:0;text-align:center;color:#cadbd5;padding:0 16px}
p[hidden]{display:none}
</style><main><header><span class="subject">Minimapa</span><small>TEST</small></header>
<div class="map"><svg viewBox="0 0 248 130" aria-hidden="true"></svg><p>Čekám na živou polohu…</p>
<small class="credit" hidden>© OpenStreetMap · ODbL</small></div></main>
<style>.credit{position:absolute;bottom:2px;right:5px;color:#cedbd3;font-size:8px;pointer-events:none}</style>
<script nonce="minimap">
const svg=document.querySelector('svg'),status=document.querySelector('p'),subject=document.querySelector('.subject'),credit=document.querySelector('.credit');
let expiry;
function element(type,attributes){
 const node=document.createElementNS('http://www.w3.org/2000/svg',type);
 for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));
 svg.append(node);
}
window.renderMinimap=(frame,message)=>{
 clearTimeout(expiry);
 svg.replaceChildren();
 credit.hidden=true;
 if(!frame||Date.now()>=frame.expiresAt){
  subject.textContent='Minimapa';delete svg.dataset.position;
  status.hidden=false;status.textContent=message||'Poloha už není aktuální.';return;
 }
 subject.textContent=frame.label;svg.dataset.position=frame.position.join(',');status.hidden=true;
 expiry=setTimeout(()=>window.renderMinimap(null),frame.expiresAt-Date.now());
 for(const [d,stroke] of [[frame.passed,'#83938d'],[frame.ahead,'#63dc98']])if(d){
  element('path',{d,stroke,fill:'none','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
  credit.hidden=false;
 }
 for(const station of frame.stations)element('rect',{x:station.x-2.5,y:station.y-2.5,width:5,height:5,rx:1,fill:'#cfdcd4'});
 function train(marker,own){
  const color=own?'#9df4bf':'#90bee1';
  if(marker.direction===undefined)element('circle',{cx:marker.x,cy:marker.y,r:own?5:3,fill:color,stroke:'#12251d','stroke-width':1});
  else element('path',{d:own?'M0 -7L5 5L0 3L-5 5Z':'M0 -5L3.5 4L0 2.5L-3.5 4Z',fill:color,stroke:'#12251d','stroke-width':1,transform:'translate('+marker.x+' '+marker.y+') rotate('+marker.direction+')'});
 }
 for(const marker of frame.trains)train(marker,false);
 train(frame.own,true);
};
</script>`;

export class MinimapWindow {
 private window:BrowserWindow|null=null;
 private moving=false;

 constructor(private readonly onClose:()=>void){}

 private get file(){return join(app.getPath('userData'),'minimap-position.json');}

 state(){return this.window?this.moving?'moving':'locked':'closed';}

 async pin(){
  if(this.window){this.lock();return;}
  const win=new BrowserWindow({...this.position(this.read()),width:WIDTH,height:HEIGHT,show:false,frame:false,
   transparent:true,focusable:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,hasShadow:false,
   webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  this.window=win;
  win.once('closed',()=>{if(this.window===win){this.window=null;this.moving=false;this.onClose();}});
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true,'pop-up-menu');
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('moved',()=>{if(this.moving&&this.window===win)this.save(this.snap(win));});
  try{
   await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(documentHtml));
   if(this.window===win)win.showInactive();
  }catch(error){
   if(this.window===win)this.close();
   throw error;
  }
 }

 move(){
  const win=this.window;if(!win)return;
  this.moving=true;
  win.setFocusable(true);
  win.setIgnoreMouseEvents(false);
  win.showInactive();
 }

 lock(){
  const win=this.window;if(!win)return;
  if(this.moving)this.save(this.snap(win));
  this.moving=false;
  win.setIgnoreMouseEvents(true);
  win.setFocusable(false);
  if(win.isFocused())win.blur();
  win.showInactive();
 }

 close(){this.window?.destroy();}

 render(frame:MinimapFrame|null,message?:string){
  const win=this.window;if(!win||win.isDestroyed())return;
  void win.webContents.executeJavaScript('window.renderMinimap('+JSON.stringify(frame)+','+JSON.stringify(message??'')+')').catch(()=>undefined);
 }

 private read():Position|null{
  try {
   const value=JSON.parse(readFileSync(this.file,'utf8')) as Partial<Position>;
   return typeof value?.x==='number'&&Number.isSafeInteger(value.x)
    &&typeof value.y==='number'&&Number.isSafeInteger(value.y)?{x:value.x,y:value.y}:null;
  }catch{return null;}
 }

 private save(position:Position){
  try{
   const temp=this.file+'.tmp';
   writeFileSync(temp,JSON.stringify(position),'utf8');
   renameSync(temp,this.file);
  }catch(error){console.warn('Minimap position could not be saved:',error instanceof Error?error.message:error);}
 }

 private snap(win:BrowserWindow){
  const before=win.getBounds(),after=this.position(before);
  if(before.x!==after.x||before.y!==after.y)win.setPosition(after.x,after.y);
  return after;
 }

 private position(saved:Position|null):Position{
  const area=(saved?screen.getDisplayNearestPoint({x:saved.x+WIDTH/2,y:saved.y+HEIGHT/2})
   :screen.getPrimaryDisplay()).workArea;
  if(!saved)return {x:area.x+INSET,y:area.y+INSET};
  const center=area.x+area.width/2;
  const leftEdge=area.x+INSET,rightEdge=area.x+area.width-WIDTH-INSET;
  const clearance=Math.max(230,area.width*.19);
  const x=saved.x+WIDTH/2<center
   ? Math.max(leftEdge,Math.min(saved.x,center-clearance-WIDTH))
   : Math.min(rightEdge,Math.max(saved.x,center+clearance));
  return {x:Math.round(x),y:Math.max(area.y+INSET,Math.min(saved.y,area.y+area.height-HEIGHT-INSET))};
 }
}
