import type {StationCoord,Train} from '../types/trains';
import {haversineM} from './geo';
export function dispatcherStatus(s:StationCoord):'occupied'|'free'|'unknown' {
 return s.dispatchStatus??(s.dispatchers===undefined?'unknown':s.dispatchers.length?'occupied':'free');
}
export function canInterpolate(previous:Train,next:Train,elapsedMs:number):boolean {
 if(previous.serverCode!==next.serverCode||previous.runId!==next.runId||previous.id!==next.id||previous.number!==next.number||elapsedMs<=0||elapsedMs>15000||next.speedKmh===null||next.speedKmh<=1)return false;
 const distance=haversineM(previous.lat,previous.lon,next.lat,next.lon);
 return distance>=5&&distance<=Math.min(1500,Math.max(previous.speedKmh??0,next.speedKmh)/3.6*elapsedMs/1000*2+50);
}
export const isMapFeedFresh=(fetchedAt:number,now=Date.now())=>Number.isFinite(fetchedAt)&&fetchedAt>0&&now-fetchedAt<=15000;
