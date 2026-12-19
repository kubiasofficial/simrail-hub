import {haversineM} from './geo.js';
import type {StationCall} from '../types/stationBoard.js';
import type {StationCoord,Train} from '../types/trains.js';

export type StationPhase='approaching'|'atStation'|'departing'|'left';
export type StationMotion={at:number;distance:number;phase:StationPhase|null;stopped:number;entered:boolean;outside:number;identity:string;lat:number;lon:number};

export function observeStation(previous:StationMotion|undefined,station:StationCoord,train:Train,at:number,kind:StationCall['kind']):StationMotion|undefined{
 const {lat,lon,speedKmh}=train;
 if(![lat,lon,station.lat,station.lon,at].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||Math.abs(station.lat)>90||Math.abs(station.lon)>180||(!lat&&!lon)||(!station.lat&&!station.lon)||!at)return previous;
 const identity=train.serverCode+':'+train.id+':'+(train.runId??'');
 let p=previous?.identity===identity?previous:undefined;
 if(p&&at<=p.at)return p;
 if(p?.phase==='left')return p;
 const distance=haversineM(lat,lon,station.lat,station.lon);
 const gap=p?at-p.at:Infinity;
 if(gap>20000)p=undefined;
 // Use multiple position samples; a single jump or temporarily missing feed can't confirm an exit.
 if(p&&haversineM(p.lat,p.lon,lat,lon)>Math.max(300,gap*.085))p=undefined;
 const delta=p?distance-p.distance:0;
 const moving=speedKmh!==null&&Number.isFinite(speedKmh)&&speedKmh>=5;
 const near=distance<=130;
 const stopped=kind!=='pass'&&kind!==null&&near&&speedKmh!==null&&speedKmh>=0&&speedKmh<=2?(p?.stopped??0)+1:0;
 const entered=near||!!p?.entered;
 let phase:StationPhase|null=null;
 if(stopped>=2)phase='atStation';
 else if(entered&&((moving&&delta>12)||(p?.phase==='departing'&&delta>=-15)))phase='departing';
 else if(near&&p?.phase==='atStation'&&!moving)phase='atStation';
 else if(distance<=1000&&((moving&&delta < -12)||p?.phase==='approaching'&&delta<=12))phase='approaching';
 const outside=phase==='departing'&&distance>430&&delta>12?(p?.outside??0)+1:0;
 if(outside>=2)phase='left';
 return {at,distance,phase,stopped,entered,outside,identity,lat,lon};
}
