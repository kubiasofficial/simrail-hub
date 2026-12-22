import {useEffect,useState} from 'react';
import {AppDialog} from './AppDialog';
import {TrainFront} from 'lucide-react';
import {timetableVehicleImage} from '@/data/wikiMedia';
import type {SpawnSnapshot} from '@/services/spawnList';
import type {Train} from '@/types/trains';
function SpawnVehicle({vehicle}:{vehicle:string}){
 const image=timetableVehicleImage(vehicle),[failed,setFailed]=useState(false);
 return <span className="spawn-vehicle-bubble" title={image&&!failed?'Ilustrační snímek typu vozidla':'Fotografie typu není dostupná'}>{image&&!failed?<img src={image} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<TrainFront size={21} aria-hidden="true"/>}</span>;
}
export function SpawnListDialog({server,now,trains,liveFresh,close}:{server:string;now:number;trains:readonly Train[];liveFresh:boolean;close:()=>void}){
 const [snapshot,setSnapshot]=useState<SpawnSnapshot|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let alive=true,busy=false;const load=async()=>{if(busy)return;busy=true;try{const r=await window.simrailHub!.call('trains:spawns',server);if(!alive)return;if(r.ok){setSnapshot(r.data);setError('');}else setError(r.error);}catch{if(alive)setError('Seznam se nepodařilo načíst.');}finally{busy=false;}};void load();const id=setInterval(load,30000);return()=>{alive=false;clearInterval(id);};},[server,refresh]);
 const elapsed=snapshot?Math.max(0,now-snapshot.checkedAt):0,fresh=!!snapshot&&!error&&elapsed<45000;
 const clock=snapshot?snapshot.serverEpoch+elapsed:null;
 const liveIds=new Set(liveFresh?trains.filter(t=>t.serverCode===server&&!!t.runId).map(t=>t.runId):[]);
 const isLive=(r:SpawnSnapshot['rows'][number])=>!!r.runId&&liveIds.has(r.runId);
 const rows=(snapshot?.rows.filter(r=>clock!==null&&r.plannedAt>=clock-120000&&r.plannedAt<=clock+3600000)??[]).sort((a,b)=>Number(isLive(a))-Number(isLive(b))||Number(a.plannedAt<(clock??0))-Number(b.plannedAt<(clock??0))||a.plannedAt-b.plannedAt);
 const format=(ms:number)=>new Date(ms).toISOString().slice(11,19);
 const countdown=(ms:number)=>{const s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
 return <AppDialog title={'Spawn list · '+server.toUpperCase()} close={close} className="spawn-list-dialog">
 <div className="spawn-list-head"><div><b>Dalších 60 minut</b><small>Plánované starty a vjezdy podle jízdního řádu</small></div><div><small>Herní čas</small><strong>{fresh&&clock!==null?format(clock):'—'}</strong></div><button className="secondary-action" onClick={()=>setRefresh(x=>x+1)}>Obnovit</button></div>
 {error&&<p role="status">{error}</p>}{snapshot&&!fresh&&<p role="status">Zastaralé údaje · odpočet pozastaven</p>}
 {!snapshot&&!error?<p role="status">Načítám jízdní řád a čas serveru…</p>:<div className="spawn-list-rows"><table><thead><tr><th>Vlak</th><th>Start / vjezd</th><th>Cíl</th><th>Čas</th><th>Za</th></tr></thead><tbody>{rows.map(r=>{const live=isLive(r);const delta=clock===null?null:r.plannedAt-clock;return <tr key={r.runId??r.number+':'+r.plannedAt}><td><div className="spawn-vehicle-cell"><SpawnVehicle key={r.vehicle} vehicle={r.vehicle}/><div><b>{r.category} {r.number}</b><small>{r.vehicle}</small></div></div></td><td>{r.entry}<small>{r.estimated?'První známý bod (odhad)':'Plánovaný start'}</small></td><td>{r.destination??'—'}</td><td>{format(r.plannedAt).slice(0,5)}</td><td>{live?<strong className="spawn-live">Na serveru</strong>:fresh&&delta!==null?<strong className={delta<0?'spawn-wait':''}>{delta<0?'Nepotvrzeno':countdown(delta)}</strong>:'—'}</td></tr>;})}</tbody></table>{!rows.length&&<p>V tomto časovém okně nemáme potvrzené body jízdního řádu.</p>}</div>}
 <p className="spawn-list-note">Přesný okamžik spawnu API neuvádí. Vlak se může objevit dřív nebo později; zelený stav je potvrzený aktuální polohou. Vjezdy jsou odhad podle první známé stanice na serveru.</p></AppDialog>
}
