import {expect,it,vi} from 'vitest';
import {DrivingJournal} from '../src/services/DrivingJournal';

it('keeps duty at its original station and records one local summary from saved timestamps',()=>{
 const kv=new Map<string,string>();
 const db={getKv:(key:string)=>kv.get(key)??null,setKv:(key:string,value:string)=>kv.set(key,value)};
 const transport=vi.fn();
 let now=1000;
 const first=new DrivingJournal(db,false,transport,()=>now);
 const katowice={nickname:'Výpravčí QA',server:'cz1',station:'Katowice'};
 const start=first.startDuty(katowice,'katowice').duty;
 now=4400;
 expect(first.startDuty(katowice,'katowice').duty).toEqual(start);
 expect(()=>first.startDuty({...katowice,station:'Zawiercie'},'zawiercie')).toThrow();
 first.dispose();

 const reopened=new DrivingJournal(db,false,transport,()=>now);
 try{
  expect(reopened.status().duty).toEqual(start);
  const ended=reopened.endDuty('katowice');
  expect(ended.duty).toBeNull();
  expect(ended.lastDuty).toEqual({...start,endedAt:4400,durationSeconds:3});
  expect(reopened.endDuty('katowice')).toEqual(ended);
  expect(JSON.parse(kv.get('driving.journal.v1')!).duties).toHaveLength(1);
  expect(ended.deliveries).toEqual([]);
  expect(transport).not.toHaveBeenCalled();
 }finally{reopened.dispose();}
});

it('saves duty before delivery and retains its summary after an uncertain result',async()=>{
 vi.useFakeTimers();
 const kv=new Map<string,string>();
 let rejectSave=false;
 const db={getKv:(key:string)=>kv.get(key)??null,setKv:(key:string,value:string)=>{
  if(rejectSave)throw Error('Disk unavailable');
  kv.set(key,value);
 }};
 const transport=vi.fn<ConstructorParameters<typeof DrivingJournal>[2]>(async(_payload,event)=>{
  const saved=JSON.parse(kv.get('driving.journal.v1')!);
  if(event.kind==='duty-start')expect(saved.duty.station).toBe('Katowice');
  else expect(saved.duties).toHaveLength(1);
  return {kind:'unknown',error:'No receipt'};
 });
 const journal=new DrivingJournal(db,true,transport);
 const duty={nickname:'QA',server:'cz1',station:'Katowice'};
 try{
  rejectSave=true;
  expect(()=>journal.startDuty(duty,'duty-id')).toThrow('Disk unavailable');
  expect(journal.status().duty).toBeNull();
  expect(transport).not.toHaveBeenCalled();
  rejectSave=false;
  journal.startDuty(duty,'duty-id');
  await vi.advanceTimersByTimeAsync(1600);
  journal.endDuty('duty-id');
  await vi.advanceTimersByTimeAsync(1600);
  const status=journal.status();
  expect(status.lastDuty?.station).toBe('Katowice');
  expect(status.deliveries.map(e=>e.state)).toEqual(['unknown','unknown']);
  for(const event of status.deliveries)journal.retry(event.id,true);
  await vi.advanceTimersByTimeAsync(1600);
  expect(transport).toHaveBeenCalledTimes(2);
 }finally{journal.dispose();vi.useRealTimers();}
});
