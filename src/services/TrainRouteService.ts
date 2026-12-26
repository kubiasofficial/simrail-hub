import {readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import lublinPoints from '../data/lublin-route-points.json';
import type {TimetablePoint} from '../types/trains';
import {RailGraph} from './RailGraph';
import {findStation} from './onboard';
import {verifiedGamePassengerPosition} from './passengerPositionCatalog';
import {isPassengerStop} from './passengerStops';
import type {RailNetwork,TrainRoute} from '../types/route';
import type {TrainTrackingService} from './TrainTrackingService';
const pointKey = (point: TimetablePoint) => JSON.stringify([point.pointId, point.line, point.name]);
const lublinAnchors = new Map(lublinPoints.map(point => [JSON.stringify([point.id, point.line, point.name]), point]));
// The live station feed lists dispatch posts, not all timetable points. Fallbacks
// here anchor the route only; do not make them station-board or announcement positions.
const baseAnchors = [
 {id:'3617',line:1,name:'Rozprza',km:156.555,lat:51.3015361,lon:19.6601825},
 {id:'3223',line:1,name:'Piotrków Trybunalski',km:144.242,lat:51.4105617,lon:19.6848344},
] as const; // Coordinates: PKP PLK Portal Pasażera station catalog.
const baseAnchorByPoint = new Map(baseAnchors.map(point => [JSON.stringify([point.id, point.line, point.name]),point]));
const verifiedBasePoint = (point:TimetablePoint) => {
 const anchor=baseAnchorByPoint.get(pointKey(point));
 return anchor&&point.km===anchor.km?anchor:null;
};

const verifiedLublinPoint = (point: TimetablePoint) => {
 const anchor=lublinAnchors.get(pointKey(point));
 return anchor&&(anchor.km===undefined||point.km===anchor.km)?anchor:null;
};
const usesLublinNetwork = (points: TimetablePoint[]) => points.some(point =>
 (point.line === 7 || point.line === 68) && verifiedLublinPoint(point)
);

export class TrainRouteService {
 private pending=new Map<string,Promise<TrainRoute>>();
 private networks=new Map<string,Promise<{graph:RailGraph;sourceDate:string}>>();private cache=new Map<string,TrainRoute>();
 constructor(private tracking:TrainTrackingService,private networkFile:string){}
 private graph(lublin:boolean){
  const file=lublin?join(dirname(this.networkFile),'rail-network-lublin.json'):this.networkFile;
  const existing=this.networks.get(file);if(existing)return existing;
  const loading=readFile(file,'utf8').then(raw=>{
   const data=JSON.parse(raw) as RailNetwork;
   return {graph:new RailGraph(data),sourceDate:data.source.osmTimestamp};
  }).catch(error=>{this.networks.delete(file);throw error;});
  this.networks.set(file,loading);
  return loading;
 }
 get(code:string,number:string,mapAnchor?:(point:TimetablePoint)=>{lat:number;lon:number}|null):Promise<TrainRoute>{
  const key=code+':'+number+(mapAnchor?':hud':''),waiting=this.pending.get(key);if(waiting)return waiting;
  if(this.pending.size>=8)return Promise.reject(Error('Počkej na dokončení načítané trasy.'));
  const task=this.load(code,number,mapAnchor).finally(()=>this.pending.delete(key));this.pending.set(key,task);return task;
 }
 private async load(code:string,number:string,mapAnchor?:(point:TimetablePoint)=>{lat:number;lon:number}|null):Promise<TrainRoute>{
  const detail=await this.tracking.getDetail(code,number);
  if(!detail.ok)throw Error(detail.error);
  const {train,timetable,stations,notes}=detail.data;
  if(!train||!timetable)throw Error('Pro vybraný vlak chybí jízdní řád.');
  if(notes.some(n=>n.startsWith('Jízdní řády nejsou dostupné')||n.startsWith('Souřadnice stanic nejsou dostupné')))throw Error('Traťová data vyžadují aktuální jízdní řád a stanice.');
  const key=code+':'+(train.runId??number)+(mapAnchor?':hud':'');const cached=this.cache.get(key);if(cached)return cached;
  const lublin=usesLublinNetwork(timetable.points);
  const {graph,sourceDate}=await this.graph(lublin);
  const stops:TrainRoute['stops']=[];
  const unlocatedStops=new Set<number>();
  timetable.points.forEach((point,index)=>{
   const passengerStop=isPassengerStop(point);
   const endpoint=index===0||index===timetable.points.length-1;
   const baseAnchor=lublin?null:verifiedBasePoint(point);
   const gameAnchor=verifiedGamePassengerPosition(point)?findStation(point,stations):null;
   const station=gameAnchor??(lublin
    ? verifiedLublinPoint(point)??findStation(point,stations)
    : findStation(point.name,stations)??baseAnchor)??(point.line!=null&&point.line>0?mapAnchor?.(point):null);
   if(station)stops.push({name:point.name,index,lat:station.lat,lon:station.lon,passengerStop,
    ...(baseAnchor?{hudStation:true as const}:{})});
   else if(lublin&&(passengerStop||endpoint))unlocatedStops.add(index);
  });
  const sections:TrainRoute['sections']=[];
  let missingSections=unlocatedStops.size;
  for(let i=1;i<stops.length;i++){
   const a=stops[i-1],b=stops[i];
   if(timetable.points.slice(a.index+1,b.index).some((_,offset)=>unlocatedStops.has(a.index+1+offset)))continue;
   const coordinates=graph.path([a.lat,a.lon],[b.lat,b.lon]);
   if(coordinates?.length)sections.push({fromIndex:a.index,toIndex:b.index,coordinates});else missingSections++;
   // Give polling and audio callbacks time between graph searches.
   await new Promise<void>(resolve=>setImmediate(resolve));
  }
  const result:TrainRoute={trainNumber:number,runId:train.runId,sections,stops,totalPoints:timetable.points.length,matchedPoints:stops.length,missingSections,sourceDate,first:stops[0]?.name??null,last:stops.at(-1)?.name??null};
  if(this.cache.size>=24)this.cache.delete(this.cache.keys().next().value!);this.cache.set(key,result);return result;
 }
}
