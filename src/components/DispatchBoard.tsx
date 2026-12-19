import {useEffect,useState} from 'react';
import {CategoryGuideButton} from '@/components/CategoryGuideButton';
import type {StationBoardSnapshot,StationCall} from '@/types/stationBoard';
import type {StationCoord,Train} from '@/types/trains';
import {observeStation,type StationMotion} from '@/services/stationMotion';
import {boardOffset} from '@/services/stationBoard';
import {parseSod} from '@/adapters/trainsApi';

const directions=[
 {time:'arrival',neighbor:'previous',title:'Příjezdy',neighborLabel:'Přijíždí z',terminalLabel:'Výchozí',terminal:'first'},
 {time:'departure',neighbor:'next',title:'Odjezdy',neighborLabel:'Pokračuje do',terminalLabel:'Konečná',terminal:'last'},
] as const;

function scheduledRows(rows:StationCall[],field:'arrival'|'departure',now:number|null){
 return rows.flatMap(row=>{
  const time=parseSod(row[field]);
  return time===null||field==='departure'&&row.kind==='pass'?[]:[{row,sort:boardOffset(time,now)}];
 }).sort((a,b)=>a.sort-b.sort).slice(0,20).map(({row})=>row);
}
const types={
 passenger:{label:'PH',hint:'PH – zastávka pro cestující'},
 technical:{label:'PT',hint:'PT – technické zastavení'},
 pass:{label:'Průjezd',hint:'Plánovaný čas průjezdu'}
};

function plannedLocation(row:StationCall){
 if(row.kind!=='passenger'&&row.kind!=='technical')return [];
 return [row.track&&'Kolej '+row.track,row.platform&&'Nást. '+row.platform].filter(Boolean);
}

export function DispatchBoard({name,server,active,trains,highlight,onTrain,station,liveAt,motionEnabled}:{
 name?:string;server:string|null;active:boolean;trains:Train[];highlight:string|null;onTrain:(train:Train)=>void;station:StationCoord|null;liveAt:number;motionEnabled:boolean;
}){
 const [result,setResult]=useState<{key:string;data:StationBoardSnapshot|null;error:string}|null>(null);
 const key=server&&name?server+':'+name:'';
 useEffect(()=>{
  if(!active||!name||!server)return;
  let alive=true,busy=false;
  async function load(){
   if(busy||!name||!server)return;
   busy=true;
   try{
    const reply=await window.simrailHub!.call('stations:display',server,name,true);
    if(alive)setResult(previous=>({key,data:reply.ok?reply.data:previous?.key===key?previous.data:null,error:reply.ok?'':reply.error}));
   }catch(error){
    if(alive)setResult(previous=>({key,data:previous?.key===key?previous.data:null,error:String(error)}));
   }finally{busy=false;}
  }
  void load();
  const id=setInterval(load,15000);
  return()=>{alive=false;clearInterval(id);};
 },[key,name,server,active]);

 const current=result?.key===key?result:null;
 const snapshot=current?.data;
 const calls=snapshot?.calls;
 const [motion,setMotion]=useState<Record<string,StationMotion>>({});
 const liveMatch=(row:StationCall)=>trains.find(item=>item.number===row.liveNumber&&item.serverCode.toLowerCase()===server?.toLowerCase()&&(!row.runId||row.runId===item.runId));
 useEffect(()=>{
  if(!motionEnabled||!station||!calls||!liveAt)return;
  const candidates=calls.flatMap(row=>{const train=liveMatch(row);return train?[{row,train}]:[]});
  const runCounts=new Map<string,number>();
  for(const {train} of candidates)runCounts.set(train.id,(runCounts.get(train.id)??0)+1);
  setMotion(old=>{
   let next=old;
   for(const {row,train} of candidates){
    if(runCounts.get(train.id)!==1)continue;
    const sampled=observeStation(old[row.id],station,train,liveAt,row.kind);
    if(sampled&&sampled!==old[row.id]){if(next===old)next={...old};next[row.id]=sampled;}
   }
   return next;
  });
 },[calls,liveAt,motionEnabled,server,station,trains]);
 const phaseLabels={approaching:'Přijíždí',atStation:'Ve stanici',departing:'Odjíždí'} as const;
 return <section className="dispatch-timetable" aria-label="Jízdní řád stanice">
  {!name&&<p>Vyber stanici na mapě nebo v hledání.</p>}
  {name&&!active&&!current&&<p>Jízdní řád stanice není dostupný.</p>}
  {name&&active&&!current&&<p role="status">Načítám jízdní řád stanice…</p>}
  {(current?.error||current?.data?.stale)&&<p role="status">Jízdní řád není aktuální. {current?.error}</p>}
  {snapshot&&calls&&<>
   <p className="dispatch-planned-label" id="dispatch-planned-label">Plánované údaje</p>
   <div className="dispatch-tables">
    {directions.map(direction=>{
     const columns=['Čas','Vlak',direction.neighborLabel,'Kolej / nást.','Typ'];
     const scheduled=scheduledRows(calls.filter(row=>motion[row.id]?.phase!=='left'||!!liveMatch(row)&&motion[row.id].identity!==server+':'+liveMatch(row)?.id+':'+(liveMatch(row)?.runId??'')),direction.time,snapshot.serverSod);
     return <table key={direction.time} aria-describedby="dispatch-planned-label">
      <caption>{direction.title}</caption>
      <thead><tr>{columns.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>
       {scheduled.map(row=>{
        const train=liveMatch(row);
        const phase=motionEnabled&&train?motion[row.id]?.phase:null;
        const type=row.kind&&types[row.kind];
        const location=plannedLocation(row);
        return <tr key={row.id} data-phase={phase??undefined} data-selected={!!train&&train.number===highlight} onClick={train?()=>onTrain(train):undefined}>
         <td className="dispatch-board-time">{row[direction.time]}</td>
         <th scope="row"><span className="dispatch-train">
          {train?<button aria-label={'Zvýraznit vlak '+row.number} onClick={event=>{event.stopPropagation();onTrain(train);}}>{row.number}</button>:row.number}
          {row.category&&<span onClick={event=>event.stopPropagation()}><CategoryGuideButton value={row.category}/></span>}
         </span>{phase&&phase!=='left'&&<small className="dispatch-live-badge"><i aria-hidden="true"/>{phaseLabels[phase]}</small>}</th>
         <td data-no-translate={!row[direction.terminal]||undefined}>{row[direction.terminal]?direction.terminalLabel:row[direction.neighbor]??'—'}</td>
         <td>{location.length?location.map((part,index)=><span className="dispatch-board-location" key={part}>{index>0&&' · '}{part}</span>):'—'}</td>
         <td>{type?<span className="dispatch-stop-type" tabIndex={0} aria-label={type.hint}>{type.label}<span className="dispatch-stop-hint" aria-hidden="true">{type.hint}</span></span>:'—'}</td>
        </tr>;
       })}
       {scheduled.length===0&&<tr><td colSpan={columns.length}>Žádné spoje pro tuto stanici.</td></tr>}
      </tbody>
     </table>;
    })}
   </div>
  </>}
 </section>;
}
