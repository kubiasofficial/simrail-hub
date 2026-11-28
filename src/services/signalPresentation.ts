import type {Train} from '../types/trains';
export function signalPresentation(train:Train|null,fresh:boolean){
 const distance=train?.distanceToSignalM,limit=train?.signalSpeedKmh;
 const known=fresh&&!!train?.signalId&&distance!==null&&distance!==undefined&&Number.isFinite(distance)&&distance>=0;
 if(!known)return {kind:'unknown',label:fresh?'Návěst neznámá':'Zastaralé údaje',distance:null};
 if(limit===0)return {kind:'stop',label:'Stůj',distance};
 // The public API speed does not encode the lamp arrangement. 32767 is a sentinel, not a speed.
 return {kind:'unknown',label:limit!==null&&limit!==undefined&&Number.isFinite(limit)&&limit>0&&limit<1000?'Limit API '+limit+' km/h':'Světla neposkytnuta',distance};
}
