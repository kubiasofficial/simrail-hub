import {afterEach,expect,it,vi} from 'vitest';
import type {DriveSession} from '../src/types/driving';
import type {Timetable,TimetablePoint,Train,TrainDetailPayload} from '../src/types/trains';
import {DriveCompletion,driveEndpoint} from '../src/services/DriveCompletion';
import {DrivingJournal} from '../src/services/DrivingJournal';

const endpoint={name:'Station B',pointId:'b',index:2,lat:50,lon:19};
const drive={id:'drive',nickname:'Tester',server:'cz1',number:'1234',runId:'assigned-run',from:'Station A',to:'Station B',origin:'A',originVerified:true,startedAt:1000,shiftId:null,endpoint,driverSteamId:'76561198000000000'} satisfies DriveSession;
const stop:TimetablePoint={...endpoint,line:1,arrival:'12:00',departure:null,isStop:true,stopType:'PH',maxSpeed:null,km:null,platform:'I',track:'1'};
const timetable:Timetable={trainNumber:drive.number,runId:drive.runId,startStation:drive.from,endStation:drive.to,points:[stop]};
function sample(at:number,patch:Partial<Train>={}):TrainDetailPayload{
 return {fetchedAt:at,train:{serverCode:drive.server,runId:drive.runId,number:drive.number,id:'id',
  timetableIndex:2,lat:endpoint.lat,lon:endpoint.lon,steamId:drive.driverSteamId,type:'user',speedKmh:0,
  endStation:endpoint.name,name:null,startStation:drive.from,signalSpeedKmh:null,distanceToSignalM:null,inBorderArea:null,...patch},
  timetable,stations:[{...endpoint,line:1,prefix:null}],serverSod:null,notes:[]};
}
const ai:Partial<Train>={type:'bot',steamId:null};

afterEach(()=>vi.useRealTimers());

it('requires distinct fresh endpoint samples under the original driver before the same run becomes AI',()=>{
 const detector=new DriveCompletion();
 expect(driveEndpoint(sample(5000))).toEqual(endpoint);
 expect(detector.observe(drive,sample(5000),5001)).toBeNull();
 expect(detector.observe(drive,sample(5000),5002)).toBeNull();
 expect(detector.observe(drive,sample(10000),10001)).toBeNull();
 expect(detector.observe(drive,sample(15000,ai),15001)).toEqual({location:endpoint.name,endedAt:5000});
 expect(detector.observe(drive,sample(15000,ai),15002)).toBeNull();
});

it('does not complete on early AI, player disconnect, stale data or a different run',()=>{
 const detector=new DriveCompletion();
 const reached=()=>{detector.observe(drive,sample(5000),5001);detector.observe(drive,sample(10000),10001);};
 expect(detector.observe(drive,sample(5000,{timetableIndex:1}),5001)).toBeNull();
 expect(detector.observe(drive,sample(10000,{...ai,timetableIndex:1}),10001)).toBeNull();
 expect(detector.observe(drive,sample(15000,ai),15001)).toBeNull();
 reached();
 expect(detector.observe(drive,{...sample(15000),train:null},15001)).toBeNull();
 expect(detector.observe(drive,sample(15000,ai),15002)).toBeNull();
 reached();
 expect(detector.observe(drive,null,15000)).toBeNull();
 expect(detector.observe(drive,sample(15000,ai),15001)).toBeNull();
 reached();
 expect(detector.observe(drive,sample(15000,{...ai,runId:'different-run'}),15001)).toBeNull();
 reached();
 expect(detector.observe(drive,sample(15000,ai),35000)).toBeNull();
});

it('persists exactly one automatic summary and preserves manual ending with a local-only sender',async()=>{
 vi.useFakeTimers();
 let now=1000;
 const kv=new Map<string,string>();
 const db={getKv:(key:string)=>kv.get(key)??null,setKv:(key:string,value:string)=>kv.set(key,value)};
 const local=vi.fn(async()=>({kind:'sent' as const,messageId:'dry'}));
 const journal=new DrivingJournal(db,true,local,()=>now,'dry');
 try{
  const {id}=journal.startDrive(drive).drive!;
  now=15000;
  journal.endDrive(id,'Station B',true,'',null,5000);
  journal.endDrive(id,'Station B',true,'',null,5000);
  await vi.advanceTimersByTimeAsync(3500);
  expect(local).toHaveBeenCalledTimes(2);
  expect(journal.status().drive).toBeNull();
  expect(journal.status().lastDrive).toMatchObject({id,startedAt:1000,endedAt:5000,automatic:true,location:'Station B'});
  expect(JSON.parse(kv.get('dry')!).summaries).toHaveLength(1);
  const reopened=new DrivingJournal(db,true,local,()=>now,'dry');
  try{
   expect(reopened.status().lastDrive?.id).toBe(id);
   const manual=reopened.startDrive(drive).drive!;
   now=22000;
   reopened.endDrive(manual.id,'Station A',false,'test',null);
   expect(reopened.status().lastDrive).toMatchObject({id:manual.id,endedAt:22000,automatic:false,location:'Station A'});
   expect(JSON.parse(kv.get('dry')!).summaries).toHaveLength(2);
  }finally{reopened.dispose();}
 }finally{journal.dispose();}
});
