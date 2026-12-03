import {layoutMapLabels,type MapLabelPlacement} from '@/services/mapLabelLayout';
import {trainCategory} from '@/services/trainCategory';
import {canAnimateOnRail,canInterpolate,dispatcherStatus,isMapFeedFresh} from '@/services/mapPresentation';
import L from 'leaflet';
import type {Train,StationCoord} from '@/types/trains';
import {bearingDeg} from '@/services/geo';
const trainSvg='<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M7 2h10c3 0 4 3 4 6v12c0 2-2 3-4 3H7c-2 0-4-1-4-3V8c0-3 1-6 4-6Z"/><path d="M4 11h16M12 3v8M7 23l-2 3m12-3 2 3M7 26h10"/><circle cx="7.5" cy="17.5" r="1"/><circle cx="16.5" cy="17.5" r="1"/></svg>';
const stationSvg='<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 24h22M5 23V11h18v12M3 11l11-8 11 8M11 23v-7h6v7M8 12h3m6 0h3"/><circle cx="14" cy="8.5" r="1.5"/></svg>';
interface Entry {marker:L.Marker;root:HTMLElement;signature:string;click:()=>void;from?:L.LatLng;to?:L.LatLng;start?:number;duration?:number}
export interface MapMarkerOptions {railGeometry?:[number,number][][];train:string|null;station:string|null;trains:boolean;stations:boolean;routeStops?:Set<string>;clustering?:boolean;markerSize?:'small'|'medium'|'large';fetchedAt?:number;fresh?:boolean;animate?:boolean}
interface Position {train:Train;at:number;bearing:number|null}
export class MapMarkers {
 private layoutKey='';private placements=new Map<string,MapLabelPlacement>();private nearby=new Map<string,Train[]>();
 private entries=new Map<string,Entry>();private positions=new Map<string,Position>();
 private operations={created:0,moved:0,icons:0,removed:0,frames:0};private raf=0;private lastFrame=0;private staleTimer:ReturnType<typeof setTimeout>|null=null;private moving=false;
 constructor(private map:L.Map,private selectTrain:(train:Train)=>void,private selectStation:(station:StationCoord)=>void){}
 private upsert(key:string,lat:number,lon:number,kind:string,title:string,click:()=>void):Entry {
  let entry=this.entries.get(key);
  if(!entry){const root=document.createElement('div');const cluster=kind==='cluster-entity';const marker=L.marker([lat,lon],{icon:L.divIcon({className:'map-entity '+kind,html:root,iconSize:cluster?[32,32]:[28,28],iconAnchor:cluster?[16,16]:[14,14]}),alt:title,title,zIndexOffset:kind==='station-entity'?100:500}).addTo(this.map);entry={marker,root,signature:'',click};this.entries.set(key,entry);marker.on('click',()=>entry!.click());this.operations.created++;}
  entry.click=click;return entry;
 }
 private avatar(url:string|null|undefined,root:HTMLElement,show=true){
  const valid=show&&url&&/^https:\/\/(avatars\.[a-z.]*steamstatic\.com|steamcdn-a\.akamaihd\.net)\//.test(url);let img=root.querySelector<HTMLImageElement>(':scope > .steam-avatar');
  if(!valid){img?.remove();return;}if(!img){img=document.createElement('img');img.alt='Steam avatar';img.className='steam-avatar';img.referrerPolicy='no-referrer';img.onerror=()=>img?.remove();root.append(img);}if(img.getAttribute('src')!==url)img.src=url!;
 }
 private label(root:HTMLElement,cls:string,text:string,show:boolean){let node=root.querySelector<HTMLSpanElement>(':scope > .'+cls);if(!show){node?.remove();return;}if(!node){node=document.createElement('span');node.className=cls;root.append(node);}if(node.textContent!==text)node.textContent=text;}
 private locate(entry:Entry,lat:number,lon:number){const pos=entry.marker.getLatLng();if(pos.lat!==lat||pos.lng!==lon){entry.marker.setLatLng([lat,lon]);this.operations.moved++;}}
 private stopMotion(){cancelAnimationFrame(this.raf);this.raf=0;this.lastFrame=0;for(const e of this.entries.values())e.to=undefined;}
 setActive(active:boolean){if(!active){this.moving=false;this.stopMotion();}}
 private frame=(time:number)=>{
  this.raf=0;if(!this.moving||document.hidden||document.documentElement.dataset.windowActive==='false'||document.documentElement.dataset.animations==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches){this.stopMotion();return;}
  // Bound work for dense views; small views retain the native refresh cadence.
  if(this.entries.size>150&&time-this.lastFrame<30){this.raf=requestAnimationFrame(this.frame);return;}this.lastFrame=time;
  let pending=false;const bounds=this.map.getBounds();
  for(const e of this.entries.values())if(e.from&&e.to&&e.start!==undefined&&e.duration){const t=Math.min(1,Math.max(0,(time-e.start)/e.duration));if(bounds.contains(e.to))this.locate(e,e.from.lat+(e.to.lat-e.from.lat)*t,e.from.lng+(e.to.lng-e.from.lng)*t);if(t<1)pending=true;else e.to=undefined;}
  this.operations.frames++;if(pending)this.raf=requestAnimationFrame(this.frame);
 };
 sync(trains:Train[],stations:StationCoord[],o:MapMarkerOptions){
  const stamp=o.fetchedAt??Date.now(),fresh=o.fresh!==false&&isMapFeedFresh(stamp),animate=fresh&&o.animate!==false&&!document.hidden&&document.documentElement.dataset.animations!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.moving=animate;if(!animate)this.stopMotion();if(this.staleTimer)clearTimeout(this.staleTimer);if(fresh)this.staleTimer=setTimeout(()=>{this.moving=false;this.stopMotion();for(const e of this.entries.values()){e.root.classList.add('data-stale');e.signature='';}},Math.max(0,15001-(Date.now()-stamp)));
  const zoom=this.map.getZoom(),bounds=this.map.getBounds().pad(.18),live=new Set<string>(),labelRects:{x:number;y:number;w:number;h:number}[]=[];
  const reserve=(x:number,y:number,text:string,force=false)=>{const r={x:x-Math.min(180,text.length*6+12)/2,y:y-10,w:Math.min(180,text.length*6+12),h:21};if(!force&&labelRects.some(a=>a.x<r.x+r.w&&a.x+a.w>r.x&&a.y<r.y+r.h&&a.y+a.h>r.y))return false;labelRects.push(r);return true;};
  const visible=trains.filter(t=>bounds.contains([t.lat,t.lon])),screenPoints=new Map(visible.map(t=>[t.number,this.map.latLngToContainerPoint([t.lat,t.lon])])),pixels=o.trains?[...screenPoints.values()]:[];
  const identity=(t:Train)=>t.serverCode+':'+(t.runId??'')+':'+t.id+':'+t.number;
  // Observe every confirmed snapshot, including clustered/off-screen trains. Rendering never changes source data.
  const bearings=new Map<string,number|null>(),interpolate=new Map<string,boolean>();
  for(const t of trains){const key=identity(t),old=this.positions.get(key);let bearing=old?.bearing??null;const changed=!old||stamp>old.at;if(changed){const valid=!!old&&canInterpolate(old.train,t,stamp-old.at);interpolate.set(key,valid&&t.number===o.train&&canAnimateOnRail(old!.train,t,o.railGeometry??[]));if(valid)bearing=bearingDeg(old!.train.lat,old!.train.lon,t.lat,t.lon);else if(!old||t.speedKmh===null||t.speedKmh<=1||stamp-old.at>15000||Math.abs(t.lat-old.train.lat)>.01||Math.abs(t.lon-old.train.lon)>.01)bearing=null;this.positions.set(key,{train:{...t},at:stamp,bearing});}bearings.set(key,bearing);}
  const layoutKey=[zoom,o.markerSize,o.train,o.clustering,...visible.map(t=>{const p=screenPoints.get(t.number)!;return t.number+':'+Math.round(p.x/8)+','+Math.round(p.y/8);})].join('|');
  if(layoutKey!==this.layoutKey){this.layoutKey=layoutKey;this.placements=o.clustering===false?layoutMapLabels(visible.map(t=>{const p=screenPoints.get(t.number)!;return {id:t.number,x:p.x,y:p.y,selected:t.number===o.train};}),o.markerSize):new Map();this.nearby.clear();for(const t of visible)if(this.placements.get(t.number)?.crowded){const p=screenPoints.get(t.number)!;this.nearby.set(t.number,visible.filter(a=>{const q=screenPoints.get(a.number)!;return Math.hypot(q.x-p.x,q.y-p.y)<100;}));}}
  const groups=new Map<string,Train[]>();if(o.trains)for(const t of visible){const p=this.map.project([t.lat,t.lon]),key=o.clustering!==false&&zoom<11&&o.train!==t.number?'cluster:'+Math.floor(p.x/42)+':'+Math.floor(p.y/42):'train:'+identity(t);const group=groups.get(key);if(group)group.push(t);else groups.set(key,[t]);}
  for(const [groupKey,group] of [...groups].sort((a,b)=>Number(b[1][0].number===o.train)-Number(a[1][0].number===o.train))){
   const t=group[0],cluster=group.length>1,key=cluster?groupKey:'train:'+identity(t);live.add(key);
   const e=this.upsert(key,t.lat,t.lon,cluster?'cluster-entity':'train-entity',cluster?group.length+' vlaků':'Vlak '+t.number,cluster?()=>this.map.setView([t.lat,t.lon],Math.min(zoom+2,16)):()=>{const close=this.nearby.get(t.number)?.map(previous=>trains.find(current=>current.number===previous.number)??previous);if(close&&close.length>1){const list=document.createElement('div');list.className='nearby-train-list';const title=document.createElement('strong');title.textContent='Vlaky v tomto místě';list.append(title);for(const item of close){const b=document.createElement('button');b.textContent=(trainCategory(item).label||'Vlak')+' '+item.number;b.onclick=()=>{this.map.closePopup();this.selectTrain(item);};list.append(b);}L.popup().setLatLng([t.lat,t.lon]).setContent(list).openOn(this.map);}else this.selectTrain(t);}),r=e.root;
   if(cluster){r.className='train-cluster'+(o.train?' is-muted':'')+(!fresh?' data-stale':'');if(r.textContent!==String(group.length))r.textContent=String(group.length);this.locate(e,t.lat,t.lon);continue;}
   const selected=o.train===t.number,category=trainCategory(t),bearing=bearings.get(identity(t))??null,p=this.map.latLngToContainerPoint([t.lat,t.lon]);const size=o.markerSize??'medium',placement=this.placements.get(t.number)??{dx:0,dy:0,crowded:false},label=o.clustering===false||((selected||zoom>=9)&&reserve(p.x,p.y-24,t.number,selected));if(label)labelRects.push({x:p.x+placement.dx-28,y:p.y+placement.dy-26,w:56,h:52});
   const signature=[t.type,selected,t.avatarUrl,label,bearing,category.key,!!o.train,size,fresh,placement.dx,placement.dy,placement.crowded].join('|');
   if(signature!==e.signature){
    if(!r.querySelector('.train-body')){const body=document.createElement('span');body.className='train-body';body.innerHTML=trainSvg;r.append(body);const dir=document.createElement('span');dir.className='train-direction';dir.innerHTML='<span class="ahead-arrow"></span>';r.append(dir);}
    r.className='rail-train variant-a compact-train'+(o.train&&!selected?' is-muted':'')+(t.type==='user'?' player':t.type==='bot'?' ai':' driver-unknown')+(selected?' chosen':'')+(!fresh?' data-stale':'');r.style.setProperty('--train-dx',placement.dx+'px');r.style.setProperty('--train-dy',placement.dy+'px');r.style.setProperty('--train-leader',Math.hypot(placement.dx,placement.dy)+'px');r.style.setProperty('--train-angle',Math.atan2(-placement.dy,-placement.dx)*180/Math.PI+'deg');r.dataset.offset=String(!!placement.dx||!!placement.dy);r.dataset.crowded=String(placement.crowded);this.label(r,'train-dense', '⋯',placement.crowded);r.dataset.category=category.key;r.dataset.size=size;r.style.setProperty('--category-color',category.color);r.title='Vlak '+t.number+' · '+category.label+' · '+(t.type==='user'?'Hráč':t.type==='bot'?'AI':'Řízení neznámé');
    const direction=r.querySelector<HTMLElement>('.train-direction')!;direction.hidden=bearing===null||!fresh||t.speedKmh===null||t.speedKmh<=1;direction.style.transform='rotate('+(bearing??0)+'deg)';this.avatar(t.avatarUrl,r);this.label(r,'train-number',t.number,label);e.signature=signature;this.operations.icons++;
   }
   if(animate&&interpolate.get(identity(t))){e.from=e.marker.getLatLng();e.to=L.latLng(t.lat,t.lon);e.start=performance.now();e.duration=650;}else if(!e.to||!animate){e.to=undefined;this.locate(e,t.lat,t.lon);}
  }
  if(o.stations)for(const s of stations){if(!bounds.contains([s.lat,s.lon]))continue;const key='station:'+s.name;live.add(key);const selected=o.station===s.name,route=!!o.routeStops?.has(s.name),status=dispatcherStatus(s),avatar=s.dispatchers?.[0]?.avatarUrl,p=this.map.latLngToContainerPoint([s.lat,s.lon]);let offset=[0,0];
   if(pixels.some(t=>(t.x-p.x)**2+(t.y-p.y)**2<34**2)){let best=Infinity;for(const candidate of [[-32,24],[32,24],[-38,-15],[38,-15],[0,42]]){const score=pixels.reduce((sum,t)=>sum+Math.max(0,36**2-(t.x-p.x-candidate[0])**2-(t.y-p.y-candidate[1])**2),0);if(score<best){best=score;offset=candidate;}if(!score)break;}}
   const label=(selected||zoom>=11||route)&&reserve(p.x+offset[0],p.y+offset[1]+26,s.name,selected),sig=[selected,route,status,avatar,label,...offset,o.markerSize,!!o.train,fresh].join('|'),e=this.upsert(key,s.lat,s.lon,'station-entity',s.name,()=>this.selectStation(s)),r=e.root;
   if(e.signature!==sig){if(!r.querySelector('svg'))r.innerHTML=stationSvg;r.className='map-station-symbol variant-a dispatcher-building '+status+(selected?' selected':'')+(route?' route-stop':'')+(o.train&&!selected&&!route?' is-muted':'')+(!fresh?' data-stale':'');r.dataset.size=o.markerSize??'medium';r.style.setProperty('--marker-scale',selected||route?'1':o.markerSize==='small'?'.65':o.markerSize==='large'?'1':'.75');r.title=s.name+' · '+(status==='occupied'?'Výpravna obsazena hráčem':status==='free'?'Výpravna bez hráče':'Obsazení neznámé');r.style.setProperty('--station-dx',offset[0]+'px');r.style.setProperty('--station-dy',offset[1]+'px');r.classList.toggle('station-callout',!!offset[0]||!!offset[1]);r.style.setProperty('--leader-length',Math.hypot(...offset)+'px');r.style.setProperty('--leader-angle',Math.atan2(-offset[1],-offset[0])*180/Math.PI+'deg');this.avatar(avatar,r,zoom>=10);this.label(r,'map-station-name',s.name,label);e.signature=sig;this.operations.icons++;}
  }
  for(const [key,e] of this.entries)if(!live.has(key)){e.marker.remove();this.entries.delete(key);this.operations.removed++;}const ids=new Set(trains.map(identity));for(const id of this.positions.keys())if(!ids.has(id))this.positions.delete(id);
  if(animate&&!this.raf&&[...this.entries.values()].some(e=>e.to))this.raf=requestAnimationFrame(this.frame);
 }
 diagnostics(){return {...this.operations,active:this.entries.size};}
 clear(){this.layoutKey='';this.placements.clear();this.nearby.clear();this.stopMotion();if(this.staleTimer)clearTimeout(this.staleTimer);this.staleTimer=null;for(const e of this.entries.values())e.marker.remove();this.entries.clear();this.positions.clear();}
}
