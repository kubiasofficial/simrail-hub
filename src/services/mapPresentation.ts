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

/** Animate only a short movement fitting one unique mapped straight rail segment.
 * Unknown geometry, curves spanning multiple segments and ambiguous parallel rails snap
 * to the confirmed point instead of drawing a fictional chord. */
export function canAnimateOnRail(a:Train,b:Train,geometry:readonly (readonly (readonly [number,number])[])[]):boolean {
 if(haversineM(a.lat,a.lon,b.lat,b.lon)>120)return false;
 let matches=0;
 const scale=Math.cos(a.lat*Math.PI/180),inside=(p:Train,x:readonly [number,number],y:readonly [number,number])=>{
  const dx=(y[1]-x[1])*scale*111320,dy=(y[0]-x[0])*111320,px=(p.lon-x[1])*scale*111320,py=(p.lat-x[0])*111320,l=dx*dx+dy*dy;if(l<1)return false;
  const t=(px*dx+py*dy)/l;return t>=0&&t<=1&&Math.hypot(px-t*dx,py-t*dy)<=2;
 };
 for(const line of geometry)for(let i=1;i<line.length;i++)if(inside(a,line[i-1],line[i])&&inside(b,line[i-1],line[i]))matches++;
 return matches===1;
}
