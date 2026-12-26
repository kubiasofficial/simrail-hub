import game from '../data/game-passenger-anchors.json';
import map from '../data/passenger-map-references.json';
import type {StationCoord,TimetablePoint} from '../types/trains';
import {isPassengerStop} from './passengerStops';

type Point=Pick<TimetablePoint,'name'|'pointId'|'line'>&Partial<Pick<TimetablePoint,'km'|'stopType'>>;
const key=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/Ł/g,'L').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const identity=(id:string|null,line:number|null|undefined,name:string)=>JSON.stringify([id,line,key(name)]);
const byGame=new Map(game.points.map(p=>[identity(p.pointId,p.line,p.name),p]));
const byMap=new Map(map.points.map(p=>[identity(p.id,p.line,p.name),p]));

/** Actual stationary AI positions, corroborated by multiple independent live servers. */
export function verifiedGamePassengerPosition(point:Point):StationCoord|null {
 const p=byGame.get(identity(point.pointId,point.line,point.name));
 if(!p||point.km==null||!Number.isFinite(point.km)||Math.abs(p.km-point.km)>.001||p.servers<2||p.maxSpreadM>160)return null;
 return {name:p.name,pointId:p.pointId,line:p.line,prefix:null,lat:p.lat,lon:p.lon};
}

/** Approximate map distance only. Never use as an arrival, delay or announcement input. */
export function mapPassengerReference(point:TimetablePoint,stations:StationCoord[]):{lat:number;lon:number}|null {
 if(!isPassengerStop(point)||!point.pointId||point.line==null||point.line<=0)return null;
 if(stations.some(s=>s.pointId===point.pointId&&key(s.name)!==key(point.name)||
  key(s.name)===key(point.name)&&s.pointId!=null&&s.pointId!==point.pointId))return null;
 const p=byMap.get(identity(point.pointId,point.line,point.name));
 return p?{lat:p.lat,lon:p.lon}:null;
}
