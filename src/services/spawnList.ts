import type {StationCoord,Timetable,Train} from '../types/trains';
import {normName} from './onboard';
export interface SpawnRow {runId:string|null;number:string;category:string;vehicle:string;origin:string;destination:string|null;entry:string;plannedAt:number;estimated:boolean}
export interface SpawnSnapshot {serverCode:string;serverEpoch:number;checkedAt:number;rows:SpawnRow[]}
export function serverEpoch(raw:unknown):number|null {
 let v=raw;if(v&&typeof v==='object'&&!Array.isArray(v)){const r=v as Record<string,unknown>;v=r.data??r.time??r.serverTime??r.result;}
 if(typeof v==='string'&&/^\d+$/.test(v.trim()))v=Number(v);
 if(typeof v!=='number'||!Number.isFinite(v))return null;
 const ms=v>1e11?v:v>1e9?v*1000:NaN;return Number.isFinite(new Date(ms).getTime())?ms:null;
}
export function scheduledEpoch(raw:string|null):number|null {
 if(!raw||!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(raw))return null;
 const d=Date.parse(raw.replace(' ','T')+'Z');return Number.isFinite(d)?d:null;
}
// All timetables include trains outside the playable server. Only use a point confirmed in that server's station feed.
// A non-origin point is an estimated entry, not a confirmed spawning position.
export function upcomingSpawns(timetables:Timetable[],stationNames:readonly string[],now:number):SpawnRow[]{
 const names=new Set(stationNames.map(normName)),seen=new Set<string>(),rows:SpawnRow[]=[];
 for(const t of timetables){
  const p=t.points.find(x=>names.has(normName(x.name)));if(!p)continue;
  const first=t.points[0],at=scheduledEpoch(p===first?p.departure??p.arrival:p.arrival??p.departure);
  if(at===null||at<now-120000||at>now+65*60000)continue;
  const id=t.runId??t.trainNumber+':'+at;if(seen.has(id))continue;seen.add(id);
  rows.push({runId:t.runId,number:t.trainNumber,category:t.category??'',vehicle:t.vehicleType??'',origin:t.startStation??first?.name??p.name,destination:t.endStation??null,entry:p.name,plannedAt:at,estimated:p!==first});
 }
 return rows.sort((a,b)=>a.plannedAt-b.plannedAt||a.number.localeCompare(b.number));
}
export function mapPopulation(trains:readonly Train[],stations:readonly StationCoord[]){
 const drivers=trains.filter(t=>t.type==='user').length,ai=trains.filter(t=>t.type==='bot').length;
 const staffed=stations.filter(s=>s.dispatchStatus==='occupied'),free=stations.filter(s=>s.dispatchStatus==='free').length;
 const ids=new Set<string>();let unknownPeople=0;
 for(const t of trains)if(t.type==='user'){if(t.steamId)ids.add(t.steamId);else unknownPeople++;}
 for(const s of staffed){const people=s.dispatchers??[];for(const p of people)ids.add(p.steamId);unknownPeople+=Math.max(0,(s.dispatcherCount??Math.max(1,people.length))-people.length);}
 return {players:ids.size+unknownPeople,drivers,ai,unknownTrains:trains.length-drivers-ai,staffed:staffed.length,free,unknownStations:stations.length-staffed.length-free};
}
