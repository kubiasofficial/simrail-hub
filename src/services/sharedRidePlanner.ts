import type {SpawnRow} from './spawnList';
import {scheduledEpoch} from './spawnList';
import {normName} from './onboard';
import {guideEntry} from './trainCategoryGuide';
import type {StationCoord,Timetable,TimetablePoint,Train,TrainDetailPayload} from '../types/trains';

export const RIDE_WINDOW_MINUTES=10;
export const RIDE_HORIZON_MINUTES=90;
export const MAX_RIDE_CANDIDATES=36;
const MINUTE=60_000;
export type RideSource='planned'|'ai';
export type RideTransport='passenger'|'freight'|'service'|'unknown';
export type RideFilter='all'|'passenger'|'freight';
/** Only declared SimRail timetable categories, never train-number length or locomotive type. */
export function rideTransport(value:string|null|undefined):RideTransport{
 const code=value?.trim().toUpperCase().match(/^[A-Z]+(?=$|\s|-)/)?.[0]??'';
 const group=guideEntry(value)?.group;
 if(group==='passenger'||group==='freight'||group==='service')return group;
 if(['EC','EIC','EIP','IC','TLK','R','REG','REGIO','OS','IR'].includes(code))return 'passenger';
 if(['CARGO','FREIGHT','TOWAROWY'].includes(code))return 'freight';
 return 'unknown';
}
const filterMatches=(category:string|null|undefined,filter:RideFilter)=>filter==='all'||rideTransport(category)===filter;

export interface RideCandidate {number:string;runId:string|null;source:RideSource;entryAt:number|null;entry:string|null}
export interface RideInput extends RideCandidate {timetable:Timetable;liveIndex:number|null}
export interface RideCall {number:string;runId:string|null;source:RideSource;station:string;stationKey:string;arrival:number|null;departure:number|null;from:number;until:number;previous:string|null;next:string|null;line:number|null;origin:string|null;destination:string|null;category:string|null;entryAt:number|null;entry:string|null;passThrough:boolean;continuesAs:string|null;first:boolean;last:boolean}
export interface RideMatch {station:string;at:number;endAt:number;gapMinutes:number;relation:'opposite'|'connection'|'meeting';calls:RideCall[]}

/** Upcoming planned trains and presently AI-controlled trains only; no claimed reservations. */
export function rideCandidates(server:string,spawns:readonly SpawnRow[],trains:readonly Train[],limit=MAX_RIDE_CANDIDATES,filter:RideFilter='all'):RideCandidate[]{
 const live=trains.filter(t=>t.serverCode===server);
 const occupied=new Set(live.map(t=>t.number)); // unknown status is not a vacancy
 const hints=new Map<string,RideTransport>();
 const eligible=(category:string|null|undefined)=>filter==='all'||rideTransport(category)===filter||rideTransport(category)==='unknown';
 const planned:RideCandidate[]=spawns.filter(s=>!occupied.has(s.number)&&eligible(s.category)).map(s=>({number:s.number,runId:s.runId,source:'planned',entryAt:s.plannedAt,entry:s.entry}));
 for(const s of spawns)hints.set(s.number,rideTransport(s.category));
 for(const t of live)hints.set(t.number,rideTransport(t.name));
 const ai:RideCandidate[]=live.filter(t=>eligible(t.name)&&t.type==='bot'&&!!t.runId&&Number.isInteger(t.timetableIndex)&&t.timetableIndex!>=0)
  .sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true}))
  .map(t=>({number:t.number,runId:t.runId,source:'ai',entryAt:null,entry:null}));
 // Alternate candidate types to avoid overwhelming the API. Prefer earliest planned starts.
 const preferred=(c:RideCandidate)=>filter==='all'?0:hints.get(c.number)===filter?0:1;
 planned.sort((a,b)=>preferred(a)-preferred(b)||(a.entryAt??0)-(b.entryAt??0));
 ai.sort((a,b)=>preferred(a)-preferred(b)||a.number.localeCompare(b.number,undefined,{numeric:true}));
 const out:RideCandidate[]=[],seen=new Set<string>();
 for(let i=0;i<Math.max(planned.length,ai.length)&&out.length<limit;i++){
  for(const candidate of [planned[i],ai[i]])if(candidate&&!seen.has(candidate.number)&&out.length<limit){seen.add(candidate.number);out.push(candidate);}
 }
 return out;
}

