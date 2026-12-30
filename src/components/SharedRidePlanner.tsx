import {useEffect,useRef,useState} from 'react';
import {CalendarClock,MapPin,Search,TrainFront,Users,Package,ArrowRight,Clock3,CheckCircle2} from 'lucide-react';
import {useServers} from '@/stores/servers';
import {useSelection} from '@/stores/selection';
import {matchSharedRides,rideCandidates,rideInput,MAX_RIDE_CANDIDATES,RIDE_HORIZON_MINUTES,RIDE_WINDOW_MINUTES,type RideMatch,type RideInput,type RideFilter,rideTransport,proposalPoint} from '@/services/sharedRidePlanner';
import {scheduledEpoch} from '@/services/spawnList';
import type {Timetable,TimetablePoint} from '@/types/trains';
import './sharedRidePlanner.css';

const clock=(epoch:number|null)=>epoch===null?'—':new Date(epoch).toISOString().slice(11,16);
const date=(epoch:number|null)=>epoch===null?'':new Date(epoch).toISOString().slice(0,10).split('-').reverse().join('.');
type SearchResult={filter:RideFilter;matches:RideMatch[];checked:number;candidates:number;failed:number;serverNow:number;checkedAt:number;server:string};
export interface SharedRideChoice {server:string;station:string;at:number;trainNumbers:string[]}
const relationLabel={opposite:'Protisměr podle jízdního řádu',connection:'Navazující trasa podle jízdního řádu',meeting:'Společný bod trasy'} as const;
const transportLabels={passenger:'Osobní doprava',freight:'Nákladní doprava',service:'Služební vlak',unknown:'Typ neznámý',all:'Bez omezení',mixed:'Kombinovaná doprava'} as const;
const filterChoices=[{value:'passenger',label:'Pouze osobní',icon:TrainFront},{value:'freight',label:'Pouze nákladní',icon:Package},{value:'mixed',label:'Kombinovaná',icon:Users}] as const;


