import {parseSod} from '../adapters/trainsApi';
import {isPassengerStop} from './passengerStops';
import type {Timetable} from '../types/trains';
import type {StationBoardRow,StationCall} from '../types/stationBoard';
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/gi,'l').toLowerCase().trim();
export const boardTime=(sod:number)=>String(Math.floor(((sod%86400)+86400)%86400/3600)).padStart(2,'0')+':'+String(Math.floor(((sod%86400)+86400)%3600/60)).padStart(2,'0');
/** Keep two minutes of recent events; explicitly mark the date rollover instead of claiming an event is today. */
export function boardOffset(time:number,now:number|null){if(now===null)return time;const wrapped=(time-now+86400)%86400;return wrapped>=86280?wrapped-86400:wrapped;}
export function stationBoardRows(schedules:Timetable[],name:string,now:number|null,limit=8):{arrivals:StationBoardRow[];departures:StationBoardRow[]}{
 const result:{arrivals:StationBoardRow[];departures:StationBoardRow[]}={arrivals:[],departures:[]},seen=new Set<string>();
 for(const t of schedules)for(const p of t.points){if(norm(p.name)!==norm(name)||!isPassengerStop(p))continue;
  const id=(t.runId??t.trainNumber+':'+(p.arrival??p.departure??''))+':'+p.index;
  for(const direction of ['arrivals','departures'] as const){if(direction==='arrivals'&&t.startStation&&norm(t.startStation)===norm(name)||direction==='departures'&&t.endStation&&norm(t.endStation)===norm(name))continue;const time=parseSod(direction==='arrivals'?p.arrival:p.departure);if(time===null||seen.has(direction+':'+id))continue;seen.add(direction+':'+id);const offset=boardOffset(time,now);
   result[direction].push({id,number:p.displayedNumber??t.trainNumber,category:t.category?.trim()||null,origin:t.startStation,destination:t.endStation,time:boardTime(time),timeSod:time,dayOffset:now===null?0:Math.floor((now+offset)/86400),platform:p.platform,track:p.track,delaySeconds:null});
  }
 }
 for(const direction of ['arrivals','departures'] as const)result[direction]=result[direction].sort((a,b)=>boardOffset(a.timeSod,now)-boardOffset(b.timeSod,now)||a.number.localeCompare(b.number)).slice(0,Math.max(1,Math.min(20,limit)));
 return result;
}

/** Retain each matching occurrence, including technical stops and pass-throughs. */
export function stationCalls(schedules:Timetable[],name:string,now:number|null):StationCall[]{
 const wanted=norm(name);
 const calls=new Map<string,{arrival:number|null;departure:number|null;row:StationCall}>();
 for(const timetable of schedules)for(const [position,point] of timetable.points.entries()){
  if(norm(point.name)!==wanted)continue;
  const before=timetable.points[position-1],after=timetable.points[position+1];
  const first=!before&&!!timetable.startStation&&norm(timetable.startStation)===wanted;
  const last=!after&&!!timetable.endStation&&norm(timetable.endStation)===wanted;
  const kind=isPassengerStop(point)?'passenger':point.isStop===false?'pass':
    /^(?:PT|NoncommercialStop|TechnicalStop)$/i.test(point.stopType?.trim()??'')?'technical':null;
  const arrival=parseSod(kind==='pass'?point.arrival??point.departure:first?null:point.arrival);
  const departure=parseSod(kind==='pass'||last?null:point.departure);
  if(arrival===null&&departure===null)continue;
  const id=(timetable.runId??timetable.trainNumber+':'+(point.arrival??point.departure??''))+':'+position;
  if(calls.has(id))continue;
  calls.set(id,{
   arrival,departure,
   row:{id,number:point.displayedNumber??timetable.trainNumber,liveNumber:timetable.trainNumber,runId:timetable.runId,
    category:timetable.category?.trim()||null,previous:before?.name??null,next:after?.name??null,first,last,
    arrival:arrival===null?null:boardTime(arrival),departure:departure===null?null:boardTime(departure),
    kind,track:point.track,platform:point.platform}
  });
 }
 const visibleCalls=new Set<StationCall>();
 for(const field of ['arrival','departure'] as const){
  const timed=[...calls.values()].flatMap(({row,[field]:time})=>time===null?[]:[{row,time}]);
  timed.sort((a,b)=>boardOffset(a.time,now)-boardOffset(b.time,now)||a.row.number.localeCompare(b.row.number));
  for(const {row} of timed.slice(0,20))visibleCalls.add(row);
 }
 return [...visibleCalls];
}
