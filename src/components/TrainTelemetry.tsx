import {signalPresentation} from '../services/signalPresentation';
import type {OnboardModel} from '../services/onboard';
import type {Train} from '../types/trains';
export function AnimatedDigits({value,active=true}:{value:string;active?:boolean}){
 return <span className="animated-digits" data-active={active} aria-label={value}><span className="sr-only">{value}</span>{[...value].map((digit,index)=><span aria-hidden="true" className="digit-slot" key={index}><span key={digit}>{digit}</span></span>)}</span>;
}
export function TrainTelemetry({model:m,train,active}:{model:OnboardModel;train:Train|null;active:boolean}){
 const fresh=m.connection==='live'||m.connection==='demo',signal=signalPresentation(train,fresh),distance=m.distanceToFollowingStopM;
 const displayDistance=distance??m.mapDistanceToFollowingStopM??null,mapOnly=distance===null&&displayDistance!==null;
 const fmt=(d:number)=>d>=1000?(d/1000).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' km':Math.round(d)+' m';
 return <section className="train-telemetry-card" data-stale={!fresh} aria-label="Jízdní údaje vlaku"><div className="train-live-speed"><span>Rychlost</span><strong><AnimatedDigits value={m.speedKmh===null?'—':String(Math.round(m.speedKmh))} active={active&&fresh}/><small>km/h</small></strong></div><div className="train-next-distance"><span>K další zastávce</span><strong>{displayDistance===null?'—':(mapOnly?'≈ ':'')+fmt(displayDistance)}</strong><small>{mapOnly?'OSM':'vzdušně'}{!fresh?' · zastaralé':''}</small></div><div className="train-next-signal" data-signal={signal.kind}><svg viewBox="0 0 32 80" role="img" aria-label={signal.kind==='stop'?'Potvrzená návěst Stůj':'Světla návěstidla nejsou dostupná'}><path d="M16 59v17m-7 0h14"/><rect x="5" y="3" width="22" height="57" rx="10"/><circle cx="16" cy="16" r="6" className="signal-lamp"/><circle cx="16" cy="32" r="6"/><circle cx="16" cy="48" r="6"/></svg><div><span>Následující návěstidlo</span><strong>{signal.label}</strong><small>{signal.distance!==null?fmt(signal.distance):'Vzdálenost neznámá'}</small></div></div>{!fresh&&<p role="status">ZASTARALÉ ÚDAJE · čekám na API</p>}</section>;
}
