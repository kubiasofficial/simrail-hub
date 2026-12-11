import {expect,it} from 'vitest';
import {cabDepartureProgress,cabStationConfirmed} from '../src/services/cabMeasurements';
import {computeOnboard,DelayTracker} from '../src/services/onboard';
import type {Timetable,TimetablePoint,Train,TrainDetailPayload} from '../src/types/trains';

const centralna:TimetablePoint={
 index:0,name:'Warszawa Centralna',pointId:'4700',line:2,stopType:'CommercialStop',isStop:true,
 arrival:'16:57',departure:'17:02',platform:'IV',track:'6',maxSpeed:null,km:null
};
const zachodnia={...centralna,index:1,name:'Warszawa Zachodnia',pointId:'4838'};
const timetable:Timetable={trainNumber:'1825',runId:'run',startStation:'Warszawa Centralna',endStation:'Warszawa Zachodnia',points:[centralna,zachodnia]};
const train:Train={
 id:'1825',runId:'run',number:'1825',serverCode:'cz1',name:null,type:'user',
 startStation:null,endStation:null,lat:52.22838974,lon:21.00022125,speedKmh:0,
 timetableIndex:0,signalSpeedKmh:null,distanceToSignalM:null,inBorderArea:null
};
function sample(patch:Partial<Train>={},fetchedAt=1000,connection:'live'|'stale'='live'){
 const detail:TrainDetailPayload={train:{...train,...patch},timetable,stations:[
  {name:centralna.name,pointId:centralna.pointId,line:2,lat:52.2288207,lon:21.00316,prefix:null}
 ],fetchedAt,serverSod:null,notes:[]};
 const model=computeOnboard({train:detail.train!,timetable,stations:detail.stations,tracker:new DelayTracker(),nowSod:null,connection});
 return {model,detail};
}

it('confirms the recorded platform only on fresh data and matching timetable platform and track',()=>{
 const {model,detail}=sample();
 expect(cabStationConfirmed(model,detail,centralna)).toBe(true);
 expect(cabStationConfirmed(model,detail,{...centralna,platform:'III'})).toBe(false);
 expect(cabStationConfirmed(model,detail,{...centralna,track:null})).toBe(false);
 const stale=sample({},1000,'stale');
 expect(cabStationConfirmed(stale.model,stale.detail,centralna)).toBe(false);
});

it('holds the departed stop until a new timetable index and ignores departure without a confirmed stop',()=>{
 const stop=sample(),moving=sample({speedKmh:18,lon:train.lon-.00028},6000);
 const standing=cabDepartureProgress(null,stop.model,stop.detail,centralna);
 expect(standing?.departed).toBe(false);
 const departed=cabDepartureProgress(standing,moving.model,moving.detail,centralna);
 expect(departed?.departed).toBe(true);
 expect(cabDepartureProgress(null,moving.model,moving.detail,centralna)).toBeNull();
 const next=sample({speedKmh:42,timetableIndex:1},11000);
 expect(cabDepartureProgress(departed,next.model,next.detail,zachodnia)).toBeNull();
});
