import {useEffect,useState} from 'react';
import {AppDialog} from './AppDialog';
import {useDriving} from '@/stores/driving';

export function DispatchStationDuty({station,server}:{station:string|null;server:string|null}){
 const status=useDriving(s=>s.data),accept=useDriving(s=>s.accept);
 const duty=status?.duty;
 const startedAt=duty?.startedAt;
 const [dialog,setDialog]=useState<{end:boolean;id:string;station:string;server:string}|null>(null);
 const [nickname,setNickname]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now);
 useEffect(()=>{if(startedAt===undefined)return;const tick=()=>setNow(Date.now());tick();const id=setInterval(tick,1000);return()=>clearInterval(id);},[startedAt]);
 const elapsed=duty?Math.max(0,Math.floor((now-duty.startedAt)/1000)):0;
 const duration=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(n=>String(n).padStart(2,'0')).join(':');
 const ownStation=duty?.station===station&&duty?.server===server;
 function open(){
  setError('');setNickname(status?.nickname??'');
  if(duty)setDialog({id:duty.id,end:true,station:duty.station,server:duty.server});
  else if(station&&server)setDialog({id:crypto.randomUUID(),end:false,station,server});
 }
 async function confirm(){
  if(!dialog||busy)return;
  setBusy(true);setError('');
  try{
   const result=dialog.end?await window.simrailHub!.call('duty:end',dialog.id):await window.simrailHub!.call('duty:start',{id:dialog.id,nickname,station:dialog.station,server:dialog.server});
   if(!result.ok)throw Error(result.error);
   const previous=useDriving.getState().data;
   accept({ok:true,data:{...result.data,dryRun:previous?.dryRun,connection:previous?.connection}});
   setDialog(null);
  }
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <>
  <div className="dispatch-duty"><strong>{duty?'Ve službě · '+duration:'Mimo službu'}</strong>{duty&&!ownStation&&<small data-no-translate>{duty.station} · {duty.server.toUpperCase()}</small>}<button className="secondary-action" aria-haspopup="dialog" disabled={!status||!duty&&(!station||!server)} onClick={open}>{duty?'Ukončit službu':'Nastoupit do služby'}</button></div>
  {dialog&&<AppDialog title={dialog.end?'Ukončit službu':'Nastoupit do služby'} close={()=>{if(!busy)setDialog(null);}} className="driving-dialog"><form onSubmit={e=>{e.preventDefault();void confirm();}}>
   <p>{dialog.station} · {dialog.server.toUpperCase()}</p>
   {!dialog.end&&<label className="drive-field">Přezdívka výpravčího<input autoFocus required maxLength={80} value={nickname} onChange={e=>setNickname(e.target.value)}/></label>}
   <p>Služba se uloží místně. Evidence v Hubu nemění tvoji roli ve hře.</p>
   <p>{status?.dryRun?'Oznámení se ověří nanečisto.':'Při ověřeném propojení s Discordem potvrzení odešle '+(dialog.end?'konec':'začátek')+' služby.'}</p>
   {error&&<p role="alert">{error}</p>}
   <div className="drive-dialog-actions"><button type="button" disabled={busy} onClick={()=>setDialog(null)}>Zrušit</button><button className="primary" disabled={busy}>{dialog.end?'Potvrdit konec služby':'Potvrdit nástup'}</button></div>
  </form></AppDialog>}
 </>;
}
