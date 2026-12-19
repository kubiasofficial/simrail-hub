import {it,expect} from 'vitest';
import {recordingNames} from '../src/services/localAudio';
import {findStation,computeOnboard,DelayTracker} from '../src/services/onboard';
import {AnnouncementTrigger} from '../src/services/announcements';
import type {Train,TimetablePoint,Timetable} from '../src/types/trains';

const points=['Gołąb','Klementowice','Sadurki'].map((name,index)=>({
 name,index,line:7,pointId:['1137','1734','3770'][index],arrival:'12:00',departure:'12:02',stopType:'PH',isStop:true
} as TimetablePoint));
function sample(fetchedAt:number,index=0,speed=0,offset=0){
 const {lat,lon}=findStation(points[index],[])!;
 const train={serverCode:'CZ11',number:'123',type:'user',steamId:'owner',runId:'test',lat:lat+offset,lon,speedKmh:speed,timetableIndex:index} as Train;
 const model=computeOnboard({train,timetable:{points,endStation:'Sadurki'} as Timetable,stations:[],connection:'live',nowSod:null,tracker:new DelayTracker()});
 return {train,model,points,fetchedAt,destination:'Sadurki'};
}
it('matches only ID-specific aliases',()=>{
 for(const [station,pointId,file] of [['Lublin','2310','lublin_glowny'],['Grudze','1263','stare_grudze']]){
  const req={kind:'arrived' as const,station,isFreight:false,trainNumber:'123'};
  expect(recordingNames({...req,pointId})).toEqual(['stanice.wav',file+'.wav']);
  expect(recordingNames({...req,pointId:'0'})).toBeNull();
 }
});
it('uses each exact stop position for approach and arrival, rejects missing positions',()=>{
 for(const p of points){
  expect(findStation({...p,pointId:'bad'},[])).toBeNull();
  const trigger=new AnnouncementTrigger(),list=[{...points[0],index:0,stopType:'PT'},{...p,index:1},{...points[1],index:2}];
  function step(speedKmh:number,distToNextStopM:number|null){
   return trigger.update({runKey:p.name,index:1,points:list,destination:'Elsewhere',speedKmh,distToNextStopM,delayMin:null}).events.map(e=>e.kind);
  }
  expect(step(0,null)).toEqual([]);
  expect(step(40,sample(1,p.index,40,.009).model.distanceToNextStopM)).toEqual(['approaching']);
  expect(step(0,sample(2,p.index).model.distanceToCurrentStopM!)).toEqual(['arrived']);
  expect(step(0,0)).toEqual([]);
 }
});
