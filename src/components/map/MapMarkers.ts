import {layoutMapLabels,type MapLabelPlacement} from '@/services/mapLabelLayout';
import {PC_REGIONAL_ZOOM,mapLabelOverlaps,pcStationRank,type MapLabelRect} from '@/services/pcMapLayout';
import {DISPATCH_TRAIN_DIAMETER,dispatchTrainOffsets} from '@/services/dispatchTrainLayout';
import {NetworkTrainSelection} from '@/services/networkTrainSelection';
import {trainCategory} from '@/services/trainCategory';
import {canAnimateOnRail,canInterpolate,dispatcherStatus,isMapFeedFresh} from '@/services/mapPresentation';
import L from 'leaflet';
import {vehicleInfo} from '@/data/wikiMedia';
import type {Train,StationCoord} from '@/types/trains';
import {bearingDeg} from '@/services/geo';
const trainSvg='<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M7 2h10c3 0 4 3 4 6v12c0 2-2 3-4 3H7c-2 0-4-1-4-3V8c0-3 1-6 4-6Z"/><path d="M4 11h16M12 3v8M7 23l-2 3m12-3 2 3M7 26h10"/><circle cx="7.5" cy="17.5" r="1"/><circle cx="16.5" cy="17.5" r="1"/></svg>';
const stationSvg='<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 24h22M5 23V11h18v12M3 11l11-8 11 8M11 23v-7h6v7M8 12h3m6 0h3"/><circle cx="14" cy="8.5" r="1.5"/></svg>';
const personSvg='<svg class="marker-person" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1Z"/></svg>';
const stationSize=(station:StationCoord)=>dispatcherStatus(station)==='occupied'?30:24;
interface Entry {marker:L.Marker;root:HTMLElement;signature:string;click:()=>void;train?:Train;preview?:boolean;fresh?:boolean;from?:L.LatLng;to?:L.LatLng;start?:number;duration?:number}
export interface MapMarkerOptions {pcOverlap?:boolean;dispatch?:boolean;pcNetwork?:boolean;inlinePeople?:boolean;ownTrain?:string|null;railGeometry?:[number,number][][];train:string|null;station:string|null;trains:boolean;stations:boolean;routeStops?:Set<string>;clustering?:boolean;markerSize?:'small'|'medium'|'large';fetchedAt?:number;vehiclePreview?:boolean;fresh?:boolean;animate?:boolean}
interface PcGroup {
 key: string;
 trains: Train[];
 protectedTrain?: Train;
 offset?: L.Point;
}
interface Position {train:Train;at:number;bearing:number|null}
export class MapMarkers {
 private readonly networkSelection=new NetworkTrainSelection();
 private groupLinks=new Set<string>();
 private groupZoom=-1;
 private pcLabelZoom=-1;
 private pcVisibleLabels=new Set<string>();
 private groupAnchors=new Map<string,string>();
 private groupPopup:L.Popup|null=null;
 private groupRows:Train[]=[];
 private hover:L.Marker|null=null;
 private hoverNumber:string|null=null;
 private layoutKey='';private placements=new Map<string,MapLabelPlacement>();private nearby=new Map<string,Train[]>();
 private entries=new Map<string,Entry>();private positions=new Map<string,Position>();
 private operations={created:0,moved:0,icons:0,removed:0,frames:0};private raf=0;private lastFrame=0;private staleTimer:ReturnType<typeof setTimeout>|null=null;private moving=false;
 constructor(private map:L.Map,private selectTrain:(train:Train)=>void,private selectStation:(station:StationCoord)=>void){}
 private upsert(key:string,lat:number,lon:number,kind:string,title:string,click:()=>void):Entry {
  let entry=this.entries.get(key);
  if(!entry){const root=document.createElement('div');const cluster=kind==='cluster-entity';const marker=L.marker([lat,lon],{icon:L.divIcon({className:'map-entity '+kind,html:root,iconSize:cluster?[32,32]:[28,28],iconAnchor:cluster?[16,16]:[14,14]}),alt:title,title,zIndexOffset:kind==='station-entity'?100:500}).addTo(this.map);entry={marker,root,signature:'',click};this.entries.set(key,entry);marker.on('click',()=>{marker.closeTooltip();entry!.click();});
   if(kind==='train-entity')marker.on('mouseover',()=>{
    const train=entry?.train;
    if(!entry?.preview||!train)return;
    const card=document.createElement('div');card.className='v2-train-hover';
    const fallback=document.createElement('span');fallback.className='v2-hover-fallback';fallback.innerHTML=trainSvg;card.append(fallback);
    const media=vehicleInfo(train.vehicles??[]);
    if(media.image){
     const img=document.createElement('img');img.alt='';img.src=media.image;
     img.onload=()=>fallback.replaceWith(img);
    }
    const label=document.createElement('div'),heading=document.createElement('strong'),speed=document.createElement('small');
    heading.textContent='Vlak '+train.number;
    speed.textContent=entry.fresh&&train.speedKmh!==null?Math.round(train.speedKmh)+' km/h':entry.fresh?'Rychlost neznámá':'Zastaralý údaj';
    label.append(heading,speed);card.append(label);
    marker.unbindTooltip().bindTooltip(card,{direction:'top',offset:[0,-22],opacity:1,className:'v2-train-tooltip'}).openTooltip();
   });this.operations.created++;}
  entry.click=click;return entry;
 }
 private pcGroups(visible:Train[],points:Map<string,L.Point>,o:MapMarkerOptions):PcGroup[]{
  const ordered=[...visible].sort((a,b)=>a.number.localeCompare(b.number));
  const stableZoom=this.groupZoom===this.map.getZoom();
  this.groupZoom=this.map.getZoom();
  const links=new Set<string>();
  const diameter=(this.map.getZoom()<PC_REGIONAL_ZOOM?18:23)*(o.markerSize==='small'?.82:o.markerSize==='large'?1.2:1);
  const isProtected=(t:Train)=>t.number===o.train||t.number===o.ownTrain;
  const protectedTrains=ordered.filter(isProtected);
  const hit=(a:Train,b:Train,extra=0)=>{
   const key=[a.number,b.number].sort().join('|');
   const distance=points.get(a.number)!.distanceTo(points.get(b.number)!);
   const overlaps=distance<diameter+extra+(stableZoom&&this.groupLinks.has(key)?2:0);
   if(overlaps)links.add(key);
   return overlaps;
  };
  const attached=new Map<string,Train[]>();
  const groups:PcGroup[]=protectedTrains.map(t=>({key:'train:'+t.number,trains:[t]}));
  const rest=ordered.filter(t=>{
   if(isProtected(t))return false;
   if(o.clustering===false)return true;
   const near=protectedTrains.filter(p=>hit(p,t,5)).sort((a,b)=>points.get(a.number)!.distanceTo(points.get(t.number)!)-points.get(b.number)!.distanceTo(points.get(t.number)!))[0];
   if(!near)return true;
   const list=attached.get(near.number)??[];
   list.push(t);attached.set(near.number,list);
   return false;
  });
  const remaining=new Set(rest);
  const nextAnchors=new Map<string,string>();
  // Reuse the previous anchor within this view before forming any new groups.
  const seeds=[...rest].sort((a,b)=>Number(this.groupAnchors.get(b.number)===b.number)-Number(this.groupAnchors.get(a.number)===a.number));
  for(const anchor of seeds){
   if(!remaining.delete(anchor))continue;
   const members=[anchor];
   if(o.clustering!==false)for(const other of remaining){
    if(hit(anchor,other)){remaining.delete(other);members.push(other);}
   }
   if(members.length>1)for(const t of members)nextAnchors.set(t.number,anchor.number);
   groups.push({key:'overlap:'+anchor.number,trains:members});
  }
  const occupied=groups.map(g=>points.get(g.trains[0].number)!);
  for(const train of protectedTrains){
   const members=attached.get(train.number);
   if(!members?.length)continue;
   const point=points.get(train.number)!;
   const candidates=[[33,8],[-33,8],[33,-15],[-33,-15],[0,34],[45,22],[-45,22],[0,49],[57,8],[-57,8]];
   const offset=candidates.map(([x,y])=>L.point(x,y)).sort((a,b)=>{
    const score=(p:L.Point)=>occupied.reduce((sum,q)=>sum+Math.max(0,32-point.add(p).distanceTo(q)),0);
    return score(a)-score(b);
   })[0];
   occupied.push(point.add(offset));
   groups.push({key:'overlap-near:'+train.number,trains:members,protectedTrain:train,offset});
  }
  this.groupLinks=links;
  this.groupAnchors=nextAnchors;
  return groups;
 }
 private clearHighlight(){
  this.hover?.remove();
  this.hover=null;
  this.hoverNumber=null;
 }
 private openGroup(trains:Train[],anchor:L.LatLng){
  this.groupRows=trains;
  const list=document.createElement('div');
  list.className='nearby-train-list pc-group-list';
  const title=document.createElement('strong');
  title.textContent='Vlaky v tomto místě';
  list.append(title);
  for(const train of trains){
   const row=document.createElement('button');
   row.type='button';
   row.dataset.train=train.number;
   const number=document.createElement('b');
   number.textContent=train.number+(train.type==='bot'?' · BOT':'');
   const route=document.createElement('small');
   route.textContent=train.endStation?'Směr '+train.endStation:'';
   row.append(number,route);
   const highlight=()=>{
    this.clearHighlight();
    const current=this.groupRows.find(t=>t.number===train.number);
    if(!current)return;
    this.hoverNumber=current.number;
    this.hover=L.marker([current.lat,current.lon],{
     pane:'tooltipPane',interactive:false,keyboard:false,
     icon:L.divIcon({className:'pc-hover-ring',iconSize:[34,34],iconAnchor:[17,17]})
    }).addTo(this.map);
   };
   row.onmouseenter=row.onfocus=highlight;
   row.onmouseleave=row.onblur=()=>this.clearHighlight();
   row.onclick=()=>{
    const current=this.groupRows.find(t=>t.number===train.number);
    if(current){this.clearHighlight();this.selectTrain(current);}
   };
   list.append(row);
  }
  this.groupPopup?.remove();
  this.groupPopup=L.popup({autoPan:false,maxHeight:295,className:'pc-map-group-popup'}).setLatLng(anchor).setContent(list).openOn(this.map);
  this.groupPopup.once('remove',()=>this.clearHighlight());
 }
 private avatar(url:string|null|undefined,root:HTMLElement,show=true,keepFallback=false){
  const valid=show&&url&&/^https:\/\/(avatars\.[a-z.]*steamstatic\.com|steamcdn-a\.akamaihd\.net)\//.test(url);let img=root.querySelector<HTMLImageElement>(':scope > .steam-avatar');
  if(!valid){img?.remove();return;}if(!img){img=document.createElement('img');img.alt='Steam avatar';img.className='steam-avatar';img.referrerPolicy='no-referrer';img.onerror=()=>{if(keepFallback)img!.hidden=true;else img?.remove();};root.append(img);}if(img.getAttribute('src')!==url){img.hidden=false;img.src=url!;}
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
  const pcOverview=!!o.pcOverlap&&!o.dispatch&&zoom<PC_REGIONAL_ZOOM;
  const individual=!!(o.dispatch||o.pcNetwork);
  const previousLabels=zoom===this.pcLabelZoom?this.pcVisibleLabels:new Set<string>();
  const visibleLabels=new Set<string>();
  const reserve=(x:number,y:number,text:string,force=false)=>{const r={x:x-Math.min(180,text.length*6+12)/2,y:y-10,w:Math.min(180,text.length*6+12),h:21};if(!force&&labelRects.some(a=>a.x<r.x+r.w&&a.x+a.w>r.x&&a.y<r.y+r.h&&a.y+a.h>r.y))return false;labelRects.push(r);return true;};
  const identity=(t:Train)=>t.serverCode+':'+(t.runId??'')+':'+t.id+':'+t.number;
  const priority=(t:Train)=>t.number===o.train?2:o.pcOverlap&&t.number===o.ownTrain?1:0;
  const inView=trains.filter(t=>bounds.contains([t.lat,t.lon]));
  const screenPoints=new Map(inView.map(t=>[t.number,this.map.latLngToContainerPoint([t.lat,t.lon])]));
  const pixels=o.trains?[...screenPoints.values()]:[];
  const scale=o.markerSize==='small'?.82:o.markerSize==='large'?1.2:1;
  // Only the main network map uses the approved larger visual markers.
  const trainDiameter=o.pcNetwork?24:DISPATCH_TRAIN_DIAMETER;
  const stationMarkerScale=o.pcNetwork?(o.markerSize==='large'?1.08:1):scale;
  const stationMarkerSize=(s:StationCoord)=>o.pcNetwork?(dispatcherStatus(s)==='occupied'?(pcOverview?26:34):(pcOverview?20:28))*stationMarkerScale:stationSize(s)*scale;
  const pointFor=(t:Train)=>{
   const {x,y}=screenPoints.get(t.number)!;
   return {id:t.number,x,y,priority:o.pcNetwork?priority(t):0};
  };
  let visible=inView;
  if(o.pcNetwork&&pcOverview&&o.trains){
   const sample=this.networkSelection.select(trains.map(t=>{
    const {x,y}=this.map.project([t.lat,t.lon],zoom);
    return {id:identity(t),x,y};
   }),zoom);
   const protectedPoints=inView.filter(t=>priority(t)>0).map(pointFor);
   visible=inView.filter(t=>priority(t)>0||sample.has(identity(t))&&protectedPoints.every(p=>
    screenPoints.get(t.number)!.distanceTo([p.x,p.y])>=DISPATCH_TRAIN_DIAMETER*scale));
  }
  // Observe every confirmed snapshot, including clustered/off-screen trains. Rendering never changes source data.
  const bearings=new Map<string,number|null>(),interpolate=new Map<string,boolean>();
  for(const t of trains){const key=identity(t),old=this.positions.get(key);let bearing=old?.bearing??null;const changed=!old||stamp>old.at;if(changed){const valid=!!old&&canInterpolate(old.train,t,stamp-old.at);interpolate.set(key,valid&&t.number===o.train&&canAnimateOnRail(old!.train,t,o.railGeometry??[]));if(valid)bearing=bearingDeg(old!.train.lat,old!.train.lon,t.lat,t.lon);else if(o.pcOverlap||!old||t.speedKmh===null||t.speedKmh<=1||stamp-old.at>15000||Math.abs(t.lat-old.train.lat)>.01||Math.abs(t.lon-old.train.lon)>.01)bearing=null;this.positions.set(key,{train:{...t},at:stamp,bearing});}bearings.set(key,bearing);}
  if(!o.pcOverlap){
  const layoutKey=[zoom,o.markerSize,o.train,o.clustering,...visible.map(t=>{const p=screenPoints.get(t.number)!;return t.number+':'+Math.round(p.x/8)+','+Math.round(p.y/8);})].join('|');
  if(layoutKey!==this.layoutKey){this.layoutKey=layoutKey;this.placements=o.clustering===false?layoutMapLabels(visible.map(t=>{const p=screenPoints.get(t.number)!;return {id:t.number,x:p.x,y:p.y,selected:t.number===o.train};}),o.markerSize):new Map();this.nearby.clear();for(const t of visible)if(this.placements.get(t.number)?.crowded){const p=screenPoints.get(t.number)!;this.nearby.set(t.number,visible.filter(a=>{const q=screenPoints.get(a.number)!;return Math.hypot(q.x-p.x,q.y-p.y)<100;}));}}
  }
  const groups=new Map<string,Train[]>();if(o.trains&&!o.pcOverlap)for(const t of visible){const p=this.map.project([t.lat,t.lon]),key=o.clustering!==false&&zoom<11&&o.train!==t.number?'cluster:'+Math.floor(p.x/42)+':'+Math.floor(p.y/42):'train:'+identity(t);const group=groups.get(key);if(group)group.push(t);else groups.set(key,[t]);}
  const individualOffsets=individual&&o.trains?dispatchTrainOffsets(
   (o.pcNetwork&&pcOverview?visible.filter(t=>priority(t)>0):visible).map(pointFor),scale*trainDiameter/DISPATCH_TRAIN_DIAMETER
  ):null;
  const entries:PcGroup[]=o.pcOverlap
   ?!o.trains?[]:individualOffsets?visible.map(t=>{
    const offset=individualOffsets.get(t.number);
    return {key:identity(t),trains:[t],offset:offset?L.point(offset.dx,offset.dy):undefined};
   }):this.pcGroups(visible,screenPoints,o)
   :[...groups].map(([key,trains])=>({key,trains}));
  const displayPoint=(t:Train)=>{
   const p=screenPoints.get(t.number)!,offset=individualOffsets?.get(t.number);
   return offset?p.add([offset.dx,offset.dy]):p;
  };
  const iconRects=entries.map(g=>{
   const p=screenPoints.get((g.protectedTrain??g.trains[0]).number)!.add(g.offset??L.point(0,0));
   const cluster=g.trains.length>1||!!g.protectedTrain;
   const protectedMarker=!!g.protectedTrain||g.trains[0].number===o.train||g.trains[0].number===o.ownTrain;
   const radius=cluster?(g.protectedTrain?13:16)
    :(individual?trainDiameter/2+(protectedMarker?7:1):pcOverview&&!protectedMarker?12:15)*scale;
   return {x:p.x-radius,y:p.y-radius,w:2*radius,h:2*radius};
  });
  const collides=(r:MapLabelRect)=>iconRects.some(a=>mapLabelOverlaps(a,r))||labelRects.some(a=>mapLabelOverlaps(a,r));
  const visibleStations=o.stations?stations.filter(s=>bounds.contains([s.lat,s.lon])):[];
  const stationLabels=new Map<StationCoord,[number,number]>();
  if(o.inlinePeople){
   for(const station of visibleStations){const p=this.map.latLngToContainerPoint([station.lat,station.lon]);const size=stationMarkerSize(station);iconRects.push({x:p.x-size/2,y:p.y-size/2,w:size,h:size});}
  }
  const numberRect=(p:L.Point,number:string)=>{const w=Math.max(37,number.length*7+12);return {x:p.x-w/2,y:p.y-38,w,h:20};};
  const placeStationLabels=(major:boolean)=>{
   const ranked=visibleStations.map(s=>({s,rank:pcStationRank(s.name),priority:s.name===o.station||!!o.routeStops?.has(s.name)}))
    .filter(x=>major?(x.priority||x.rank>0&&zoom>=PC_REGIONAL_ZOOM||o.pcNetwork&&x.rank>=2):(!x.priority&&x.rank===0&&zoom>=11))
    .sort((a,b)=>Number(b.s.name===o.station)-Number(a.s.name===o.station)||b.rank-a.rank||Number(b.priority)-Number(a.priority)||a.s.name.localeCompare(b.s.name));
   const stationIcons=visibleStations.map(s=>{const p=this.map.latLngToContainerPoint([s.lat,s.lon]);const size=o.inlinePeople?stationMarkerSize(s):22;return {x:p.x-size/2,y:p.y-size/2,w:size,h:size};});
   for(const {s,rank} of ranked){
    const p=this.map.latLngToContainerPoint([s.lat,s.lon]);
    const w=Math.min(210,Math.ceil(s.name.length*(rank?8:6.5)+12)),h=22;
    const side=w/2+(o.pcNetwork?stationMarkerSize(s)/2+4:17);
    const vertical=o.pcNetwork?stationMarkerSize(s)/2+h/2+4:25;
    for(const [x,y] of (o.pcNetwork?[[0,vertical],[side,0],[-side,0],[0,-vertical],[side,vertical],[-side,vertical],[side,-vertical],[-side,-vertical],[0,42],[0,-42]]:[[0,25],[side,0],[-side,0],[0,-25],[side,22],[-side,22],[side,-22],[-side,-22],[0,42],[0,-42]])){
     const rect={x:p.x+x-w/2,y:p.y+y-h/2,w,h};
     if(collides(rect)||stationIcons.some(icon=>mapLabelOverlaps(icon,rect)))continue;
     stationLabels.set(s,[x,y]);labelRects.push(rect);break;
    }
   }
  };
  const dispatchLabelOffsets=new Map<string,[number,number]>();
  const dispatchLabelObstacles:MapLabelRect[]=[];
  if(individual){
   const container=this.map.getContainer(),origin=container.getBoundingClientRect();
   const surface=container.closest('.live-map');
   for(const node of surface?.querySelectorAll('.live-map-toolbar,.map-display-summary,.leaflet-control-zoom')??[]){
    const r=node.getBoundingClientRect();
    dispatchLabelObstacles.push({x:r.left-origin.left,y:r.top-origin.top,w:r.width,h:r.height});
   }
  }
  const placeDispatchNumber=(number:string,rect:MapLabelRect,gap:number,force:boolean)=>{
   const side=rect.w/2+19,size=this.map.getSize();
   const choices:[number,number][]=o.pcNetwork&&!force?[[0,0]]:[[0,0],[side,28],[-side,28],[0,56],[side,10],[-side,10]];
   const offset=choices.find(([dx,dy])=>{
    const candidate={x:rect.x+dx-gap,y:rect.y+dy-gap,w:rect.w+2*gap,h:rect.h+2*gap};
    return candidate.x>=0&&candidate.y>=0&&candidate.x+candidate.w<=size.x&&candidate.y+candidate.h<=size.y
     &&!collides(candidate)&&!dispatchLabelObstacles.some(r=>mapLabelOverlaps(r,candidate));
   })??(force?choices[0]:null);
   if(!offset)return false;
   dispatchLabelOffsets.set(number,offset);
   labelRects.push({...rect,x:rect.x+offset[0],y:rect.y+offset[1]});
   return true;
  };
  if(o.pcOverlap){
   const protectedTrains=visible.filter(t=>o.trains&&(t.number===o.train||t.number===o.ownTrain));
   if(individual)protectedTrains.sort((a,b)=>Number(b.number===o.train)-Number(a.number===o.train));
   for(const t of protectedTrains){
    const rect=numberRect(displayPoint(t),t.number);
    if(individual)placeDispatchNumber(t.number,rect,0,true);
    else labelRects.push(rect);
   }
   placeStationLabels(true);
  }
  if(this.groupPopup&&this.map.hasLayer(this.groupPopup)){
   const current=new Map((o.trains?trains:[]).map(t=>[identity(t),t]));
   const updated=this.groupRows.flatMap(t=>current.get(identity(t))??[]);
   if(!updated.length)this.groupPopup.remove();
   else if(updated.length!==this.groupRows.length)this.openGroup(updated,this.groupPopup.getLatLng()!);
   else {
    this.groupRows=updated;
    const hovered=updated.find(t=>t.number===this.hoverNumber);
    if(hovered)this.hover?.setLatLng([hovered.lat,hovered.lon]);
   }
  }
  const wasLabeled=(g:PcGroup)=>g.trains.length===1&&previousLabels.has(identity(g.trains[0]));
  // Keep the readable numbers ahead of new candidates at the same zoom.
  entries.sort((a,b)=>Number(!!b.protectedTrain)-Number(!!a.protectedTrain)||priority(b.trains[0])-priority(a.trains[0])||
   (o.pcOverlap?Number(wasLabeled(b))-Number(wasLabeled(a)):0)||
   (o.pcNetwork?identity(a.trains[0]).localeCompare(identity(b.trains[0])):0));
  for(const item of entries){
   const {key:groupKey,trains:group,protectedTrain,offset}=item;
   const t=group[0],cluster=group.length>1||!!protectedTrain,key=cluster?groupKey:'train:'+identity(t);
   const anchor=protectedTrain??t;
   live.add(key);
   const e=this.upsert(key,anchor.lat,anchor.lon,cluster?'cluster-entity':'train-entity',cluster?group.length+' vlaků':'Vlak '+t.number,()=>{
    if(cluster){
     if(o.pcOverlap)this.openGroup(group,e.marker.getLatLng());
     else this.map.setView([t.lat,t.lon],Math.min(zoom+2,16));
     return;
    }
    if(o.pcOverlap){this.selectTrain(t);return;}
    const close=this.nearby.get(t.number)?.map(previous=>trains.find(current=>current.number===previous.number)??previous);if(close&&close.length>1){const list=document.createElement('div');list.className='nearby-train-list';const title=document.createElement('strong');title.textContent='Vlaky v tomto místě';list.append(title);for(const item of close){const b=document.createElement('button');b.textContent=(trainCategory(item).label||'Vlak')+' '+item.number;b.onclick=()=>{this.map.closePopup();this.selectTrain(item);};list.append(b);}L.popup().setLatLng([t.lat,t.lon]).setContent(list).openOn(this.map);}else this.selectTrain(t);
   }),r=e.root;
   if(cluster){
    r.className='train-cluster'+(o.pcOverlap?' pc-cluster':'')+(protectedTrain?' pc-near-cluster':'')+(!o.pcOverlap&&o.train?' is-muted':'')+(!fresh?' data-stale':'');
    r.dataset.count=String(group.length);
    if(o.pcOverlap&&e.marker.options.zIndexOffset!==650)e.marker.setZIndexOffset(650);
    r.dataset.members=group.map(member=>member.number).join(' ');
    const caption=protectedTrain?'+'+group.length:String(group.length);
    if(r.textContent!==caption)r.textContent=caption;
    r.style.transform=offset?'translate('+offset.x+'px,'+offset.y+'px)':'';
    r.title=group.length+' vlaků v místě';
    this.locate(e,anchor.lat,anchor.lon);
    continue;
   }
   e.train=t;e.preview=!!o.vehiclePreview;e.fresh=fresh;
   const selected=priority(t)>0,category=trainCategory(t),bearing=bearings.get(identity(t))??null,p=displayPoint(t);
   const size=o.markerSize??'medium',placement=o.pcOverlap?{dx:individual?offset?.x??0:0,dy:individual?offset?.y??0:0,crowded:false}:this.placements.get(t.number)??{dx:0,dy:0,crowded:false};
   const compactOverview=pcOverview&&!o.pcNetwork&&!selected;
   const botLabel=!o.pcOverlap;
   let label:boolean;
   if(o.pcOverlap){
    const rect=numberRect(p,t.number);
    // New labels need a little room to appear. Existing labels only need to still fit.
    const gap=previousLabels.size&&!previousLabels.has(identity(t))?3:0;
    const candidate={x:rect.x-gap,y:rect.y-gap,w:rect.w+2*gap,h:rect.h+2*gap};
    label=selected||(individual?placeDispatchNumber(t.number,rect,gap,false):!pcOverview&&!collides(candidate));
    if(label){if(!selected&&!individual)labelRects.push(rect);visibleLabels.add(identity(t));}
    const z=selected?1050:500;
    if(e.marker.options.zIndexOffset!==z)e.marker.setZIndexOffset(z);
   }else{
    label=o.clustering===false||((selected||zoom>=9)&&reserve(p.x,p.y-24,t.number,selected));
    if(label)labelRects.push({x:p.x+placement.dx-28,y:p.y+placement.dy-26,w:56,h:52});
   }
   const [labelX,labelY]=dispatchLabelOffsets.get(t.number)??[0,0];
   const signature=[labelX,labelY,t.type,selected,t.avatarUrl,label,bearing,category.key,!!o.train,size,fresh,botLabel,o.pcOverlap,compactOverview,placement.dx,placement.dy,placement.crowded].join('|');
   if(signature!==e.signature){
    if(!r.querySelector('.train-body')){const body=document.createElement('span');body.className='train-body';body.innerHTML=trainSvg;r.append(body);const dir=document.createElement('span');dir.className='train-direction';dir.innerHTML='<span class="ahead-arrow"></span>';r.append(dir);}
    if(individual){
     e.marker.getElement()?.setAttribute('aria-label','Vlak '+t.number);
     r.style.setProperty('--dispatch-train-diameter',trainDiameter+'px');
     const labelScale=o.pcNetwork&&compactOverview?scale*.76:scale;
     r.style.setProperty('--dispatch-label-x',labelX/labelScale+'px');
     r.style.setProperty('--dispatch-label-y',labelY/labelScale+'px');
    }
    r.className='rail-train variant-a compact-train'+(o.pcOverlap?' pc-positioned':'')+(compactOverview?' pc-overview-train':'')+(!botLabel?' hide-bot':'')+(o.train&&!selected?' is-muted':'')+(t.type==='user'?' player':t.type==='bot'?' ai':' driver-unknown')+(selected?' chosen':'')+(!fresh?' data-stale':'');r.style.setProperty('--train-dx',placement.dx+'px');r.style.setProperty('--train-dy',placement.dy+'px');r.style.setProperty('--train-leader',Math.hypot(placement.dx,placement.dy)+'px');r.style.setProperty('--train-angle',Math.atan2(-placement.dy,-placement.dx)*180/Math.PI+'deg');r.dataset.offset=String(!!placement.dx||!!placement.dy);r.dataset.crowded=String(placement.crowded);this.label(r,'train-dense', '⋯',placement.crowded);r.dataset.category=category.key;r.dataset.size=size;r.style.setProperty('--category-color',category.color);r.title='Vlak '+t.number+' · '+category.label+' · '+(t.type==='user'?'Hráč':t.type==='bot'?(o.pcOverlap?'BOT / AI':'AI'):'Řízení neznámé');
    const direction=r.querySelector<HTMLElement>('.train-direction')!;direction.hidden=bearing===null||!fresh||t.speedKmh===null||t.speedKmh<=1;direction.style.transform='rotate('+(bearing??0)+'deg)';if(o.inlinePeople){
     const body=r.querySelector<HTMLElement>('.train-body')!;
     const occupant=t.type==='user';
     if(occupant&&!body.querySelector('.marker-person'))body.insertAdjacentHTML('beforeend',personSvg);
     body.classList.toggle('has-player',occupant);
     this.avatar(t.avatarUrl,body,occupant,true);
    }else this.avatar(t.avatarUrl,r);this.label(r,'train-number',t.number,label);e.signature=signature;this.operations.icons++;
   }
   if(!o.dispatch&&animate&&interpolate.get(identity(t))){e.from=e.marker.getLatLng();e.to=L.latLng(t.lat,t.lon);e.start=performance.now();e.duration=650;}else if(!e.to||!animate){e.to=undefined;this.locate(e,t.lat,t.lon);}
  }
  if(o.pcOverlap){this.pcLabelZoom=zoom;this.pcVisibleLabels=visibleLabels;placeStationLabels(false);}
  for(const s of visibleStations){const key='station:'+s.name;live.add(key);const selected=o.station===s.name,route=!!o.routeStops?.has(s.name),status=dispatcherStatus(s),avatar=s.dispatchers?.[0]?.avatarUrl,p=this.map.latLngToContainerPoint([s.lat,s.lon]);let offset=[0,0];
   if(!o.pcOverlap&&pixels.some(t=>(t.x-p.x)**2+(t.y-p.y)**2<34**2)){let best=Infinity;for(const candidate of [[-32,24],[32,24],[-38,-15],[38,-15],[0,42]]){const score=pixels.reduce((sum,t)=>sum+Math.max(0,36**2-(t.x-p.x-candidate[0])**2-(t.y-p.y-candidate[1])**2),0);if(score<best){best=score;offset=candidate;}if(!score)break;}}
   const pcPosition=stationLabels.get(s),rank=o.pcOverlap?pcStationRank(s.name):0;
   const label=o.pcOverlap?!!pcPosition:(selected||zoom>=11||route)&&reserve(p.x+offset[0],p.y+offset[1]+26,s.name,selected),sig=[selected,route,status,avatar,label,...offset,o.pcOverlap,rank,pcOverview,pcPosition?.join(','),o.markerSize,!!o.train,fresh].join('|'),e=this.upsert(key,s.lat,s.lon,'station-entity',s.name,()=>this.selectStation(s)),r=e.root;
   if(e.signature!==sig){if(!r.querySelector('svg'))r.innerHTML=stationSvg;r.className='map-station-symbol variant-a dispatcher-building '+status+(selected?' selected':'')+(route?' route-stop':'')+(o.train&&!selected&&!route?' is-muted':'')+(!fresh?' data-stale':'');r.dataset.size=o.markerSize??'medium';const scale=o.inlinePeople?stationMarkerScale:selected||route?1:o.markerSize==='small'?.65:o.markerSize==='large'?1:.75;r.style.setProperty('--marker-scale',String(scale));if(o.pcOverlap){r.classList.add('pc-station');r.dataset.major=String(rank>0);r.dataset.overview=String(pcOverview);r.style.setProperty('--station-label-x',((pcPosition?.[0]??0)/scale)+'px');r.style.setProperty('--station-label-y',((pcPosition?.[1]??0)/scale)+'px');}r.title=s.name+' · '+(status==='occupied'?'Výpravna obsazena hráčem':status==='free'?'Výpravna bez hráče':'Obsazení neznámé');r.style.setProperty('--station-dx',offset[0]+'px');r.style.setProperty('--station-dy',offset[1]+'px');r.classList.toggle('station-callout',!!offset[0]||!!offset[1]);r.style.setProperty('--leader-length',Math.hypot(...offset)+'px');r.style.setProperty('--leader-angle',Math.atan2(-offset[1],-offset[0])*180/Math.PI+'deg');if(o.inlinePeople){
    if(status==='occupied'&&!r.querySelector('.marker-person'))r.insertAdjacentHTML('beforeend',personSvg);
    this.avatar(avatar,r,status==='occupied',true);
   }else this.avatar(avatar,r,zoom>=10);this.label(r,'map-station-name',s.name,label);e.signature=sig;this.operations.icons++;}
  }
  for(const [key,e] of this.entries)if(!live.has(key)){e.marker.remove();this.entries.delete(key);this.operations.removed++;}const ids=new Set(trains.map(identity));for(const id of this.positions.keys())if(!ids.has(id))this.positions.delete(id);
  if(animate&&!this.raf&&[...this.entries.values()].some(e=>e.to))this.raf=requestAnimationFrame(this.frame);
 }
 diagnostics(){return {...this.operations,active:this.entries.size};}
 clear(){this.networkSelection.clear();this.groupPopup?.remove();this.clearHighlight();this.groupLinks.clear();this.groupAnchors.clear();this.pcVisibleLabels.clear();this.pcLabelZoom=-1;this.layoutKey='';this.placements.clear();this.nearby.clear();this.stopMotion();if(this.staleTimer)clearTimeout(this.staleTimer);this.staleTimer=null;for(const e of this.entries.values())e.marker.remove();this.entries.clear();this.positions.clear();}
}
