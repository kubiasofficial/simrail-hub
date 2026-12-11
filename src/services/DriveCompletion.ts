import type {DriveSession} from '../types/driving';
import type {TrainDetailPayload} from '../types/trains';
import {haversineM} from './geo';
import {findStation,normName} from './onboard';

// Only the explicit end of the matched timetable may be used. A truncated
// playable segment, an announcement stop or an unknown endpoint stays manual.
export function driveEndpoint(detail:TrainDetailPayload):DriveSession['endpoint'] {
 const {train,timetable}=detail;
 const point=timetable?.points.at(-1),end=timetable?.endStation;
 if(!point||!end||!train?.runId||timetable?.runId!==train.runId||
    normName(point.name)!==normName(end)||!point.pointId||!train.endStation||normName(train.endStation)!==normName(end))return undefined;
 const station=findStation(point,detail.stations);
 return station?{index:point.index,pointId:point.pointId,name:point.name,lat:station.lat,lon:station.lon}:undefined;
}

export class DriveCompletion {
 private reached:{id:string;first:number;last:number;confirmed:boolean}|null=null;
 reset(){this.reached=null;}
 observe(drive:DriveSession,detail:TrainDetailPayload|null,now:number) {
  const end=drive.endpoint,train=detail?.train;
  if(!end||!drive.runId||!drive.driverSteamId||!detail||!train||train.runId!==drive.runId||
     train.number!==drive.number||train.serverCode!==drive.server||now-detail.fetchedAt<0||now-detail.fetchedAt>=15000||
     detail.timetable?.runId!==drive.runId||!detail.timetable.points.some(p=>p.index===end.index&&p.pointId===end.pointId)||
     train.timetableIndex!==end.index||haversineM(train.lat,train.lon,end.lat,end.lon)>65){this.reset();return null;}
  const stored=this.reached,at=detail.fetchedAt;
  const prior=stored?.id===drive.id&&at>=stored.last&&at-stored.last<15000?stored:null;
  if(train.type==='user'&&train.steamId===drive.driverSteamId&&train.speedKmh!==null&&train.speedKmh>=0&&train.speedKmh<=1){
   this.reached=prior?{...prior,last:at,confirmed:prior.confirmed||at>prior.first}:{id:drive.id,first:at,last:at,confirmed:false};
   return null;
  }
  this.reset();
  return prior?.confirmed&&at>prior.last&&train.type==='bot'&&!train.steamId?{location:end.name,endedAt:prior.first}:null;
 }
}
