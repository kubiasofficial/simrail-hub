
import {useEffect,useRef,useState} from 'react';
import {Users,UserRound,UserPlus,RefreshCw,Check,X,TrainFront,Copy} from 'lucide-react';
import type {DiscordProfile,DiscordSocialAction,DiscordSocialState} from '@/types/discordAccount';
import {SharedRidePlanner} from './SharedRidePlanner';
import './discordSocial.css';
import type {DiscordSocialTab as Tab} from '@/stores/discordIdentity';
const labels:Record<Tab,string>={members:'Komunita',friends:'Přátelé',group:'Skupina',rides:'Společná jízda'};
function Person({profile,children}:{profile:DiscordProfile;children?:React.ReactNode}){
 const [copyState,setCopyState]=useState('');
 const copy=async()=>{try{const r=await window.simrailHub!.call('discord:copy-id',profile.hubId);setCopyState(r.ok?'Hub ID zkopírováno.':'Kopírování se nezdařilo.');}catch{setCopyState('Kopírování se nezdařilo.');}};
 return <div className="hub-social-person"><div className="hub-social-avatar">{profile.avatar?<img src={profile.avatar} alt=""/>:<UserRound size={23}/>}</div><div className="hub-social-name"><strong data-no-translate>{profile.name}</strong><small className="hub-id-select" data-no-translate>{profile.hubId}</small>{copyState&&<small role="status">{copyState}</small>}</div><div className="hub-social-actions"><button type="button" title="Kopírovat Hub ID" aria-label="Kopírovat Hub ID" onClick={()=>void copy()}><Copy size={15}/></button>{children}</div></div>;
}
export function DiscordSocialPanel({self,members,refreshMembers,initialTab='members'}:{initialTab?:Tab;self:DiscordProfile;members:DiscordProfile[]|null;refreshMembers:()=>Promise<void>}){
 const [tab,setTab]=useState<Tab>(initialTab),[data,setData]=useState<DiscordSocialState|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[id,setId]=useState('');
 const requestId=useRef(0);const mounted=useRef(true);
 const foreground=useRef<number|null>(null),background=useRef<number|null>(null);
 const [syncError,setSyncError]=useState('');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;requestId.current++;foreground.current=null;background.current=null;};},[]);
 async function act(action:DiscordSocialAction,quiet=false){
  if(foreground.current!==null||quiet&&background.current!==null)return false;
  const n=++requestId.current;
  if(quiet)background.current=n;else{foreground.current=n;setBusy(true);setError('');}
  const report=quiet?setSyncError:setError;
  try{
   const r=await window.simrailHub!.call('discord:social',action);
   if(!mounted.current||n!==requestId.current)return false;
   if(r.ok){setData(r.data);setSyncError('');if(action.action==='request')setId('');return true;}else{report(r.error);return false;}
  }catch{if(mounted.current&&n===requestId.current)report('Komunitní služba je nedostupná.');return false;}
  finally{if(background.current===n)background.current=null;if(foreground.current===n){foreground.current=null;if(mounted.current)setBusy(false);}}
 }
 useEffect(()=>{
  void act({action:'state'});
  const refresh=()=>{if(document.visibilityState==='visible')void act({action:'state'},true);};
  const timer=setInterval(refresh,10000);
  document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);};
 },[self.hubId]);
 useEffect(()=>{setTab(initialTab);},[initialTab]);
 const group=data?.group,relations=data?.relations??[],friends=relations.filter(x=>x.status==='friend'),incoming=relations.filter(x=>x.status==='incoming'),outgoing=relations.filter(x=>x.status==='outgoing');
 const membersAccepted=group?.members.filter(x=>x.accepted)??[];
 const availableMembers=(members??[]).filter(m=>m.hubId!==self.hubId);
 const friendLabel=(m:DiscordProfile)=>{const status=relations.find(x=>x.hubId===m.hubId)?.status;return status==='friend'?'Přítel':status==='incoming'?'Žádost čeká':status==='outgoing'?'Odesláno':null};
 const tabButton=(t:Tab)=><button type="button" className={tab===t?'active':''} aria-pressed={tab===t} onClick={()=>setTab(t)} key={t}>{t==='rides'?<TrainFront size={15}/>:t==='friends'?<UserPlus size={15}/>:<Users size={15}/>} {labels[t]}{t==='friends'&&incoming.length>0&&<b className="hub-social-badge">{incoming.length}</b>}</button>;
 const refresh=async()=>{await act({action:'state'});await refreshMembers();};
 return <section className="hub-social" aria-label="Komunitní funkce Hubu">
 <div className="hub-social-header"><div><span className="eyebrow">SIMRAIL HUB • KOMUNITA</span><h3>Společně na trati</h3></div><button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Obnovit</button></div>
 <div className="hub-social-tabs">{(['members','friends','group','rides'] as const).map(tabButton)}</div>
 {(error||syncError)&&<p role="alert" className="hub-social-error">{error||syncError}</p>}
 {!data&&busy?<p role="status">Načítám komunitu…</p>:null}
 {tab==='members'&&<><p>Jen členové s ověřeným členstvím, kteří se připojili do komunity Hubu.</p>{members===null?<p>Načítám seznam…</p>:availableMembers.length===0?<p className="hub-social-empty">Zatím tu nikdo další není.</p>:availableMembers.map(m=><Person key={m.hubId} profile={m}>{friendLabel(m)?<span className="hub-social-pill">{friendLabel(m)}</span>:<button disabled={busy||!data} onClick={()=>void act({action:'request',hubId:m.hubId})}><UserPlus size={15}/> Přidat</button>}</Person>)}</>}
 {tab==='friends'&&<><form className="hub-social-add" onSubmit={e=>{e.preventDefault();void act({action:'request',hubId:id.trim().toUpperCase()});}}><label>Hub ID přítele<input value={id} onChange={e=>setId(e.target.value.toUpperCase())} placeholder="SRH-…" maxLength={24} autoComplete="off"/></label><button className="hub-social-primary" disabled={busy||!data||!/^SRH-[0-9A-F]{20}$/.test(id.trim())}><UserPlus size={16}/> Poslat žádost</button></form>
 <p>Oba musíte mít ověřené členství a připojenou komunitu. Přátelství vznikne až po potvrzení.</p>
 <h4>Čekající žádosti ({incoming.length})</h4>{incoming.length===0?<p className="hub-social-empty">Žádné nové žádosti.</p>:incoming.map(m=><Person key={m.hubId} profile={m}><button disabled={busy} onClick={()=>void act({action:'accept',hubId:m.hubId})}><Check size={15}/> Přijmout</button><button disabled={busy} onClick={()=>void act({action:'remove',hubId:m.hubId})}><X size={15}/> Odmítnout</button></Person>)}
 {outgoing.length>0&&<><h4>Odeslané žádosti</h4>{outgoing.map(m=><Person key={m.hubId} profile={m}><button disabled={busy} onClick={()=>void act({action:'remove',hubId:m.hubId})}>Zrušit</button></Person>)}</>}
 <h4>Moji přátelé ({friends.length})</h4>{friends.length===0?<p className="hub-social-empty">Přidej si první přátele z komunity.</p>:friends.map(m=><Person key={m.hubId} profile={m}><button disabled={busy} onClick={()=>void act({action:'remove',hubId:m.hubId})}>Odebrat</button></Person>)}</>}
 {tab==='group'&&<>{!group?<div className="hub-social-empty"><h4>Vytvoř skupinu strojvedoucích</h4><p>Až šest hráčů, jeden server. Pozvi přátele a naplánujte společnou jízdu.</p><button disabled={busy||!data} className="hub-social-primary" onClick={()=>void act({action:'group-create'})}><Users size={16}/> Vytvořit skupinu</button></div>:!group.accepted?<><h4>Pozvánka ke společné jízdě</h4>{group.owner?<Person profile={group.owner}/>:<p>Vedoucí skupiny není nyní dostupný.</p>}<div className="hub-social-actions"><button disabled={busy||!group.owner} onClick={()=>void act({action:'group-accept'})}>Přijmout pozvánku</button><button disabled={busy} onClick={()=>void act({action:'group-leave'})}>Odmítnout</button></div></>:<><h4>Moje skupina · {membersAccepted.length}/6 aktivně ověřených</h4><p>{group.own?'Jsi vedoucí skupiny.':'Pozvánky spravuje vedoucí skupiny.'}</p>{group.members.map(m=><Person key={m.hubId} profile={m}><span className="hub-social-pill">{m.hubId===self.hubId?'Ty':m.accepted?'Připojen':'Čeká na potvrzení'}</span>{group.own&&m.hubId!==self.hubId&&<button disabled={busy} onClick={()=>void act({action:'group-kick',hubId:m.hubId})}>Odebrat</button>}</Person>)}
 {group.own&&<><h4>Pozvat přítele</h4>{friends.filter(m=>!group.members.some(g=>g.hubId===m.hubId)).length===0?<p className="hub-social-empty">Žádní další dostupní přátelé.</p>:friends.filter(m=>!group.members.some(g=>g.hubId===m.hubId)).map(m=><Person key={m.hubId} profile={m}><button disabled={busy||group.members.length>=6} onClick={()=>void act({action:'group-invite',hubId:m.hubId})}>Pozvat</button></Person>)}</>}
 <div className="hub-social-actions"><button className="hub-social-primary" disabled={membersAccepted.length<2} onClick={()=>setTab('rides')}>{group.proposal?'Zobrazit návrh jízdy':'Najít společnou jízdu'}</button><button disabled={busy} onClick={()=>void act({action:'group-leave'})}>{group.own?'Rozpustit skupinu':'Opustit skupinu'}</button></div></>}</>}
 {tab==='rides'&&<>{!group?.accepted||membersAccepted.length<2?<div className="hub-social-empty"><p>Pro plánování nejprve vytvoř skupinu s alespoň dvěma ověřenými strojvedoucími.</p><button onClick={()=>setTab('group')}>Otevřít skupinu</button></div>:<><h4>Společný návrh skupiny</h4>{group.proposal?<div className="hub-social-empty"><strong>{group.proposal.server.toUpperCase()} · {group.proposal.station}</strong><p>Herní čas dle jízdního řádu: {new Date(group.proposal.at).toISOString().slice(0,16).replace('T',' ')}</p><p>Vlaky: {group.proposal.trainNumbers.join(' · ')}</p><p>Návrh vedoucího, ne rezervace. Dostupnost ověřte před nástupem.</p>{group.own&&<button disabled={busy} onClick={()=>void act({action:'group-plan-clear'})}>Zrušit návrh</button>}</div>:<p>Zatím nebyl sdílen žádný návrh. Vedoucí ho může vybrat z výsledků.</p>}<SharedRidePlanner memberCount={membersAccepted.length} onChoose={group.own?async plan=>{if(!await act({action:'group-plan',plan}))throw Error('Návrh nebyl uložen.');}:undefined}/></>}</>}
 </section>;
}
