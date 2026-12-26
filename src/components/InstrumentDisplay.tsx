import {useEffect,useRef,useState} from 'react';
import {TrainFront} from 'lucide-react';
import type {OnboardModel} from '../services/onboard';
import type {Train,TrainDetailPayload} from '../types/trains';
import {currentStopModel,journeyMotion,nextStopTimes} from '../services/journeyPresentation';
import {signalPresentation} from '../services/signalPresentation';
import {vehicleInfo} from '../data/wikiMedia';
import {trainCategory} from '../services/trainCategory';
import {instrumentTimeFocus,instrumentDelayLabel,instrumentDelayEstimate,instrumentArrivalSample,InstrumentDelayTrend,InstrumentArrivalObservation} from '../services/instrumentDelay';
import {AnimatedDigits} from './TrainTelemetry';
const distance=(m:number)=>m>=1000?(m/1000).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' km':Math.round(m)+' m';
export function InstrumentVehicle({train,number,select,disabled}:{train:Train|null;number:string;select:()=>void;disabled?:boolean}){
 const info=vehicleInfo(train?.vehicles??[]),[failed,setFailed]=useState<string[]>([]),image=[info.image,info.fallbackImage].find((s):s is string=>!!s&&!failed.includes(s)),category=trainCategory(train??{name:null});
 return <div className="instrument-vehicle"><button className="instrument-portrait" onClick={select} disabled={disabled} aria-label="Změnit sledovaný vlak" title="Změnit sledovaný vlak">{image?<img src={image} alt={'Snímek vozidla ze hry: '+info.family} onError={()=>setFailed(p=>[...p,image])}/>:<TrainFront size={42}/>}</button><strong data-no-translate>{info.label}</strong><span data-no-translate>{category.label} {number}</span><button className="instrument-change" onClick={select} disabled={disabled}>Změnit vlak</button>{image&&info.page&&<a href={info.page} target="_blank" rel="noreferrer">SimRail Wiki ↗</a>}</div>;
}
export function InstrumentDisplay({model:m,train,detail,clock,server,theme,active}:{model:OnboardModel;train:Train|null;detail:TrainDetailPayload|null;clock:string;server:string|null;theme:'dark'|'light';active:boolean}){
 const motion=journeyMotion(m),fresh=m.connection==='live'||m.connection==='demo',standing=motion.key==='station',times=nextStopTimes(standing?currentStopModel(m):m),signal=signalPresentation(train,fresh);
 const focus=instrumentTimeFocus(m),sample=instrumentDelayEstimate(m,detail,focus),arrival=instrumentArrivalSample(m,detail,focus);
 const mapDistance=m.mapDistanceToFollowingStopM;
 const history=useRef(new InstrumentDelayTrend());
 const arrivalHistory=useRef(new InstrumentArrivalObservation());
 const [trend,setTrend]=useState<{key:string;at:number;text:string}|null>(null);
 const [observed,setObserved]=useState<{key:string;at:number;seconds:number}|null>(null);

 useEffect(()=>{
  const seconds=arrivalHistory.current.update(arrival);
  setObserved(arrival?.standing&&seconds!==null?{key:arrival.key,at:arrival.at,seconds}:null);
 },[arrival?.key,arrival?.at,arrival?.standing,arrival?.seconds]);

 useEffect(()=>{
  const text=history.current.update(sample);
  setTrend(sample&&text?{key:sample.key,at:sample.at,text}:null);
 },[sample?.key,sample?.at,sample?.seconds]);

 const confirmed=arrival?.standing&&observed?.key===arrival.key&&observed.at===arrival.at?observed.seconds:null;
 const delay=instrumentDelayLabel(confirmed??sample?.seconds??null,confirmed!==null);
 const caption=confirmed!==null?'Potvrzený příjezd · podle polohy':sample?focus==='departure'?'Odhad odjezdu':'Odhad příjezdu':
  !fresh?'Čekám na aktuální data':'Čekám na spolehlivý údaj';
 const trendText=confirmed===null&&sample&&trend?.key===sample.key&&trend.at===sample.at?trend.text:null;
 const title=standing?m.current:m.next??(m.current?'Konečná stanice':'Další zastávka není známá'),target=standing?'current:':'next:';
 return <section className="instrument-bezel" data-motion={motion.key} data-theme={theme} data-animate={active} aria-label="Palubní displej"><div className="instrument-screen"><header className="instrument-screen-header"><strong title={(m.start??'—')+' → '+(m.end??'—')} data-no-translate>{m.start??'—'} <span>→</span> {m.end??'—'}</strong><div><span data-no-translate>{server?.toUpperCase()??(m.connection==='demo'?'DEMO':'—')}</span><time aria-label="Čas serveru" data-stale={!fresh}>{clock}</time></div></header><div className="instrument-screen-body"><div className="instrument-station-area"><div className="instrument-context"><div><span>PŘEDCHOZÍ</span><strong data-no-translate>{m.previous??'Začátek trasy'}</strong></div><span className="instrument-arrows" aria-hidden="true" data-moving={motion.key==='moving'&&active}><i>›</i><i>›</i><i>›</i></span><div><span>AKTUÁLNÍ</span><strong data-no-translate>{standing?m.current:motion.key==='moving'?'Na trati':motion.key==='stopped'?'Stojí · poloha nepotvrzena':motion.label}</strong></div></div><div className="instrument-destination" data-standing={standing}><span>{standing?'VE STANICI':'NÁSLEDUJÍCÍ STANICE'}</span><h2 key={target+title} data-no-translate>{title}</h2><p>{standing?m.next?'Následující zastávka: '+m.next:'Konečná stanice':fresh&&m.distanceToFollowingStopM!==null?'Přibližně '+distance(m.distanceToFollowingStopM)+' · vzdušně':fresh&&mapDistance!==undefined?'≈ '+distance(mapDistance)+' · OSM':!fresh?'ZASTARALÉ ÚDAJE · čekám na API':'Vzdálenost není známá'}</p></div></div><div className="instrument-signal" data-signal={signal.kind}><span>DALŠÍ NÁVĚSTIDLO</span><svg key={signal.kind} viewBox="0 0 38 96" role="img" aria-label={signal.kind==='stop'?'Potvrzená návěst Stůj':'Návěstní znak není dostupný'}><path d="M19 72v20"/><rect x="5" y="3" width="28" height="71" rx="13"/><circle cx="19" cy="19" r="8" className="instrument-signal-stop"/><circle cx="19" cy="39" r="8"/><circle cx="19" cy="59" r="8"/></svg><strong>{signal.kind==='stop'?'Stůj':'Stav nedostupný'}</strong><b>{signal.distance===null?'—':distance(signal.distance)}</b>{signal.kind!=='stop'&&signal.label.startsWith('Limit API')&&<small>{signal.label} · nejde o traťovou rychlost</small>}</div><dl className="instrument-metrics">{(['arrival','departure'] as const).map(kind=><div key={kind} className="instrument-time" data-focus={focus===kind}><dt>{kind==='arrival'?'PŘÍJEZD':'ODJEZD'}</dt><dd><span key={times[kind].display+':'+times[kind].dayOffset}>{times[kind].display??'—'}</span>{times[kind].dayOffset!==0&&<sup>{times[kind].dayOffset>0?'+':''}{times[kind].dayOffset} den</sup>}<small>{times[kind].plan?times[kind].estimated?'odhad · plán '+times[kind].plan:'plán':'Čas není známý'}</small></dd></div>)}<div className="instrument-speed"><dt>RYCHLOST</dt><dd><AnimatedDigits value={m.speedKmh===null?'—':String(Math.round(m.speedKmh))} active={active&&fresh}/><small>km/h</small></dd></div><div className="instrument-delay" data-severity={delay.severity} role="status" aria-label="Zpoždění vlaku"><dt>ZPOŽDĚNÍ</dt><dd><span className="instrument-delay-value">{delay.label}</span><small>{caption}</small>{trendText&&<small className="instrument-delay-trend">{trendText}</small>}</dd></div></dl></div></div><span className="instrument-bezel-label">PALUBNÍ DISPLEJ</span><i className="instrument-power" data-state={m.connection} aria-label={fresh?'Displej má aktuální data':'Data displeje jsou zastaralá'}/></section>;
}
