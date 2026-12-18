import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {app,BrowserWindow,screen} from 'electron';
import type {MinimapFrame} from './MinimapFeed';

const WIDTH=248,HEIGHT=166,INSET=16;
type Position={x:number;y:number};

const documentHtml=`<!doctype html><html lang="cs"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-minimap'; style-src 'unsafe-inline'">
<title>Minimapa SimRail Hub TEST</title><style>
*{box-sizing:border-box}body{margin:0;color:#f4faf6;font:12px "Segoe UI",sans-serif;background:transparent}
svg{position:absolute;inset:0;width:100%;height:100%;overflow:hidden}
text{font-family:"Segoe UI",sans-serif;font-weight:650;paint-order:stroke;stroke:#0b141a;stroke-width:3px;stroke-linejoin:round}
.overlay-text{position:absolute;margin:0;font-weight:650;line-height:1.15;text-shadow:0 1px 2px #081016, 0 0 4px #081016;-webkit-text-stroke:2px #111b20;paint-order:stroke}
.note{top:3px;left:5px;font-size:11px;color:#e5eee9}
.credit{bottom:2px;right:4px;font-size:8px;color:#dee8e4}
.status{inset:0;display:grid;place-items:center;text-align:center;padding:0 14px}
.handle{top:0;left:0;right:0;text-align:center;padding:4px 0;color:#f2fbf6;background:#18262ded;border-radius:4px;z-index:1;-webkit-app-region:drag}
[hidden]{display:none}
</style>
<svg viewBox="0 0 248 166" aria-hidden="true"></svg>
<small class="note overlay-text" hidden></small><small class="credit overlay-text" hidden>© OpenStreetMap · ODbL</small>
<p class="status overlay-text">Čekám na živou polohu…</p>
<p class="handle overlay-text" hidden>Přetáhni minimapu</p>
<script nonce="minimap">
const W=248,H=166,svg=document.querySelector('svg'),status=document.querySelector('.status');
const note=document.querySelector('.note'),credit=document.querySelector('.credit'),handle=document.querySelector('.handle');
let expiry;
window.setMinimapMoving=moving=>{handle.hidden=!moving;note.style.visibility=moving?'hidden':'';};
function element(type,attributes){
 const node=document.createElementNS('http://www.w3.org/2000/svg',type);
 for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));
 svg.append(node);
 return node;
}
function train(marker,own){
 const color=own?'#b4ffcb':'#b0e1ff';
 if(marker.direction===undefined)element('circle',{cx:marker.x,cy:marker.y,r:own?5:3.5,fill:color,stroke:'#111b21','stroke-width':1.8});
 else element('path',{d:own?'M0 -8L5.5 5L0 3L-5.5 5Z':'M0 -6L4.5 4L0 2.5L-4.5 4Z',fill:color,
  stroke:'#111b21','stroke-width':1.8,'stroke-linejoin':'round',
  transform:'translate('+marker.x+' '+marker.y+') rotate('+marker.direction+')'});
}
const markerBox=(marker,r)=>({x:marker.x-r,y:marker.y-r,w:2*r,h:2*r});
const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function textLabel(value,marker,blocked,priority=false){
 if(!value)return;
 const node=element('text',{'font-size':priority?12:10.5,fill:priority?'#ffe89a':'#f1f8f6','dominant-baseline':'hanging'});
 node.textContent=value;
 const max=priority?W-16:W*.58;
 let short=value;
 while(node.getComputedTextLength()>max&&short.length>1){short=short.slice(0,-1);node.textContent=short+'…';}
 const w=Math.min(max,node.getComputedTextLength())+4,h=14,d=8;
 const clamp=x=>Math.max(4,Math.min(W-w-4,x));
 const candidates=marker?[
  [marker.x+d,marker.y-h-d+4],[marker.x-w-d,marker.y-h-d+4],
  [marker.x+d,marker.y+d],[marker.x-w-d,marker.y+d],
  [clamp(marker.x-w/2),marker.y-h-d],[clamp(marker.x-w/2),marker.y+d]
 ]:[];
 if(priority)candidates.push([4,21],[4,H-30]);
 const fits=({x,y})=>x>=4&&y>=19&&x+w<=W-4&&y+h<=H-13;
 const options=candidates.map(([x,y])=>({x,y,w,h})).filter(fits);
 const box=options.find(candidate=>blocked.every(used=>!intersects(candidate,used)))??(priority?options.at(-1):undefined);
 if(!box){node.remove();return;}
 node.setAttribute('x',String(box.x+2));node.setAttribute('y',String(box.y+1));
 blocked.push(box);
}
window.renderMinimap=(frame,message)=>{
 clearTimeout(expiry);svg.replaceChildren();
 credit.hidden=true;note.hidden=true;
 if(!frame||Date.now()>=frame.expiresAt){
  delete svg.dataset.position;status.hidden=false;status.textContent=message||'Poloha už není aktuální.';return;
 }
 note.textContent=frame.label;note.hidden=false;svg.dataset.position=frame.position.join(',');status.hidden=true;
 expiry=setTimeout(()=>window.renderMinimap(null),frame.expiresAt-Date.now());
 const lines=[[frame.passed,'#a5afae'],[frame.ahead,'#76ef9f']].filter(([d])=>d);
 for(const [d] of lines)element('path',{d,stroke:'#0b151a',fill:'none','stroke-width':4.5,'stroke-linecap':'round','stroke-linejoin':'round'});
 for(const [d,stroke] of lines)element('path',{d,stroke,fill:'none','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
 credit.hidden=!lines.length;
 for(const station of frame.stations){
  const r=station.next?3.5:2.5;
  element('rect',{x:station.x-r,y:station.y-r,width:2*r,height:2*r,rx:.5,fill:station.next?'#ffe89a':'#e0e9e4',stroke:'#132027','stroke-width':1.4});
 }
 for(const marker of frame.trains)train(marker,false);
 train(frame.own,true);
 const blocked=[markerBox(frame.own,8),...frame.stations.map(s=>markerBox(s,s.next?5:4)),...frame.trains.map(t=>markerBox(t,5))];
 const nextMarker=frame.stations.find(s=>s.next);
 if(frame.next)textLabel(nextMarker?frame.next:'Příští · '+frame.next,nextMarker,blocked,true);
 const distance=(marker)=>(marker.x-W/2)**2+(marker.y-H/2)**2;
 const labels=[...frame.stations.filter(s=>!s.next),...frame.trains].sort((a,b)=>distance(a)-distance(b));
 for(const marker of labels)textLabel(marker.text,marker,blocked);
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
   transparent:true,backgroundColor:'#00000000',focusable:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,hasShadow:false,
   webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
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
  this.setHandle(win,true);
  win.showInactive();
 }

 lock(){
  const win=this.window;if(!win)return;
  if(this.moving)this.save(this.snap(win));
  this.moving=false;
  this.setHandle(win,false);
  win.setIgnoreMouseEvents(true);
  win.setFocusable(false);
  if(win.isFocused())win.blur();
  win.showInactive();
 }

 close(){this.window?.destroy();}

 private setHandle(win:BrowserWindow,moving:boolean){
  void win.webContents.executeJavaScript('window.setMinimapMoving('+JSON.stringify(moving)+')').catch(()=>undefined);
 }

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
