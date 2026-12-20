import type {Train,StationCoord,Timetable} from '../types/trains';
import type {RailCoord,TrainRoute} from '../types/route';
import type {TrainTrackingService} from '../services/TrainTrackingService';
import type {TrainRouteService} from '../services/TrainRouteService';
import {bearingDeg} from '../services/geo';
import {canInterpolate,isMapFeedFresh} from '../services/mapPresentation';
import {locateRouteProgress} from '../services/pcRouteProgress';
import {computeOnboard,DelayTracker,findStation,normName} from '../services/onboard';
import {isPassengerStop} from '../services/passengerStops';

export interface MinimapTarget {server:string;number:string;id:string;runId:string|null;driver:string|null}
interface Marker {x:number;y:number;direction?:number}
interface TrafficMarker extends Marker {id:string;number:string;type:Train['type'];nickname:string|null;avatar:string|null}
export interface MinimapFrame {
 expiresAt:number; position:RailCoord; next:string|null;
 stations:(Marker&{id:string;text:string;next:boolean})[]; trains:TrafficMarker[];
 own:Marker; passed:string; ahead:string;
}

const WIDTH=248, HEIGHT=166, METRES_PER_PIXEL=19;
const key=(train:Train)=>JSON.stringify([train.id,train.runId,train.number]);
const stationId=(station:{name:string;lat:number;lon:number})=>JSON.stringify([station.name,station.lat,station.lon]);
const routeBounds=new WeakMap<TrainRoute,number[][]>();
function trafficAvatar(raw:string|null|undefined):string|null {
 if(!raw)return null;
 try{
  const url=new URL(raw);
  if(url.protocol!=='https:'||url.port||url.username||url.password)return null;
  return /^(avatars\.(steamstatic\.com|cloudflare\.steamstatic\.com|akamai\.steamstatic\.com|fastly\.steamstatic\.com)|steamcdn-a\.akamaihd\.net)$/.test(url.hostname)?url.href:null;
 }catch{return null;}
}
function safeHudLabel(value:string|null|undefined,limit:number):string {
 return Array.from((value??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,limit).join('');
}
function sectionBounds(route:TrainRoute){
 const cached=routeBounds.get(route);if(cached)return cached;
 const bounds=route.sections.map(section=>{
  const box=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [lat,lon] of section.coordinates){
   box[0]=Math.min(box[0],lat);box[1]=Math.min(box[1],lon);
   box[2]=Math.max(box[2],lat);box[3]=Math.max(box[3],lon);
  }
  return box;
 });
 routeBounds.set(route,bounds);
 return bounds;
}

export function minimapFrame(own:Train,trains:Train[],stations:StationCoord[],route:TrainRoute|null,
 previous:readonly Train[],at:number,previousAt:number,timetable:Timetable|null=null):MinimapFrame {
 const xScale=111320*Math.cos(own.lat*Math.PI/180)/METRES_PER_PIXEL;
 const yScale=111320/METRES_PER_PIXEL;
 const project=([lat,lon]:RailCoord):Marker=>({x:(lon-own.lon)*xScale+WIDTH/2,y:(own.lat-lat)*yScale+HEIGHT/2});
 const visible=(p:Marker)=>p.x>=5&&p.x<=WIDTH-5&&p.y>=5&&p.y<=HEIGHT-5;
 const old=new Map(previous.map(t=>[key(t),t]));
 const place=(t:Train)=>{
  const marker=project([t.lat,t.lon]),before=old.get(key(t));
  if(before&&canInterpolate(before,t,at-previousAt))marker.direction=bearingDeg(before.lat,before.lon,t.lat,t.lon);
  return marker;
 };
 const geometry=(points:RailCoord[])=>{
  let path='',continuing=false;
  for(let i=1;i<points.length;i++){
   const a=project(points[i-1]),b=project(points[i]);
   if(Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>WIDTH||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>HEIGHT){
    continuing=false;
    continue;
   }
   if(!continuing)path+='M'+a.x.toFixed(1)+' '+a.y.toFixed(1);
   path+='L'+b.x.toFixed(1)+' '+b.y.toFixed(1);
   continuing=true;
  }
  return path;
 };
 let passed='',ahead='';
 const progress=route&&own.runId?locateRouteProgress(route,own):null;
 if(route&&progress){
  const bounds=sectionBounds(route),latMargin=HEIGHT/2/yScale,lonMargin=WIDTH/2/xScale;
  for(const [index,section] of route.sections.entries()){
   const [south,west,north,east]=bounds[index];
   if(north<own.lat-latMargin||south>own.lat+latMargin||east<own.lon-lonMargin||west>own.lon+lonMargin)continue;
   const points=section.coordinates;
   if(index<progress.section)passed+=geometry(points);
   else if(index>progress.section)ahead+=geometry(points);
   else{
    passed+=geometry([...points.slice(0,progress.vertex),progress.point]);
    ahead+=geometry([progress.point,...points.slice(progress.vertex)]);
   }
  }
 }
 const model=timetable?computeOnboard({train:own,timetable,stations,nowSod:null,tracker:new DelayTracker(),connection:'live'}):null;
 const next=model?.next??null;
 const standing=model?.rows.find(row=>row.standing)?.index;
 const nextPoint=next&&timetable?timetable.points.find(point=>point.name===next&&isPassengerStop(point)&&
  (standing!==undefined?point.index>standing:own.timetableIndex!==null&&point.index>=own.timetableIndex)):null;
 const stops=(route?.stops??[]).filter(s=>s.passengerStop||s.hudStation);
 const namedStations=[...stops,...stations.filter(s=>!stops.some(stop=>normName(stop.name)===normName(s.name)
  &&Math.abs(stop.lat-s.lat)<.005&&Math.abs(stop.lon-s.lon)<.009))];
 const mappedNext=nextPoint?(stops.find(stop=>stop.index===nextPoint.index)??findStation(nextPoint,stations)):null;
 const plotted=namedStations.filter(s=>!mappedNext||normName(s.name)!==normName(mappedNext.name)
  ||Math.abs(s.lat-mappedNext.lat)>=.005||Math.abs(s.lon-mappedNext.lon)>=.009).map(s=>({...project([s.lat,s.lon]),id:stationId(s),text:s.name,next:false})).filter(visible);
 if(mappedNext&&next){
  const marker=project([mappedNext.lat,mappedNext.lon]);
  if(visible(marker))plotted.push({...marker,id:stationId(mappedNext),text:next,next:true});
 }
 return {
  expiresAt:at+15000,position:[own.lat,own.lon],own:place(own),next,
  stations:plotted,
  trains:trains.filter(t=>t.serverCode===own.serverCode&&key(t)!==key(own)&&Number.isFinite(t.lat)&&Number.isFinite(t.lon))
    .map(t=>({...place(t),id:key(t),number:safeHudLabel(t.number,14),type:t.type,
      nickname:t.type==='user'?safeHudLabel(t.steamDisplayName,18)||null:null,
      avatar:t.type==='user'?trafficAvatar(t.avatarUrl):null}))
    .filter(visible).sort((a,b)=>Math.hypot(a.x-WIDTH/2,a.y-HEIGHT/2)-Math.hypot(b.x-WIDTH/2,b.y-HEIGHT/2)).slice(0,5),passed,ahead
 };
}

