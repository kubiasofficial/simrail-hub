import {readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import lublinPoints from '../data/lublin-route-points.json';
import type {TimetablePoint} from '../types/trains';
import {RailGraph} from './RailGraph';
import {findStation} from './onboard';
import {isPassengerStop} from './passengerStops';
import type {RailNetwork,TrainRoute} from '../types/route';
import type {TrainTrackingService} from './TrainTrackingService';
const pointKey = (point: TimetablePoint) => JSON.stringify([point.pointId, point.line, point.name]);
const lublinAnchors = new Map(lublinPoints.map(point => [JSON.stringify([point.id, point.line, point.name]), point]));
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
 get(code:string,number:string):Promise<TrainRoute>{
  const key=code+':'+number,waiting=this.pending.get(key);if(waiting)return waiting;
  if(this.pending.size>=8)return Promise.reject(Error('Počkej na dokončení načítané trasy.'));
  const task=this.load(code,number).finally(()=>this.pending.delete(key));this.pending.set(key,task);return task;
 }
 private async load(code:string,number:string):Promise<TrainRoute>{
  const detail=await this.tracking.getDetail(code,number);
  if(!detail.ok)throw Error(detail.error);
  const {train,timetable,stations,notes}=detail.data;
  if(!train||!timetable)throw Error('Pro vybraný vlak chybí jízdní řád.');
  if(notes.some(n=>n.startsWith('Jízdní řády nejsou dostupné')||n.startsWith('Souřadnice stanic nejsou dostupné')))throw Error('Traťová data vyžadují aktuální jízdní řád a stanice.');
  const key=code+':'+(train.runId??number);const cached=this.cache.get(key);if(cached)return cached;
  const lublin=usesLublinNetwork(timetable.points);
  const {graph,sourceDate}=await this.graph(lublin);
  const stops:TrainRoute['stops']=[];
  const unlocatedStops=new Set<number>();
  timetable.points.forEach((point,index)=>{
   const passengerStop=isPassengerStop(point);
   const endpoint=index===0||index===timetable.points.length-1;
   const station=lublin
    ? verifiedLublinPoint(point)??findStation(point,stations)
    : findStation(point.name,stations);
   if(station)stops.push({name:point.name,index,lat:station.lat,lon:station.lon,passengerStop});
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
