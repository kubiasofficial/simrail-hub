import {describe,it,expect} from 'vitest';
import {matchSharedRides,rideCandidates,rideInput,rideTransport,proposalPoint,type RideInput,type RideCandidate} from '../src/services/sharedRidePlanner';
import type {StationCoord,TimetablePoint,Train,TrainDetailPayload} from '../src/types/trains';
import type {SpawnRow} from '../src/services/spawnList';
const now=Date.parse('2026-12-25T10:00:00Z');
const stamp=(minutes:number)=>new Date(now+minutes*60_000).toISOString().slice(0,19).replace('T',' ');
const stations:StationCoord[]=[{name:'Centralna',prefix:'C',lat:52,lon:21,pointId:'C',line:1,dispatchStatus:'free'}];
const point=(index:number,name:string,minute:number,overrides:Partial<TimetablePoint>={}):TimetablePoint=>({index,name,pointId:name==='Centralna'?'C':null,arrival:stamp(minute),departure:stamp(minute),isStop:false,stopType:'NoStopOver',line:1,km:null,maxSpeed:null,platform:null,track:null,...overrides});
function input(number:string,minute:number,reverse=false,extra:Partial<RideInput>={}):RideInput{
 return {number,runId:'run-'+number,source:'ai',entryAt:null,entry:null,liveIndex:0,timetable:{trainNumber:number,runId:'run-'+number,startStation:reverse?'South':'North',endStation:reverse?'North':'South',points:[point(0,reverse?'South':'North',minute-5),point(1,'Centralna',minute),point(2,reverse?'North':'South',minute+5)]},...extra};
}
function live(number:string,type:Train['type'],extra:Partial<Train>={}):Train{
 return {number,id:'id-'+number,runId:'run-'+number,type,serverCode:'CZ1',name:null,startStation:null,endStation:null,lat:50,lon:20,speedKmh:30,timetableIndex:0,signalSpeedKmh:null,distanceToSignalM:null,inBorderArea:null,...extra};
}
const spawn=(number:string):SpawnRow=>({number,runId:'run-'+number,category:'IC',vehicle:'',origin:'North',destination:'South',entry:'Centralna',plannedAt:now+5*60_000,estimated:true});
describe('shared rides',()=>{
 it('finds opposite direction on a shared station and common line, for 2–6 members',()=>{
  const two=matchSharedRides([input('1',5),input('2',7,true)],stations,now,2);
  expect(two[0].relation).toBe('opposite');expect(two[0].gapMinutes).toBe(2);expect(two[0].calls.map(c=>c.number)).toEqual(['1','2']);
  const six=matchSharedRides(Array.from({length:6},(_,i)=>input(String(i),5+i,i===1)),stations,now,6);
  expect(six[0].calls).toHaveLength(6);expect(six[0].relation).toBe('opposite');
 });
 it('does not chain a group beyond the whole time window',()=>{
  expect(matchSharedRides([input('1',5),input('2',13),input('3',21)],stations,now,3)).toEqual([]);
 });
 it('can overlap a planned dwell with a second train',()=>{
  const a=input('1',1);a.timetable.points[1].departure=stamp(15);a.timetable.points[1].isStop=true;
  const r=matchSharedRides([a,input('2',13,true)],stations,now,2);
  expect(r[0].gapMinutes).toBe(0);
 });
 it('requires all distinct trains and run IDs',()=>{
  expect(matchSharedRides([input('1',5),input('1',7,true)],stations,now,2)).toEqual([]);
  expect(matchSharedRides([input('1',5),input('2',7,true,{runId:'run-1'})],stations,now,2)).toEqual([]);
 });
 it('does not extrapolate unavailable or already-passed events',()=>{
  expect(matchSharedRides([input('1',5,false,{liveIndex:2}),input('2',7)],stations,now,2)).toEqual([]);
  const a=input('1',5);a.timetable.points[1].arrival='12:05';a.timetable.points[1].departure=null;
  expect(matchSharedRides([a,input('2',7)],stations,now,2)).toEqual([]);
  expect(matchSharedRides([input('1',95),input('2',97)],stations,now,2)).toEqual([]);
 });
 it('never promotes an ambiguous or fallback station into a match',()=>{
  expect(matchSharedRides([input('1',5),input('2',7)],[],now,2)).toEqual([]);
  const fallback:StationCoord={name:'Centralna',lat:52,lon:21,prefix:null,dispatchStatus:'unknown'};
  expect(matchSharedRides([input('1',5),input('2',7)],[fallback],now,2)).toEqual([]);
  const a=input('1',5),b=input('2',7,true);b.timetable.points[1].pointId='different';
  expect(matchSharedRides([a,b],stations,now,2)).toEqual([]);
 });
 it('labels common station without proven direction cautiously',()=>{
  const a=input('1',5),b=input('2',7,true);b.timetable.points[1].line=2;
  expect(matchSharedRides([a,b],stations,now,2)[0].relation).toBe('meeting');
 });
 it('handles midnight without inventing an additional day',()=>{
  const later=Date.parse('2026-12-25T23:59:00Z');
  const a=input('1',0),b=input('2',0,true);
  a.timetable.points[1].arrival=a.timetable.points[1].departure='2026-12-26 00:01:00';
  b.timetable.points[1].arrival=b.timetable.points[1].departure='2026-12-26 00:10:00';
  expect(matchSharedRides([a,b],stations,later,2)[0].gapMinutes).toBe(9);
 });
 it('takes planned and AI candidates only from the same server and rejects user/unknown trains',()=>{
  const rows=rideCandidates('CZ1',[spawn('1'),spawn('2'),spawn('3'),spawn('5')],[live('1','user'),live('2',null),live('3','bot'),live('4','bot',{serverCode:'PL1'})]);
  expect(rows.map(r=>[r.number,r.source])).toEqual([['5','planned'],['3','ai']]);
 });
 it('checks run identity, entry time, live type and data age before using a candidate',()=>{
  const c:RideCandidate={number:'1',runId:'run-1',source:'planned',entryAt:now+5*60_000,entry:'Centralna'};
  const detail:TrainDetailPayload={train:null,timetable:input('1',5).timetable,stations,serverSod:null,fetchedAt:now,notes:[]};
  expect(rideInput('CZ1',c,detail,now)?.source).toBe('planned');
  expect(rideInput('CZ1',{...c,runId:'other'},detail,now)).toBeNull();
  expect(rideInput('CZ1',{...c,entryAt:now+10*60_000},detail,now)).toBeNull();
  expect(rideInput('CZ1',c,detail,now+180_000)).toBeNull();
  expect(rideInput('CZ1',c,{...detail,train:live('1','user')},now)).toBeNull();
  expect(rideInput('CZ1',c,{...detail,train:live('1','bot')},now)?.source).toBe('ai');
 });
});

