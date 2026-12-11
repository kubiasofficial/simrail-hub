import {parseSod} from '../adapters/trainsApi';
import type {TrainRoute} from '../types/route';
import type {TimetablePoint,TrainDetailPayload} from '../types/trains';
import {haversineM} from './geo';
import {findStation,fmtSod,type OnboardModel} from './onboard';
import {locateRouteProgress} from './pcRouteProgress';
import {isPassengerStop} from './passengerStops';

export function cabStop(model:OnboardModel,detail:TrainDetailPayload|null,standing:boolean):TimetablePoint|null {
 const train=detail?.train;
 const points=detail?.timetable?.points;
 if(!points||!train||model.trainNumber!==train.number)return null;
 if(standing){
  const row=model.rows.find(row=>row.standing&&row.passengerStop);
  return row?points.find(p=>p.index===row.index&&isPassengerStop(p))??null:null;
 }
 const index=train.timetableIndex;
 return index===null||!Number.isInteger(index)||index<0||index>=points.length?null:
  points.find(p=>p.index>=index&&isPassengerStop(p))??null;
}

export function cabDistanceToStop(route:TrainRoute|null,detail:TrainDetailPayload|null,stop:TimetablePoint|null,fresh:boolean):number|null {
 const train=detail?.train;
 if(!fresh||!train||!route||!stop||!train.runId||route.runId!==train.runId)return null;
 const station=findStation(stop,detail.stations);
 const mapped=route.stops.find(s=>s.index===stop.index&&s.passengerStop);
 if(!station||!mapped||haversineM(station.lat,station.lon,mapped.lat,mapped.lon)>5)return null;
 const progress=locateRouteProgress(route,train);
 if(!progress)return null;
 let remaining=0;
 let previous=progress.point;
 let previousIndex:number|null=null;
 for(const [index,section] of route.sections.entries()){
  if(index<progress.section)continue;
  if(section.toIndex>stop.index||section.toIndex<=section.fromIndex)return null;
  if(previousIndex!==null&&(previousIndex!==section.fromIndex||!section.coordinates[0]||haversineM(...previous,...section.coordinates[0])>12))return null;
  for(const point of section.coordinates.slice(index===progress.section?progress.vertex:0)){
   remaining+=haversineM(...previous,...point);
   previous=point;
  }
  if(section.toIndex===stop.index)return haversineM(...previous,station.lat,station.lon)<=70?remaining:null;
  previousIndex=section.toIndex;
 }
 return null;
}

export function cabStationConfirmed(model:OnboardModel,detail:TrainDetailPayload|null,stop:TimetablePoint|null):boolean {
 if(model.phase!=='standing'||!stop||!detail?.train||(model.connection!=='live'&&model.connection!=='demo'))return false;
 const station=findStation(stop,detail.stations);
 if(!station)return false;
 const {lat,lon}=detail.train;
 const confirmationRadiusM=60;
 if(haversineM(lat,lon,station.lat,station.lon)<=confirmationRadiusM)return true;
 // CZ1 EIC 1825, 2026-12-07: the platform 4 sign matches IV in the timetable.
 return isPassengerStop(stop)&&stop.name==='Warszawa Centralna'&&stop.pointId==='4700'&&stop.line===2&&
  stop.platform==='IV'&&stop.track==='6'&&haversineM(lat,lon,52.22838974,21.00022125)<=confirmationRadiusM;
}

interface CabDepartureProgress {
 run:string;
 stop:string;
 at:number;
 lat:number;
 lon:number;
 departed:boolean;
}

/** Retain a confirmed PH while the feed still points at it after departure. */
export function cabDepartureProgress(previous:CabDepartureProgress|null,model:OnboardModel,detail:TrainDetailPayload|null,stop:TimetablePoint|null):CabDepartureProgress|null {
 const train=detail?.train;
 if(!detail||!train?.runId||detail.timetable?.runId!==train.runId||!stop)return null;
 const run=JSON.stringify([train.serverCode,train.number,train.runId]);
 const stopKey=JSON.stringify([stop.index,stop.pointId,stop.name]);
 const sameStop=previous?.run===run&&previous.stop===stopKey?previous:null;
 if(model.connection!=='live')return sameStop?.departed?sameStop:null;
 const at=detail.fetchedAt;
 if(!Number.isFinite(at)||sameStop&&at<sameStop.at)return null;
 if(sameStop?.departed)return sameStop;
 if(model.phase==='standing'&&model.rows.some(row=>row.index===stop.index&&row.standing&&row.passengerStop)){
  return {run,stop:stopKey,at,lat:train.lat,lon:train.lon,departed:false};
 }
 if(!sameStop||at-sameStop.at>=15_000)return null;
 const departed=at>sameStop.at&&model.phase==='moving'&&(train.speedKmh??0)>=5&&
  haversineM(sameStop.lat,sameStop.lon,train.lat,train.lon)>=5;
 return {...sameStop,at,departed};
}

export function cabTime(raw:string|null,offset:number|null,kind:'Odhad'|'Potvrzeno podle polohy') {
 const sod=parseSod(raw);
 if(sod===null)return {display:'—',note:'Čas neznámý',dayOffset:0};
 if(offset===null)return {display:fmtSod(sod),note:'Plán',dayOffset:0};
 const time=sod+offset;
 const plan=fmtSod(sod),display=fmtSod(time),dayOffset=Math.floor(time/86400);
 return {display,note:display===plan&&!dayOffset?kind:kind+' · plán '+plan,dayOffset};
}