export class MinimapFeed {
 private target:MinimapTarget|null=null;
 private stopPoll:(()=>void)|null=null;

 constructor(private readonly tracking:TrainTrackingService,private readonly routes:TrainRouteService,
  private readonly render:(frame:MinimapFrame|null,message?:string)=>void){}

 start(target?:MinimapTarget){
  this.stop();
  if(target)this.target=target;
  const source=this.target;
  if(!source){
   this.render(null,'Vyber vlak v Palubním PC.');
   return;
  }
  this.render(null,'Čekám na živou polohu…');
  let active=true,timer:ReturnType<typeof setTimeout>|undefined;
  let previous:Train[]=[],previousAt=0,last:Train[]=[],lastAt=0;
  let stations:StationCoord[]=[],route:TrainRoute|null=null,timetable:Timetable|null=null;
  let refreshStations=0,refreshRoute=0,refreshTimetable=0;
  this.stopPoll=()=>{active=false;clearTimeout(timer);};
  const poll=async()=>{
   try{
    const reply=await this.tracking.getTrains(source.server);
    if(!active)return;
    const own=reply.ok&&isMapFeedFresh(reply.data.fetchedAt)?reply.data.trains.find(t=>
     t.id===source.id&&t.number===source.number&&t.runId===source.runId
     &&(!source.driver||t.steamId===source.driver)):undefined;
    if(!reply.ok||!own){
     previous=[];previousAt=0;last=[];lastAt=0;
     this.render(null,reply.ok?'Poloha vlaku není dostupná.':'Čekám na živou polohu…');
     return;
    }
    const {trains,fetchedAt}=reply.data;
    if(fetchedAt!==lastAt){previous=last;previousAt=lastAt;last=trains;lastAt=fetchedAt;}
    this.render(minimapFrame(own,trains,stations,route,previous,fetchedAt,previousAt,timetable));
    if(Date.now()>=refreshStations){
     refreshStations=Date.now()+30000;
     void this.tracking.getStations(source.server).then(value=>{if(active)stations=value;}).catch(()=>undefined);
    }
    if(Date.now()>=refreshTimetable){
     refreshTimetable=Date.now()+60000;
     void this.tracking.getDetail(source.server,source.number).then(detail=>{
      if(active&&detail.ok&&detail.data.train?.id===source.id&&detail.data.train.runId===source.runId)
       timetable=detail.data.timetable;
     }).catch(()=>undefined);
    }
    if(!route&&source.runId&&Date.now()>=refreshRoute){
     refreshRoute=Date.now()+30000;
     void this.routes.get(source.server,source.number).then(value=>{if(active&&value.runId===source.runId)route=value;}).catch(()=>undefined);
    }
   }catch{
    if(active)this.render(null,'Čekám na živou polohu…');
   }finally{
    if(active)timer=setTimeout(()=>void poll(),3500);
   }
  };
  void poll();
 }

 stop(){this.stopPoll?.();this.stopPoll=null;}
}