describe('transport choices',()=>{
 const train=(number:string,category:string,minute=5,reverse=false)=>{const a=input(number,minute,reverse);a.timetable.category=category;return a;};
 it('strictly separates passenger, freight and service types, excluding unknowns from pure groups',()=>{
  const a=[train('1','EIJ'),train('2','ROJ',7,true),train('3','TME'),train('4','TKE',6,true),train('5','PWE'),train('6','LTE'),train('7','ZUE'),train('8','')];
  expect(matchSharedRides(a,stations,now,2,6,'passenger').every(m=>m.calls.every(c=>rideTransport(c.category)==='passenger'))).toBe(true);
  expect(matchSharedRides(a,stations,now,2,6,'passenger')[0].calls.map(c=>c.number)).toEqual(['1','2']);
  expect(matchSharedRides(a,stations,now,2,6,'freight')[0].calls.map(c=>c.number)).toEqual(['3','4']);
  expect(matchSharedRides(a,stations,now,3,6,'freight')).toEqual([]);
  expect(matchSharedRides(a,stations,now,3,6,'passenger')).toEqual([]);
  expect(rideTransport('IC')).toBe('passenger');expect(rideTransport('PWE')).toBe('service');expect(rideTransport('LTE')).toBe('service');expect(rideTransport('999999')).toBe('unknown');
 });
 it('preselects matching or unknown sources before fetching timetables, not service trains',()=>{
  const rows=[{...spawn('1'),category:'TME'},{...spawn('2'),category:'ROJ'},{...spawn('3'),category:'PWE'},{...spawn('4'),category:''}];
  const bots=[live('5','bot',{name:'TME 555123'}),live('6','bot',{name:'ROJ 12345'}),live('7','bot',{name:'LTE 123456'}),live('8','bot')];
  expect(rideCandidates('CZ1',rows,bots,3,'freight').map(c=>c.number)).toEqual(['1','5','4']);
  expect(rideCandidates('CZ1',rows,bots,3,'passenger').map(c=>c.number)).toEqual(['2','6','4']);
 });
 it('uses the exact planned station occurrence of shared proposals, not a different time or train',()=>{
  const a=train('1','EIJ',5);expect(proposalPoint(a.timetable,'1','Centralna',now)?.name).toBe('Centralna');expect(proposalPoint(a.timetable,'2','Centralna',now)).toBeNull();expect(proposalPoint(a.timetable,'1','Centralna',now+20*60_000)).toBeNull();
  a.timetable.points.push(point(3,'Centralna',6));expect(proposalPoint(a.timetable,'1','Centralna',now)).toBeNull();
 });
});