/** Exact identities only. For an upcoming train, independently check the entry timestamp. */
export function rideInput(server:string,candidate:RideCandidate,detail:TrainDetailPayload,now:number):RideInput|null{
 const t=detail.timetable,live=detail.train;
 if(!t||t.trainNumber!==candidate.number||t.runId!==candidate.runId||!Number.isFinite(detail.fetchedAt)||Math.abs(now-detail.fetchedAt)>120_000)return null;
 if(live){
  if(live.serverCode!==server||live.number!==candidate.number||live.runId!==candidate.runId||live.type!=='bot'||!Number.isInteger(live.timetableIndex)||live.timetableIndex!<0)return null;
  return {...candidate,source:'ai',timetable:t,liveIndex:live.timetableIndex};
 }
 if(candidate.source==='ai'||candidate.entryAt===null||candidate.entry===null)return null;
 const matches=t.points.filter(p=>normName(p.name)===normName(candidate.entry!));
 if(!matches.some(p=>scheduledEpoch(p===t.points[0]?p.departure??p.arrival:p.arrival??p.departure)===candidate.entryAt))return null;
 return {...candidate,timetable:t,liveIndex:null};
}

function stationIdentity(point:TimetablePoint,stations:readonly StationCoord[]):string|null{
 // The three injected OSM fallback stations have unknown status and neither a point ID nor a prefix.
 // Exclude non-confirmed stations; names that conflict are not evidence of the same location.
 const confirmed=stations.filter(s=>s.dispatchStatus==='occupied'||s.dispatchStatus==='free'||!!s.prefix||!!s.pointId);
 const sameName=confirmed.filter(s=>normName(s.name)===normName(point.name));
 if(!sameName.length)return null;
 const identified=point.pointId?sameName.filter(s=>s.pointId===point.pointId):[];
 const viable=identified.length?identified:sameName.filter(s=>!point.pointId||!s.pointId||s.pointId===point.pointId);
 if(viable.length!==1)return null;
 const s=viable[0];
 return s.pointId?'point:'+s.pointId:'station:'+normName(s.name);
}
function adjacent(p:TimetablePoint|undefined):string|null{
 if(!p)return null;
 const name=normName(p.name);
 return name||null;
}
function toCalls(input:RideInput,stations:readonly StationCoord[],now:number):RideCall[]{
 const out:RideCall[]=[];
 for(const [i,p] of input.timetable.points.entries()){
  if(input.liveIndex!==null&&p.index<input.liveIndex)continue;
  const stationKey=stationIdentity(p,stations);
  if(!stationKey)continue;
  const arrival=scheduledEpoch(p.arrival),departure=scheduledEpoch(p.departure);
  if(arrival===null&&departure===null)continue;
  const first=arrival??departure!,last=departure??arrival!;
  if(last<first||last<now||first>now+RIDE_HORIZON_MINUTES*MINUTE)continue;
  if(input.source==='planned'&&input.entryAt!==null&&last<input.entryAt)continue;
  const from=Math.max(first,now,input.source==='planned'?(input.entryAt??now):now);
  const until=Math.min(last,now+RIDE_HORIZON_MINUTES*MINUTE);
  if(until<from)continue;
  out.push({number:input.number,runId:input.runId,source:input.source,station:p.name,stationKey,arrival,departure,from,until,
   previous:adjacent(input.timetable.points[i-1]),next:adjacent(input.timetable.points[i+1]),line:p.line??null,
   origin:input.timetable.startStation,destination:input.timetable.endStation,category:input.timetable.category||null,
   entryAt:input.entryAt,entry:input.entry,passThrough:p.isStop===false,continuesAs:input.timetable.continuesAs||null,
   first:i===0,last:i===input.timetable.points.length-1});
 }
 return out;
}

/**
 * Distinguish opposite/continuing directions only when the scheduled neighboring
 * points corroborate it. A common station alone is a proposed meeting, not proof.
 */
