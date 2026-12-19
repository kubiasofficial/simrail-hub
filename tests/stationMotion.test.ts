import {describe,expect,it} from 'vitest';
import {observeStation,type StationMotion} from '../src/services/stationMotion.js';
import type {Train} from '../src/types/trains.js';
const station={name:'Minkowice',lat:51,lon:22,prefix:null};
const train=(offset:number,speedKmh:number|null,id='run-a'):Train=>({id,runId:null,serverCode:'cz11',number:'22362',name:null,type:null,startStation:null,endStation:null,lat:51+offset/111200,lon:22,speedKmh,timetableIndex:null,distanceToSignalM:null,inBorderArea:null});
function trace(points:[number,number|null][],kind:'passenger'|'pass'='passenger'){let last:StationMotion|undefined;return points.map(([d,v],i)=>(last=observeStation(last,station,train(d,v),10000+i*5000,kind))?.phase);}
describe('live dispatch station movement',()=>{
 it('confirms approach, stop, departure and exit with successive samples',()=>expect(trace([[550,70],[450,65],[210,35],[35,0],[34,0],[130,24],[290,50],[480,65],[640,70]])).toEqual([null,'approaching','approaching','approaching','atStation','departing','departing','departing','left']));
 it('a passing train never claims a stop',()=>expect(trace([[480,60],[260,45],[100,20],[30,0],[32,0],[200,50],[450,55],[650,60]],'pass')).not.toContain('atStation'));
 it('does not delete a train after a data gap or position jump',()=>{
 const first=observeStation(undefined,station,train(50,0),10000,'passenger');
 expect(observeStation(first,station,train(650,40),40000,'passenger')?.phase).toBeNull();
 expect(observeStation(first,station,train(1300,40),15000,'passenger')?.phase).toBeNull();
 });
 it('never counts the same payload twice or transfers a state to a different run',()=>{
 const first=observeStation(undefined,station,train(30,0),10000,'passenger');
 expect(observeStation(first,station,train(30,0),10000,'passenger')).toBe(first);
 expect(observeStation(first,station,train(30,0,'run-b'),15000,'passenger')?.phase).toBeNull();
 });
});
