import {findStation,normName} from './onboard';
import {isPassengerStop} from './passengerStops';
import type {StationCoord,TimetablePoint} from '../types/trains';
export interface PositionDiagnostic {server:string;train:string;station:string;pointId:string|null;line:number|null;reason:'absent-upstream'|'invalid-coordinates'|'ambiguous-or-conflicting-identity'|'source-unavailable'}
/** A bounded once-per-run diagnostic; no player identifiers or authentication data. */
export class StationPositionDiagnostics {
 private seen=new Set<string>();
 constructor(private report:(value:PositionDiagnostic)=>void=value=>console.warn('[station-position]',JSON.stringify(value))){}
 check(server:string,train:string,run:string|null,points:TimetablePoint[],stations:StationCoord[],rawNames:string[]|undefined){
  for(const p of points){if(!isPassengerStop(p)||findStation(p,stations))continue;
   const names=stations.filter(s=>normName(s.name)===normName(p.name));
   const reason:PositionDiagnostic['reason']=names.length?'ambiguous-or-conflicting-identity':!rawNames?'source-unavailable':rawNames.some(n=>normName(n)===normName(p.name))?'invalid-coordinates':'absent-upstream';
   const key=JSON.stringify([server,train,run,p.pointId,p.name,p.line,reason]);if(this.seen.has(key))continue;
   this.seen.add(key);while(this.seen.size>2000)this.seen.delete(this.seen.values().next().value!);
   this.report({server,train,station:p.name,pointId:p.pointId,line:p.line??null,reason});
  }
 }
}
