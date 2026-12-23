import {readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {app,BrowserWindow,screen} from 'electron';
import type {MinimapFrame} from './MinimapFeed';

const WIDTH=248,HEIGHT=166,INSET=16;
type Position={x:number;y:number};

export const minimapDocumentHtml=`<!doctype html><html lang="cs"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-minimap'; style-src 'unsafe-inline'; img-src https://avatars.steamstatic.com https://avatars.cloudflare.steamstatic.com https://avatars.akamai.steamstatic.com https://avatars.fastly.steamstatic.com https://steamcdn-a.akamaihd.net">
<title>Minimapa SimRail Hub</title><style>
*{box-sizing:border-box}body{margin:0;color:#f4faf6;font:12px "Segoe UI",sans-serif;background:transparent}
svg{position:absolute;inset:0;width:100%;height:100%;overflow:hidden}
text{font-family:"Segoe UI",sans-serif;font-weight:650;paint-order:stroke;stroke:#0b141a;stroke-width:3px;stroke-linejoin:round}
.overlay-text{position:absolute;margin:0;font-weight:650;line-height:1.15;text-shadow:0 1px 2px #081016, 0 0 4px #081016;-webkit-text-stroke:2px #111b20;paint-order:stroke}
.credit{bottom:3px;right:5px;font-size:10px;color:#dee8e4}
.coverage{bottom:3px;left:5px;font-size:10px;color:#ffe89a}
.status{inset:0;display:grid;place-items:center;text-align:center;padding:0 14px}
.handle{top:0;left:0;right:0;text-align:center;padding:4px 0;color:#f2fbf6;background:#18262ded;border-radius:4px;z-index:1;-webkit-app-region:drag}
[hidden]{display:none}
</style>
<svg viewBox="0 0 248 166" aria-hidden="true"></svg>
<small class="credit overlay-text" hidden>© OpenStreetMap · ODbL</small>
<small class="coverage overlay-text" hidden>Koleje mimo podklad</small>
<p class="status overlay-text">Čekám na živou polohu…</p>
<p class="handle overlay-text" hidden>Přetáhni minimapu</p>
<script nonce="minimap">
const W=248,H=166,svg=document.querySelector('svg'),status=document.querySelector('.status');
const credit=document.querySelector('.credit'),handle=document.querySelector('.handle'),coverage=document.querySelector('.coverage');
let expiry,credited=false,lastFrame=null;
function attributes(node,values){
 for(const [name,value] of Object.entries(values)){
  const next=String(value);
  if(node.getAttribute(name)!==next)node.setAttribute(name,next);
 }
}
function element(parent,type,values={}){
 const node=document.createElementNS('http://www.w3.org/2000/svg',type);
 attributes(node,values);parent.append(node);
 return node;
}
const defs=element(svg,'defs');let symbolId=0;
const scene=element(svg,'g');
const lines=element(scene,'g'),stations=element(scene,'g'),traffic=element(scene,'g'),ownLayer=element(scene,'g'),labels=element(scene,'g');
const stroke={fill:'none','stroke-linecap':'round','stroke-linejoin':'round'};
const background=element(lines,'path',{...stroke,stroke:'#6f8998','stroke-width':1.05,'stroke-opacity':.95});
const outlines=['passed','ahead'].map(name=>[name,element(lines,'path',{...stroke,stroke:'#0b141a','stroke-width':4.4})]);
const routes=[['passed','#79919e'],['ahead','#73ef9b']].map(([name,color])=>
 [name,element(lines,'path',{...stroke,stroke:color,'stroke-width':1.9})]);
function trainSymbol(parent,own,player=false){
 const group=element(parent,'g',{fill:own?'#f7fcff':'#a2b8c5',stroke:'#0b141a','stroke-width':own?2.2:1.55});
 if(player){
  const ring=element(group,'circle',{r:5.7,fill:'#16393a',stroke:'#84d9ca','stroke-width':1.4});
  element(group,'circle',{r:1.5,cy:-1.6,fill:'#d6f6f1',stroke:'none'});
  element(group,'path',{d:'M-3.1 3.5Q-3.1 .2 0 .2Q3.1 .2 3.1 3.5Z',fill:'#d6f6f1',stroke:'none'});
  const clip=element(defs,'clipPath',{id:'hud-avatar-'+(++symbolId)});
  element(clip,'circle',{r:4.7});
  const image=element(group,'image',{x:-4.7,y:-4.7,width:9.4,height:9.4,'clip-path':'url(#'+clip.id+')',display:'none','referrerpolicy':'no-referrer'});
  image.addEventListener('error',()=>attributes(image,{display:'none'}));
  const heading=element(group,'g');
  const tip=element(heading,'path',{d:'M0 -9L2.6 -5.3L-2.6 -5.3Z',stroke:'#0b141a',fill:'#84d9ca','stroke-width':.85});
  return {group,clip,image,heading,tip,player:true};
 }
 const dot=element(group,'circle',{r:own?5.7:2.7});
 const arrow=element(group,'path',{d:own?'M0 -10L6.5 6L0 3.9L-6.5 6Z':'M0 -6L4.1 4L0 2.4L-4.1 4Z','stroke-linejoin':'round'});
 return {group,dot,arrow,player:false};
}
function positionTrain(symbol,marker){
 const directional=marker.direction!==undefined&&marker.type!==null;
 const offset='translate('+marker.x.toFixed(1)+' '+marker.y.toFixed(1)+')';
 if(symbol.player){
  attributes(symbol.group,{transform:offset});
  attributes(symbol.heading,{transform:directional?'rotate('+Math.round(marker.direction)+')':'',display:directional?'inline':'none'});
  const url=marker.avatar??'';
  if(url!==symbol.avatar){
   symbol.avatar=url;
   if(url)attributes(symbol.image,{href:url,display:'inline'});
   else{symbol.image.removeAttribute('href');attributes(symbol.image,{display:'none'});}
  }
  return;
 }
 attributes(symbol.group,{transform:offset+(directional?' rotate('+Math.round(marker.direction)+')':'')});
 attributes(symbol.dot,{display:directional?'none':'inline'});
 attributes(symbol.arrow,{display:directional?'inline':'none'});
}
function removeTrain(symbol){symbol.clip?.remove();symbol.group.remove();}
const ownSymbol=trainSymbol(ownLayer,true);
const stationNodes=new Map(),trainNodes=new Map(),labelNodes=new Map(),measurements=new Map();
const measure=document.createElement('canvas').getContext('2d');
const markerBox=(marker,r)=>({x:marker.x-r,y:marker.y-r,w:2*r,h:2*r});
const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function removeMissing(pool,keys,remove){
 for(const [key,value] of pool)if(!keys.has(key)){remove(value);pool.delete(key);}
}
function metric(value,priority){
 const id=String(priority)+':'+value;
 const cached=measurements.get(id);
 if(cached)return cached;
 const max=priority?W-16:W*.58;
 measure.font='650 '+(priority?12:10.5)+'px "Segoe UI",sans-serif';
 let text=value;
 let width=measure.measureText(text).width;
 if(width>max){
  const chars=Array.from(value);
  while(chars.length>1&&width>max){
   chars.pop();text=chars.join('')+'…';width=measure.measureText(text).width;
  }
 }
 const result={text,w:Math.min(max,width)+5};
 if(measurements.size>=256)measurements.delete(measurements.keys().next().value);
 measurements.set(id,result);
 return result;
}
function textLabel(key,value,marker,blocked,used,priority=false){
 if(!value)return false;
 const {text,w}=metric(value,priority),h=15,d=8;
 const clamp=x=>Math.max(4,Math.min(W-w-4,x));
 const options=marker?[
  [marker.x+d,marker.y-h-d+4],[marker.x-w-d,marker.y-h-d+4],
  [marker.x+d,marker.y+d],[marker.x-w-d,marker.y+d],
  [clamp(marker.x-w/2),marker.y-h-d],[clamp(marker.x-w/2),marker.y+d]
 ]:[];
 if(marker&&!priority&&key.startsWith("s:"))options.push([clamp(marker.x-w/2),marker.y+15],[clamp(marker.x-w/2),marker.y-h-15]);
 if(priority){if(marker)options.splice(0,4,options[1],options[3],options[0],options[2]);options.push([4,handle.hidden?5:23],[4,H-34]);}
 const boxes=options.map(([x,y])=>({x,y,w,h}));
 const oldIndex=blocked.findIndex(box=>box.label===key);
 const fits=box=>box&&box.x>=4&&box.y>=(handle.hidden?4:22)&&box.x+w<=W-4
  &&box.y+h<=H-4&&blocked.every((other,index)=>index===oldIndex||!intersects(box,other));
 let entry=labelNodes.get(key);
 let side=entry?.value===value&&fits(boxes[entry.side])?entry.side:boxes.findIndex(fits);
 if(side<0&&priority)side=boxes.length-1;
 if(side<0)return false;
 const box=boxes[side];
 if(!entry){
  entry={node:element(labels,'text',{'font-size':priority?12:10.5,fill:priority?'#ffe89a':'#f1f8f6','dominant-baseline':'hanging'}),side,value:''};
  labelNodes.set(key,entry);
 }
 if(entry.node.textContent!==text)entry.node.textContent=text;
 attributes(entry.node,{x:Math.round(box.x+2),y:Math.round(box.y+1)});
 entry.value=value;entry.side=side;
 box.label=key;
 if(oldIndex>=0)blocked[oldIndex]=box;else blocked.push(box);
 used.add(key);
 return true;
}
window.setMinimapMoving=moving=>{
 handle.hidden=!moving;
 if(lastFrame)window.renderMinimap(lastFrame);
};
window.renderMinimap=(frame,message)=>{
 clearTimeout(expiry);
 if(!frame||Date.now()>=frame.expiresAt){
  lastFrame=null;scene.setAttribute('display','none');coverage.hidden=true;
  delete svg.dataset.position;status.hidden=false;status.textContent=message||'Poloha už není aktuální.';return;
 }
 lastFrame=frame;attributes(scene,{display:'inline'});
 const position=frame.position.join(',');
 if(svg.dataset.position!==position)svg.dataset.position=position;
 status.hidden=true;
 expiry=setTimeout(()=>window.renderMinimap(null),frame.expiresAt-Date.now());
 attributes(background,{d:frame.network||''});
 coverage.hidden=frame.networkStatus!=='missing'||!!(frame.passed||frame.ahead);
 for(const paths of [outlines,routes])for(const [name,node] of paths)attributes(node,{d:frame[name]});
 if(!credited&&(frame.network||frame.passed||frame.ahead)){
  credited=true;credit.hidden=false;setTimeout(()=>{credit.hidden=true;},6500);
 }
 const stationKeys=new Set();
 for(const station of frame.stations){
  stationKeys.add(station.id);
  let node=stationNodes.get(station.id);
  if(!node){node=element(stations,'rect',{rx:.5,stroke:'#132027','stroke-width':1.4});stationNodes.set(station.id,node);}
  const r=station.next?3.5:2.8;
  attributes(node,{x:(station.x-r).toFixed(1),y:(station.y-r).toFixed(1),width:2*r,height:2*r,fill:station.next?'#ffe89a':'#cbd7d1'});
 }
 removeMissing(stationNodes,stationKeys,node=>node.remove());
 const trainKeys=new Set();
 for(const marker of frame.trains){
  trainKeys.add(marker.id);
  let symbol=trainNodes.get(marker.id);
  const player=marker.type==='user';
  if(symbol&&symbol.player!==player){removeTrain(symbol);symbol=null;}
  if(!symbol){symbol=trainSymbol(traffic,false,player);trainNodes.set(marker.id,symbol);}
  positionTrain(symbol,marker);
 }
 removeMissing(trainNodes,trainKeys,removeTrain);
 positionTrain(ownSymbol,frame.own);
 const blocked=[markerBox(frame.own,10),...frame.stations.map(s=>markerBox(s,s.next?5:4)),...frame.trains.map(t=>markerBox(t,t.type==='user'?8:6))];
 if(!coverage.hidden)blocked.push({x:4,y:H-15,w:110,h:15});
 if(!credit.hidden)blocked.push({x:113,y:H-15,w:135,h:15});
 const used=new Set();
 const nextMarker=frame.stations.find(s=>s.next);
 if(frame.next)textLabel('next',nextMarker?frame.next:'Příští · '+frame.next,nextMarker,blocked,used,true);
 // Keep the closest visible station ahead of optional traffic labels. Render at
 // most three ordinary names, so a busy junction leaves room for train numbers.
 const nearbyStations=frame.stations.filter(s=>!s.next).sort((a,b)=>
  Math.hypot(a.x-frame.own.x,a.y-frame.own.y)-Math.hypot(b.x-frame.own.x,b.y-frame.own.y));
 const labelStation=s=>textLabel('s:'+s.id,s.text,s,blocked,used);
 let firstStation=nearbyStations.find(labelStation);
 for(const train of frame.trains)textLabel('t:'+train.id,train.number,train,blocked,used);
 let stationCount=firstStation?1:0;
 for(const station of nearbyStations){
  if(stationCount>=3)break;
  if(station!==firstStation&&labelStation(station))stationCount++;
 }
 // A nickname must not displace a station label or another train's number.
 for(const train of frame.trains){
  const k='t:'+train.id;
  if(train.type==='user'&&train.nickname&&used.has(k))
   textLabel(k,train.number+' · '+train.nickname,train,blocked,used);
 }
 removeMissing(labelNodes,used,entry=>entry.node.remove());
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
   await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(minimapDocumentHtml));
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