/** Local, read-only planning with SimRail's existing IPC; no trip or telemetry is transmitted. */
export function SharedRidePlanner({memberCount,onChoose}:{memberCount:number;onChoose?:(choice:SharedRideChoice)=>void|Promise<void>}){
 const snapshot=useServers(s=>s.snapshot),serverError=useServers(s=>s.error),serverLoading=useServers(s=>s.loading),refreshServers=useServers(s=>s.refresh);
 const preferred=useSelection(s=>s.server);
 const [server,setServer]=useState(preferred??'');
 const [filter,setFilter]=useState<RideFilter>('mixed');
 const [working,setWorking]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[result,setResult]=useState<SearchResult|null>(null);
 const generation=useRef(0);
 const [choosing,setChoosing]=useState(false),[chosen,setChosen]=useState('');
 const servers=(snapshot?.servers??[]).filter(s=>s.active&&s.reportedActive!==null);
 const eligible=Number.isInteger(memberCount)&&memberCount>=2&&memberCount<=6;
 useEffect(()=>{if(!snapshot||Date.now()-snapshot.fetchedAt>90_000)void refreshServers(false);return()=>{generation.current++;};},[]);
 useEffect(()=>{if(servers.length&&!servers.some(s=>s.code===server))setServer(servers.some(s=>s.code===preferred)?preferred!:servers[0].code);},[snapshot,preferred,server]);
 useEffect(()=>{generation.current++;setWorking(false);setProgress('');setError('');setResult(null);setChosen('');},[server,memberCount,filter]);
 async function search(){
  if(!server||!eligible||working)return;
  const g=++generation.current,api=window.simrailHub,chosen=server;
  const current=()=>generation.current===g;
  setWorking(true);setError('');setResult(null);setChosen('');setProgress('Načítám server a plánované starty…');
  try{
   if(!api)throw Error('Plánovač je dostupný v aplikaci.');
   const [spawns,trains,stationList]=await Promise.all([api.call('trains:spawns',chosen),api.call('trains:list',chosen),api.call('stations:list',chosen)]);
   if(!current())return;
   if(!spawns.ok||!trains.ok||!stationList.ok)throw Error('Server neposkytl aktuální údaje o vlacích, stanicích nebo jízdních řádech. Zkus vyhledat znovu.');
   if(spawns.data.serverCode!==chosen||trains.data.serverCode!==chosen||!Number.isFinite(spawns.data.serverEpoch)||Date.now()-spawns.data.checkedAt>90_000||Date.now()-trains.data.fetchedAt>90_000)throw Error('Data serveru jsou zastaralá. Obnov vyhledávání.');
   const candidates=rideCandidates(chosen,spawns.data.rows,trains.data.trains,MAX_RIDE_CANDIDATES,filter);
   let checked=0,failed=0,next=0;
   const inputs:RideInput[]=[];
   const worker=async()=>{
    while(current()){
     const index=next++;if(index>=candidates.length)break;
     const c=candidates[index];
     try{
      const detail=await api.call('trains:detail',chosen,c.number);
      if(!current())return;
      const input=detail.ok?rideInput(chosen,c,detail.data,Date.now()):null;
      if(input)inputs.push(input);else failed++;
     }catch{failed++;}
     checked++;
     if(current())setProgress('Ověřuji jízdní řády: '+checked+' / '+candidates.length);
    }
   };
   await Promise.all(Array.from({length:Math.min(3,candidates.length)},worker));
   if(!current())return;
   const searchedAt=Date.now(),serverNow=spawns.data.serverEpoch+(searchedAt-spawns.data.checkedAt);
   const matches=matchSharedRides(inputs,stationList.data,serverNow,memberCount,6,filter);
   setResult({filter,matches,checked,candidates:candidates.length,failed,serverNow,checkedAt:searchedAt,server:chosen});
  }catch(e){if(current())setError((e as Error).message||'Vyhledávání se nepodařilo.');}
  finally{if(current()){setWorking(false);setProgress('');}}
 }
 async function choose(m:RideMatch){
  if(!onChoose||!result||choosing||!eligible||result.server!==server||result.filter!==filter||m.calls.length!==memberCount)return;
  if(Date.now()-result.checkedAt>120_000){setError('Výsledek je starší než dvě minuty. Obnov vyhledávání před návrhem skupině.');return;}
  const trainNumbers=m.calls.map(c=>c.number);
  if(new Set(trainNumbers).size!==memberCount)return;
  setChoosing(true);setError('');
  try{await onChoose({server:result.server,station:m.station,at:m.at,trainNumbers});setChosen(m.station+m.at+trainNumbers.join(','));}
  catch(e){setError((e as Error).message||'Skupinový návrh se nepodařilo uložit.');}
  finally{setChoosing(false);}
 }
 return <section className="shared-ride-planner" aria-label="Společné jízdy">
  <div className="shared-ride-heading"><MapPin size={20}/><div><h3>Společné jízdy</h3><span><Users size={14}/> {memberCount} {memberCount===1?'člen':memberCount<=4?'členové':'členů'} ve skupině</span></div></div>
  <p>Najdi různé vlaky pro celou skupinu na jednom serveru, které mají v jízdním řádu společnou stanici v rozmezí {RIDE_WINDOW_MINUTES} minut.</p>
  {!eligible?<p role="status">Pro vyhledávání jsou potřeba 2–6 členů skupiny.</p>:<>
   <fieldset className="shared-ride-filters"><legend>Typ dopravy</legend>{filterChoices.map(({value,label,icon:Icon})=><button type="button" key={value} className={filter===value?'selected':''} aria-pressed={filter===value} disabled={working} onClick={()=>setFilter(value)}><Icon size={20}/><span>{label}</span>{filter===value&&<CheckCircle2 size={15}/>}</button>)}</fieldset>
   {filter==='passenger'?<p className="shared-ride-note">Priorita: MPE / ECE / TLK, potom EIJ, nakonec ostatní osobní vlaky.</p>:filter==='mixed'?<p className="shared-ride-note">Alespoň jeden osobní a jeden nákladní vlak v každém návrhu.</p>:null}
   <div className="shared-ride-controls">
    <label>Server<select value={server} disabled={working} onChange={e=>setServer(e.target.value)} aria-label="Server společné jízdy">{!servers.length&&<option value="">Žádný ověřený aktivní server</option>}{servers.map(s=><option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</select></label>
    <button className="secondary-action" onClick={()=>void search()} disabled={!server||working||!servers.some(s=>s.code===server)}><Search size={16}/> {working?'Hledám…':'Najít jízdy'}</button>
   </div>
   {serverError&&<div role="status"><p>Seznam serverů se nepodařilo obnovit.</p><button disabled={serverLoading||working} onClick={()=>void refreshServers(true)}>Obnovit servery</button></div>}
   {progress&&<p role="status" aria-live="polite">{progress}</p>}
   {error&&<p className="shared-ride-error" role="alert">{error}</p>}
   {result&&<div aria-live="polite" className="shared-ride-results">
    <p className="shared-ride-note"><CalendarClock size={15}/> Herní čas při vyhledání: {clock(result.serverNow)} · {date(result.serverNow)} · {result.server} • {transportLabels[result.filter]}. Zkontrolováno {result.checked} kandidátů{result.failed>0?'; '+result.failed+' bez spolehlivého jízdního řádu':''}.</p>
    {!result.matches.length?<p>Nenalezena ověřitelná společná jízda v prohledané části nabídky. Zkus jiný server, jiný typ dopravy nebo menší skupinu; nejde o úplný seznam všech vlaků.</p>:result.matches.map((m,i)=><article key={m.station+m.at+m.calls.map(c=>c.number).join(',')} className="shared-ride-card">
     <header className="shared-ride-match"><div><span className="shared-ride-rank">NÁVRH {i+1} • {m.calls.length} {m.calls.length<=4?'vlaky':'vlaků'}</span><strong><MapPin size={18}/>{m.station}</strong><span className="shared-ride-relation">{relationLabel[m.relation]}</span></div><div className="shared-ride-time"><span>Plánované setkání</span><b><Clock3 size={17}/>{clock(m.at)}{m.endAt!==m.at?' – '+clock(m.endAt):''}</b><small>{date(m.at)}{date(m.endAt)!==date(m.at)?' – '+date(m.endAt):''} • {m.gapMinutes?'Rozdíl '+m.gapMinutes+' min':'Stejný čas'}</small></div></header>
     <div className="shared-ride-trains">{m.calls.map(c=>{const kind=rideTransport(c.category),Icon=kind==='freight'?Package:TrainFront;return <div key={c.number} className="shared-ride-train">
      <Icon size={22}/><div><div className="shared-ride-train-id"><strong>{c.category?c.category+' ':''}{c.number}</strong><span className={'shared-ride-kind '+kind}>{transportLabels[kind]}</span></div><span className="shared-ride-route">{c.origin??'-'} <ArrowRight size={13}/> {c.destination??'-'}</span><div className="shared-ride-train-times">{c.passThrough?<span><small>Průjezd</small><b>{clock(c.arrival??c.departure)}</b></span>:<><span><small>Příjezd</small><b>{clock(c.arrival)}</b></span><span><small>Odjezd</small><b>{clock(c.departure)}</b></span></>}</div>{c.entryAt!==null&&c.entry&&<small>Plánovaný vstup: {clock(c.entryAt)} • {c.entry}</small>}</div>
      <span className={c.source==='ai'?'shared-ride-badge ai':'shared-ride-badge'}>{c.source==='ai'?'AI při kontrole':'Plánovaný start'}</span>
     </div>})}</div>
     {onChoose&&<button type="button" className="secondary-action" disabled={choosing||chosen===m.station+m.at+m.calls.map(c=>c.number).join(',')} onClick={()=>void choose(m)}>{chosen===m.station+m.at+m.calls.map(c=>c.number).join(',')?'Skupině navrženo':'Navrhnout skupině'}</button>}
    </article>)}
    <p className="shared-ride-note">Prohledáváme nejvýše {MAX_RIDE_CANDIDATES} vlaků a dalších {RIDE_HORIZON_MINUTES} minut herního času. Časy jsou plánované, skutečná poloha, zpoždění, možnost převzetí i požadavky na DLC se mohou změnit. Hub vlaky nerezervuje ani neověřuje vlastnictví DLC. U skupin označuje směr pouze pro podloženou dvojici vlaků.</p>
    <p className="shared-ride-note">Kontrola dostupnosti: {new Date(result.checkedAt).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})} místního času. Před nástupem výsledek obnov.</p>
   </div>}
  </>}
 </section>;
}

