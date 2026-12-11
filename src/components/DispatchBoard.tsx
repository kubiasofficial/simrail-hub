import {useEffect,useState} from 'react';
import {CategoryGuideButton} from '@/components/CategoryGuideButton';
import type {StationBoardSnapshot,StationCall} from '@/types/stationBoard';
import type {Train} from '@/types/trains';

const columns=['Vlak','Přijíždí z','Příjezd','Typ','Kolej / nástupiště (plán)','Odjezd','Pokračuje do'];
const types={
 passenger:{label:'PH',hint:'PH – zastávka pro cestující'},
 technical:{label:'PT',hint:'PT – technické zastavení'},
 pass:{label:'Průjezd',hint:'Plánovaný čas průjezdu'}
};

function plannedLocation(row:StationCall){
 if(row.kind!=='passenger'&&row.kind!=='technical')return '—';
 return [row.track&&'Kolej '+row.track,row.platform&&'Nást. '+row.platform].filter(Boolean).join(' · ')||'—';
}

export function DispatchBoard({name,server,active,trains,highlight,onTrain}:{
 name?:string;server:string|null;active:boolean;trains:Train[];highlight:string|null;onTrain:(train:Train)=>void;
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
 const calls=current?.data?.calls;
 return <section className="dispatch-timetable" aria-label="Jízdní řád stanice">
  {!name&&<p>Vyber stanici na mapě nebo v hledání.</p>}
  {name&&!active&&!current&&<p>Jízdní řád stanice není dostupný.</p>}
  {name&&active&&!current&&<p role="status">Načítám jízdní řád stanice…</p>}
  {(current?.error||current?.data?.stale)&&<p role="status">Jízdní řád není aktuální. {current?.error}</p>}
  {calls&&<div className="dispatch-table-scroll"><table>
   <caption>Jízdní řád stanice · plánované časy</caption>
   <thead><tr>{columns.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
   <tbody>{calls.length===0&&<tr><td colSpan={columns.length}>Žádné plánované spoje.</td></tr>}
    {calls.map(row=>{
     const train=trains.find(item=>item.number===row.liveNumber&&(!row.runId||row.runId===item.runId));
     const type=row.kind&&types[row.kind];
     return <tr key={row.id} data-selected={!!train&&train.number===highlight} onClick={train?()=>onTrain(train):undefined}>
      <th scope="row"><span className="dispatch-train">
       {train?<button aria-label={'Zvýraznit vlak '+row.number} onClick={event=>{event.stopPropagation();onTrain(train);}}>{row.number}</button>:row.number}
       {row.category&&<span onClick={event=>event.stopPropagation()}><CategoryGuideButton value={row.category}/></span>}
      </span></th>
      <td data-no-translate>{row.first?'Výchozí':row.previous??'—'}</td>
      <td>{row.arrival??'—'}</td>
      <td>{type?<span className="dispatch-stop-type" tabIndex={0} aria-label={type.hint}>{type.label}<span className="dispatch-stop-hint" aria-hidden="true">{type.hint}</span></span>:'—'}</td>
      <td>{plannedLocation(row)}</td>
      <td>{row.departure??'—'}</td>
      <td data-no-translate>{row.last?'Konečná':row.next??'—'}</td>
     </tr>;
    })}
   </tbody>
  </table></div>}
 </section>;
}
