import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {TrainFront} from 'lucide-react';
import {vehicleInfo} from '@/data/wikiMedia';
import {cabDepartureProgress,cabDistanceToStop,cabStationConfirmed,cabStop,cabTime} from '@/services/cabMeasurements';
import {instrumentArrivalSample,instrumentDelayEstimate,instrumentDelayLabel,instrumentTimeFocus,InstrumentArrivalObservation} from '@/services/instrumentDelay';
import {journeyMotion} from '@/services/journeyPresentation';
import {trainCategory} from '@/services/trainCategory';
import type {OnboardModel} from '@/services/onboard';
import type {TrainRoute} from '@/types/route';
import type {TrainDetailPayload} from '@/types/trains';
import '../styles/cabV2.css';

const timeLabels={arrival:'Příjezd',departure:'Odjezd'} as const;
const distance=(m:number)=>m>=1000?(m/1000).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' km':Math.round(m)+' m';

function CabSpeedDigits({value}:{value:string}){
 const digits=Array.from(value);
 return <span className="v2-cab-digits" role="img" aria-label={value}>
  {digits.map((digit,index)=><span key={(digits.length-index)+':'+digit} aria-hidden="true">{digit}</span>)}
 </span>;
}

export function CabDisplay({model,detail,route,clock,theme,active,tools,footer,weather,onSelect,position,onBack}:{
 model:OnboardModel;detail:TrainDetailPayload|null;route:TrainRoute|null;clock:string;
 theme:'dark'|'light';active:boolean;tools:ReactNode;footer:ReactNode;weather?:ReactNode;onSelect:()=>void;
 position:ReactNode;onBack:()=>void;
}){
 const train=detail?.train??null;
 const fresh=model.connection==='live'||model.connection==='demo';
 const current=cabStop(model,detail,true);
 const standing=cabStationConfirmed(model,detail,current);
 const displayModel=model.phase==='standing'&&!standing?{...model,phase:'standing-unknown' as const,current:null}:model;
 const motion=journeyMotion(displayModel);
 const stop=standing?current:cabStop(displayModel,detail,false);
 const focus=stop?instrumentTimeFocus(displayModel):null;
 const history=useRef<ReturnType<typeof cabDepartureProgress>>(null);
 const departure=cabDepartureProgress(history.current,displayModel,detail,stop);
 useLayoutEffect(()=>{history.current=departure;},[departure]);
 const highlighted=departure&&(departure.departed||focus==='arrival')?null:focus;

 const estimate=detail?.serverSod==null?null:instrumentDelayEstimate(displayModel,detail,highlighted);
 const arrival=instrumentArrivalSample(displayModel,detail,highlighted);
 const arrivalHistory=useRef(new InstrumentArrivalObservation());
 const [observed,setObserved]=useState<{key:string;at:number;seconds:number}|null>(null);
 useEffect(()=>{
  const seconds=arrivalHistory.current.update(arrival);
  setObserved(arrival?.standing&&seconds!==null?{key:arrival.key,at:arrival.at,seconds}:null);
 },[arrival?.key,arrival?.at,arrival?.standing,arrival?.seconds]);
 const confirmed=arrival?.standing&&observed?.key===arrival.key&&observed.at===arrival.at?observed.seconds:null;
 const delaySeconds=confirmed??(estimate?.seconds||null);
 const delay=instrumentDelayLabel(delaySeconds,confirmed!==null);
 const delayText=confirmed===0?'Načas':delay.label;
 const isEstimate=delaySeconds!==null&&confirmed===null;
 const times={
  arrival:cabTime(stop?.arrival??null,standing?confirmed:estimate?.seconds??null,standing?'Potvrzeno podle polohy':'Odhad'),
  departure:cabTime(stop?.departure??null,estimate?Math.max(0,estimate.seconds):null,'Odhad')
 };
 const trackDistance=cabDistanceToStop(route,detail,stop,model.connection==='live');
 const straightDistance=fresh&&!standing&&stop?.name===model.next?model.distanceToFollowingStopM:null;
 const mapDistance=fresh&&!standing&&stop?.name===model.next?model.mapDistanceToFollowingStopM:undefined;
 const title=stop?.name??(standing&&model.current?model.current:'Další zastávka není známá');
 const media=vehicleInfo(train?.vehicles??[]);
 const [failedPhotos,setFailedPhotos]=useState<string[]>([]);
 const photo=[media.image,media.fallbackImage].find((item):item is string=>!!item&&!failedPhotos.includes(item));

 if(position)return <section className="v2-position" aria-label="Poloha sledovaného vlaku">
  {position}
  <footer>
   <div><span>{standing?'Ve stanici':'Příští zastávka'}</span><strong data-no-translate>{stop?.name??'—'}</strong></div>
   {(['arrival','departure'] as const).map(kind=><div key={kind} data-focus={highlighted===kind}>
    <span>{timeLabels[kind]}</span><strong>{times[kind].display}</strong>
   </div>)}
   <div><span>{isEstimate?'Odhad zpoždění':'Zpoždění'}</span><strong data-severity={delay.severity}>{delayText}</strong></div>
   <button onClick={onBack}>← Zpět na palubní PC</button>
  </footer>
 </section>;

 return <section className="v2-cab" data-theme={theme} data-motion={motion.key} data-animate={active&&fresh} aria-label="Palubní displej">
  <header className="v2-cab-header">
   <button aria-label="Změnit sledovaný vlak" onClick={onSelect}><TrainFront size={21}/><strong data-no-translate>{trainCategory(train??{name:null}).label} {model.trainNumber}</strong></button>
   <strong className="v2-cab-route" data-no-translate>{model.start??'—'} → {model.end??'—'}</strong>
   <span className="v2-cab-live" data-live={model.connection==='live'}>{model.connection==='demo'?'DEMO':fresh?'Živá data':'Zastaralé údaje'} <time data-no-translate>{clock}</time></span>
  </header>
  <div className="v2-cab-photo">
   {photo&&<img src={photo} alt="" onError={()=>setFailedPhotos(images=>[...images,photo])}/>}
   <span>{photo&&media.page?<a href={media.page} target="_blank" rel="noreferrer" title="Snímek ze hry · SimRail Wiki">{media.label} ↗</a>:photo?media.label:'Snímek vozidla není dostupný'}</span>
  </div>
  <div className="v2-cab-grid">
   <div className="v2-cab-speed">
    <strong><CabSpeedDigits value={!fresh||model.speedKmh===null?'—':String(Math.round(model.speedKmh))}/></strong><span>km/h</span>
    <p>{standing?'Ve stanici':trackDistance!==null?'Do zastávky '+distance(trackDistance)+' po trase':straightDistance!==null?'≈ '+distance(straightDistance)+' · vzdušně':mapDistance!==undefined?'≈ '+distance(mapDistance)+' · OSM':'Vzdálenost neznámá'}</p>
   </div>
   <div className="v2-cab-stop" data-standing={standing}>
    <div className="v2-cab-stop-heading">
     <div className="v2-cab-stop-title" key={title+standing}>
      <span>{standing?'VE STANICI':motion.key==='stopped'?'STOJÍ · POLOHA NEPOTVRZENA':trackDistance!==null&&trackDistance<=600?'BLÍŽÍME SE K ZASTÁVCE':'PŘÍŠTÍ ZASTÁVKA'}</span>
      <h2 data-no-translate>{title}</h2>
     </div>
     <p className="v2-cab-delay" data-severity={delay.severity}>{isEstimate&&<small>Odhad </small>}<strong>{delayText}</strong></p>
    </div>
    <dl className="v2-cab-times">
     {(['arrival','departure'] as const).map(kind=><div key={kind} data-focus={highlighted===kind}>
      <dt>{timeLabels[kind]}</dt>
      <dd>{times[kind].display}{times[kind].dayOffset!==0&&<sup>{times[kind].dayOffset>0?'+':''}{times[kind].dayOffset} d</sup>}</dd>
      <small>{times[kind].note}</small>
     </div>)}
    </dl>
   </div>
   <aside className="v2-cab-tools" aria-label="Ovládání palubního PC">{tools}</aside>
  </div>
  {weather}
  <div className="v2-cab-progress"><span data-no-translate>{model.previous??'Začátek trasy'}</span><i/><strong data-no-translate>{stop?.name??'—'}</strong></div>
  <footer className="v2-cab-session">{footer}</footer>
 </section>;
}