function relation(a:RideCall,b:RideCall):RideMatch['relation']{
 const lineCompatible=a.line!==null&&b.line!==null&&a.line>0&&a.line===b.line;
 if(lineCompatible&&((a.previous&&a.previous===b.next)||(a.next&&a.next===b.previous)))return 'opposite';
 // Explicit continuation refers to another train number; same direction next/previous
 // on one line demonstrates a shared corridor, not an actual coupled train.
 if((a.last&&b.first&&a.continuesAs===b.number)||(b.last&&a.first&&b.continuesAs===a.number))return 'connection';
 if(lineCompatible&&((a.next&&a.next===b.next)||(a.previous&&a.previous===b.previous)))return 'connection';
 return 'meeting';
}
const priority=(r:RideMatch['relation'])=>r==='opposite'?0:r==='connection'?1:2;
function compare(a:RideMatch,b:RideMatch){
 return a.gapMinutes-b.gapMinutes||priority(a.relation)-priority(b.relation)||a.at-b.at||a.station.localeCompare(b.station);
}

/** Find whole groups of distinct trains within the same 10-minute scheduled window.
 * Intervals allow overlapping scheduled dwell; a pass-through is a single time.
 * No greedy chaining of 10-minute gaps beyond the group window is permitted.
 */
export function matchSharedRides(inputs:readonly RideInput[],stations:readonly StationCoord[],now:number,memberCount:number,maxResults=6,filter:RideFilter='all'):RideMatch[]{
 if(!Number.isInteger(memberCount)||memberCount<2||memberCount>6||!Number.isFinite(now))return [];
 const byStation=new Map<string,RideCall[]>();
 for(const t of inputs.filter(t=>filterMatches(t.timetable.category,filter)))for(const call of toCalls(t,stations,now)){
  const calls=byStation.get(call.stationKey)??[];
  calls.push(call);byStation.set(call.stationKey,calls);
 }
 const unique=new Map<string,RideMatch>();
 for(const calls of byStation.values())for(const anchor of calls){
  const at=anchor.from;
  const byTrain=new Map<string,RideCall>();
  // An interval intersects this entire group's scheduled time window, not just another train.
  const possible=calls.filter(c=>c.from<=at+RIDE_WINDOW_MINUTES*MINUTE&&c.until>=at)
   .sort((a,b)=>Math.max(a.from,at)-Math.max(b.from,at)||a.number.localeCompare(b.number));
  byTrain.set(anchor.number,anchor);
  for(const c of possible)if(!byTrain.has(c.number)&&(!c.runId||![...byTrain.values()].some(t=>t.runId===c.runId)))byTrain.set(c.number,c);
  if(byTrain.size<memberCount)continue;
  const pool=[...byTrain.values()];
  // Evaluate the earliest group, and groups anchored by each corroborated pair.
  // This bounded alternative avoids missing directional evidence just because an unrelated train was earlier.
  const variants:RideCall[][]=[pool.slice(0,memberCount)];
  for(const partner of pool.slice(1))if(relation(anchor,partner)!=='meeting'){
   const rest=pool.filter(x=>x!==anchor&&x!==partner).slice(0,memberCount-2);
   if(rest.length===memberCount-2)variants.push([anchor,partner,...rest]);
  }
  for(const members of variants){
   const times=members.map(c=>Math.max(at,c.from)),start=Math.min(...times),end=Math.max(...times);
   if(end-start>RIDE_WINDOW_MINUTES*MINUTE)continue;
   let r:RideMatch['relation']='meeting';
   for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){const v=relation(members[i],members[j]);if(priority(v)<priority(r))r=v;}
   const match:RideMatch={station:anchor.station,at:start,endAt:end,gapMinutes:Math.ceil((end-start)/MINUTE),relation:r,calls:[...members].sort((a,b)=>a.from-b.from||a.number.localeCompare(b.number))};
   const key=anchor.stationKey+'|'+members.map(c=>c.number).sort().join(',');
   const previous=unique.get(key);
   if(!previous||compare(match,previous)<0)unique.set(key,match);
  }
 }
 return [...unique.values()].sort(compare).slice(0,maxResults);
}

/** Read a specific shared proposal's current timetable only when the same
 * station occurrence overlaps its original planned meeting window. */
export function proposalPoint(t:Timetable|null,number:string,station:string,at:number):TimetablePoint|null{
 if(!t||t.trainNumber!==number||!Number.isFinite(at))return null;
 const times=t.points.filter(p=>normName(p.name)===normName(station)).map(p=>{const arrival=scheduledEpoch(p.arrival),departure=scheduledEpoch(p.departure);return {p,from:arrival??departure,until:departure??arrival};}).filter(x=>x.from!==null&&x.until!==null&&x.until>=x.from&&x.until>=at&&x.from<=at+RIDE_WINDOW_MINUTES*MINUTE);
 return times.length===1?times[0].p:null;
}
