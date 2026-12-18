import type {Train,StationCoord} from '../types/trains';
import type {RailCoord,TrainRoute} from '../types/route';
import type {TrainTrackingService} from '../services/TrainTrackingService';
import type {TrainRouteService} from '../services/TrainRouteService';
import {bearingDeg} from '../services/geo';
import {canInterpolate,isMapFeedFresh} from '../services/mapPresentation';
import {locateRouteProgress} from '../services/pcRouteProgress';

export interface MinimapTarget {server:string;number:string;id:string;runId:string|null;driver:string|null}
interface Marker {x:number;y:number;direction?:number}
export interface MinimapFrame {
 label:string; expiresAt:number; position:RailCoord; stations:Marker[]; trains:Marker[];
 own:Marker; passed:string; ahead:string;
}

const WIDTH=248, HEIGHT=130, METRES_PER_PIXEL=19;
const key=(train:Train)=>JSON.stringify([train.id,train.runId,train.number]);
const label=(t:Train)=>t.number+' · '+t.serverCode.toUpperCase()+(t.speedKmh===null?'':' · '+Math.round(t.speedKmh)+' km/h');

export function minimapFrame(own:Train,trains:Train[],stations:StationCoord[],route:TrainRoute|null,
 previous:readonly Train[],at:number,previousAt:number):MinimapFrame {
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
 if(route&&progress)for(const [index,section] of route.sections.entries()){
  const points=section.coordinates;
  if(index<progress.section)passed+=geometry(points);
  else if(index>progress.section)ahead+=geometry(points);
  else{
   passed+=geometry([...points.slice(0,progress.vertex),progress.point]);
   ahead+=geometry([progress.point,...points.slice(progress.vertex)]);
  }
 }
 return {
  label:label(own),expiresAt:at+15000,position:[own.lat,own.lon],own:place(own),
  stations:stations.map(s=>project([s.lat,s.lon])).filter(visible),
  trains:trains.filter(t=>key(t)!==key(own)).map(place).filter(visible),passed,ahead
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
  let stations:StationCoord[]=[],route:TrainRoute|null=null;
  let refreshStations=0,refreshRoute=0;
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
    this.render(minimapFrame(own,trains,stations,route,previous,fetchedAt,previousAt));
    if(Date.now()>=refreshStations){
     refreshStations=Date.now()+30000;
     void this.tracking.getStations(source.server).then(value=>{if(active)stations=value;}).catch(()=>undefined);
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