/** Old proposals still work. Read the current timetable locally, never change the
 * stored plan or display guessed times when a train/occurrence is missing. */
export function SharedRideProposalCard({proposal,onClear,busy}:{proposal:SharedRideChoice;onClear?:()=>void;busy:boolean}){
 const key=JSON.stringify([proposal.server,proposal.station,proposal.at,...proposal.trainNumbers]);
 const [details,setDetails]=useState<{key:string;rows:{number:string;t:Timetable|null;p:TimetablePoint|null}[]}|null>(null);
 useEffect(()=>{let active=true;const query=async()=>{
  const rows=await Promise.all(proposal.trainNumbers.map(async number=>{
   try{const r=await window.simrailHub!.call('trains:detail',proposal.server,number);const t=r.ok?r.data.timetable:null;const p=proposalPoint(t,number,proposal.station,proposal.at);return {number,t:p?t:null,p};}catch{return {number,t:null,p:null};}
  }));if(active)setDetails({key,rows});
 };void query();return()=>{active=false;};},[key]);
 const rows=details?.key===key?details.rows:null;
 return <article className="shared-ride-card shared-ride-proposal"><header className="shared-ride-match"><div><span className="shared-ride-rank">NÁVRH SKUPINY • {proposal.server.toUpperCase()}</span><strong><MapPin size={18}/>{proposal.station}</strong><span>Vlaky: {proposal.trainNumbers.join(' • ')}</span></div><div className="shared-ride-time"><span>Plánované setkání od</span><b><Clock3 size={17}/>{clock(proposal.at)}</b><small>{date(proposal.at)} • Herní čas</small></div></header>
 {!rows?<p role="status">Načítám jízdní řády návrhu…</p>:<div className="shared-ride-trains">{rows.map(({number,t,p})=>{const kind=rideTransport(t?.category),Icon=kind==='freight'?Package:TrainFront;return <div key={number} className="shared-ride-train"><Icon size={20}/><div><div className="shared-ride-train-id"><strong>{t?.category?t.category+' ':''}{number}</strong>{t&&<span className={'shared-ride-kind '+kind}>{transportLabels[kind]}</span>}</div>{t&&p?<><span className="shared-ride-route">{t.startStation??'-'} <ArrowRight size={13}/> {t.endStation??'-'}</span><div className="shared-ride-train-times">{p.isStop===false?<span><small>Průjezd</small><b>{clock(scheduledEpoch(p.arrival??p.departure))}</b></span>:<><span><small>Příjezd</small><b>{clock(scheduledEpoch(p.arrival))}</b></span><span><small>Odjezd</small><b>{clock(scheduledEpoch(p.departure))}</b></span></>}</div></>:<small>Jízdní řád tohoto návrhu není nyní potvrzen.</small>}</div></div>})}</div>}
 <p className="shared-ride-note">Návrh vedoucího, ne rezervace. Časy dle jízdního řádu, dostupnost ověřte před nástupem.</p>{onClear&&<button disabled={busy} onClick={onClear}>Zrušit návrh</button>}</article>;
}
