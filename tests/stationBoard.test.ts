import {it,expect,describe} from 'vitest';
import {stationBoardRows,stationCalls,boardOffset} from '../src/services/stationBoard';
import {parseTimetables} from '../src/adapters/trainsApi';
import {TrainTrackingService} from '../src/services/TrainTrackingService';
import type {Timetable,TimetablePoint} from '../src/types/trains';
const point=(index:number,name:string,arrival:string|null,departure:string|null):TimetablePoint=>({index,name,arrival,departure,stopType:'PH',isStop:true,pointId:null,platform:'II',track:'6',km:null,maxSpeed:null});
const train=(number:string,arrival:string|null,departure:string|null):Timetable=>({trainNumber:number,runId:'run'+number,startStation:'Warszawa Centralna',endStation:'Łódź Fabryczna',category:'IC',points:[point(0,'Skierniewice',arrival,departure)]});
describe('passenger station board',()=>{
 it('orders each direction by its own planned time',()=>{const b=stationBoardRows([train('1','12:40','12:55'),train('2','12:42','12:45')],'Skierniewice',12*3600+30*60);expect(b.arrivals.map(r=>r.number)).toEqual(['1','2']);expect(b.departures.map(r=>r.number)).toEqual(['2','1']);expect(b.arrivals[0]).toMatchObject({origin:'Warszawa Centralna',destination:'Łódź Fabryczna',time:'12:40',platform:'II',track:'6',delaySeconds:null});});
 it('does not list an arrival from its own origin or a departure to its own terminus',()=>{const a=train('1','12:00','12:01');a.startStation='Skierniewice';const b=train('2','12:02','12:03');b.endStation='Skierniewice';const board=stationBoardRows([a,b],'Skierniewice',null);expect(board.arrivals.map(r=>r.number)).toEqual(['2']);expect(board.departures.map(r=>r.number)).toEqual(['1']);});
 it('does not create an arrival or departure by borrowing the other time',()=>{const b=stationBoardRows([train('1',null,'12:55'),train('2','12:42',null)],'Skierniewice',null);expect(b.arrivals.map(r=>r.number)).toEqual(['2']);expect(b.departures.map(r=>r.number)).toEqual(['1']);});
 it('excludes technical passages, invalid times and unrelated stations',()=>{const t=train('1','12:40','12:45');t.points.push({...point(1,'Skierniewice','12:41','12:43'),stopType:'NoStopOver'});t.points.push(point(2,'Other','12:39','12:40'));t.points.push(point(3,'Skierniewice','bad','25:00'));expect(stationBoardRows([t],'skierniewice',null).arrivals).toHaveLength(1);});
 it('matches Polish names without requiring identical diacritics or letter case',()=>{const t=train('1','12:00','12:01');t.points[0].name='Łódź Fabryczna';expect(stationBoardRows([t],'lodz fabryczna',null).arrivals).toHaveLength(1);});
 it('preserves real track separately and does not invent a platform or delay',()=>{const t=train('1','12:00','12:01');t.points[0].platform=null;expect(stationBoardRows([t],'Skierniewice',13*3600).arrivals[0]).toMatchObject({platform:null,track:'6',delaySeconds:null});});
 it('handles midnight with explicit day changes and recent events',()=>{const b=stationBoardRows([train('1','23:59','00:04'),train('2','00:02','00:05')],'Skierniewice',23*3600+58*60);expect(b.arrivals.map(r=>[r.number,r.dayOffset])).toEqual([['1',0],['2',1]]);expect(b.departures[0].dayOffset).toBe(1);expect(stationBoardRows([train('1','23:59',null)],'Skierniewice',0).arrivals[0].dayOffset).toBe(-1);expect(boardOffset(86340,0)).toBe(-60);});
 it('does not mark a day rollover when server time is unknown',()=>{expect(stationBoardRows([train('1','01:02','01:03')],'Skierniewice',null).arrivals[0]).toMatchObject({time:'01:02',dayOffset:0});});
 it('deduplicates the same timetable and limits both directions independently',()=>{const list=Array.from({length:30},(_,i)=>train(String(i),'12:'+String(i).padStart(2,'0'),'13:'+String(29-i).padStart(2,'0')));const b=stationBoardRows([...list,...list],'Skierniewice',12*3600,8);expect(b.arrivals).toHaveLength(8);expect(b.departures).toHaveLength(8);expect(b.arrivals[0].number).toBe('0');expect(b.departures[0].number).toBe('29');});
 it('uses the displayed train number at the given station',()=>{const t=train('1','12:00','12:01');t.points[0].displayedNumber='3501';expect(stationBoardRows([t],'Skierniewice',null).arrivals[0].number).toBe('3501');});
 it('reads actual API numeric tracks and preserves roman platform identifiers',()=>{const data=parseTimetables([{trainNoLocal:'1',timetable:[{nameForPerson:'A',stopType:'PH',platform:'II',track:6,displayedTrainNumber:3501}]}]);expect(data[0].points[0]).toMatchObject({platform:'II',track:'6',displayedNumber:'3501'});});
 it('exposes timetable staleness and an unavailable clock rather than pretending it is midnight',async()=>{let fail=false;const api=async(url:string)=>{if(fail)throw Error('offline');return {ok:true,status:200,text:async()=>url.includes('getTime')?'null':JSON.stringify([{trainNoLocal:'1',runId:'r',startStation:'A',endStation:'B',timetable:[{nameForPerson:'Skierniewice',arrivalTime:'12:40',departureTime:'12:42',stopType:'PH',platform:'II',track:6}]}])};};let now=1000;const service=new TrainTrackingService(api,()=>now);const first=await service.getStationDisplay('cz1','Skierniewice');expect(first).toMatchObject({serverSod:null,clockAt:null,stale:false});expect(first.notes).not.toHaveLength(0);expect(first.arrivals[0].platform).toBe('II');now+=301000;fail=true;const cached=await service.getStationDisplay('cz1','Skierniewice');expect(cached.stale).toBe(true);expect(cached.timetableAt).toBe(1000);expect(cached.arrivals).toHaveLength(1);});
});

it('keeps soon departures even when their arrivals fall outside the first 20 arrivals',()=>{
 const soonArrivals=Array.from({length:20},(_,i)=>({
  ...train(String(i),'12:'+String(i).padStart(2,'0'),'13:00'),
  points:[point(0,'Start',null,'10:00'),point(1,'Katowice','12:'+String(i).padStart(2,'0'),'13:00'),point(2,'End','14:00',null)]
 }));
 const longStop={...train('long','11:30','12:05'),points:[point(0,'Start',null,'10:00'),point(1,'Katowice','11:30','12:05'),point(2,'End','14:00',null)]};
 const calls=stationCalls([...soonArrivals,longStop],'Katowice',12*3600);
 expect(calls).toHaveLength(21);
 expect(calls.find(call=>call.number==='long')).toMatchObject({arrival:'11:30',departure:'12:05',previous:'Start',next:'End'});
});
