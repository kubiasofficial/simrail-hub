import {expect,it,vi} from 'vitest';
import {DrivingJournal} from '../src/services/DrivingJournal';

it('keeps duty at its original station and records one local summary from saved timestamps',()=>{
 const kv=new Map<string,string>();
 const db={getKv:(key:string)=>kv.get(key)??null,setKv:(key:string,value:string)=>kv.set(key,value)};
 const transport=vi.fn();
 let now=1000;
 const first=new DrivingJournal(db,true,transport,()=>now);
 const katowice={nickname:'Výpravčí QA',server:'cz1',station:'Katowice'};
 const start=first.startDuty(katowice,'katowice').duty;
 now=4400;
 expect(first.startDuty(katowice,'katowice').duty).toEqual(start);
 expect(()=>first.startDuty({...katowice,station:'Zawiercie'},'zawiercie')).toThrow();
 first.dispose();

 const reopened=new DrivingJournal(db,true,transport,()=>now);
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
