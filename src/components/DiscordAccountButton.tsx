import {useEffect,useState} from 'react';
import {LogIn,LogOut,UserRound,Copy,Users,ShieldCheck,RefreshCw} from 'lucide-react';
import {AppDialog} from './AppDialog';
import {useDiscordIdentity} from '@/stores/discordIdentity';
import type {DiscordProfile} from '@/types/discordAccount';
export function DiscordAccountButton(){
 const data=useDiscordIdentity(s=>s.data),setData=useDiscordIdentity(s=>s.accept);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[members,setMembers]=useState<DiscordProfile[]|null>(null);
 useEffect(()=>{let alive=true;let timer:ReturnType<typeof setInterval>|undefined;const refresh=async()=>{const revision=useDiscordIdentity.getState().revision;try{const r=await window.simrailHub!.call('discord:status');if(alive&&r.ok&&useDiscordIdentity.getState().revision===revision)setData(r.data);}catch{}};
 void window.simrailHub?.getAppInfo().then(info=>{if(alive&&info.channel==='test'){void refresh();timer=setInterval(()=>void refresh(),5000);}}).catch(()=>{});
 return()=>{alive=false;if(timer)clearInterval(timer);};},[]);
 const verified=!!data?.profile?.memberVerifiedAt&&Date.now()-data.profile.memberVerifiedAt<86400000;
 const visible=data?.profile?.communityVisible===true;
 useEffect(()=>{let live=true;if(open&&verified&&visible&&!data?.pending){void window.simrailHub!.call('discord:community').then(r=>{if(live&&r.ok)setMembers(r.data);}).catch(()=>{});}else setMembers(null);return()=>{live=false};},[open,verified,visible,data?.pending,data?.profile?.hubId]);
 if(!data?.enabled)return null;
 const action=async(kind:'discord:connect'|'discord:logout'|'discord:verify-community')=>{setBusy(true);setMessage('');try{const r=await window.simrailHub!.call(kind);if(r.ok)setData(r.data);else setMessage(r.error);}catch{setMessage('Služba je nedostupná.');}finally{setBusy(false);}};
 const visibility=async(value:boolean)=>{setBusy(true);setMessage('');try{const r=await window.simrailHub!.call('discord:visibility',value);if(r.ok)setData(r.data);else setMessage(r.error);}catch{setMessage('Viditelnost se nezdařilo změnit.');}finally{setBusy(false);}};
 const refreshList=async()=>{setBusy(true);setMessage('');try{const r=await window.simrailHub!.call('discord:community');if(r.ok)setMembers(r.data);else setMessage(r.error);}catch{setMessage('Seznam není dostupný.');}finally{setBusy(false);}};
 return <><button type="button" className="steam-profile-button no-drag" aria-label="Discord profil" onClick={()=>setOpen(true)}>{data.profile?.avatar?<img src={data.profile.avatar} alt="" width={26} height={26}/>:<UserRound size={17}/>}<span data-no-translate>{data.profile?.name??'Discord'}</span><i className={data.connected?'online':'signed-out'}/></button>{open&&<AppDialog title="Discord · Hub profil" className="steam-profile-dialog" close={()=>setOpen(false)}><div className="steam-profile-dialog-body">
 <span className="eyebrow">SIMRAIL HUB · TEST</span>
 {data.pending?<><p role="status">Dokonči přihlášení v prohlížeči. Hub čeká na potvrzení.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Zrušit a odhlásit se</button></>:data.profile?<><div className="steam-account-identity">{data.profile.avatar&&<img src={data.profile.avatar} alt="" width={48} height={48}/>}<div><strong data-no-translate>{data.profile.name}</strong><span data-no-translate>{data.profile.hubId}</span></div></div><p>Tvoje jedinečné Hub ID zůstává stejné i po přihlášení na jiném zařízení.</p><div className="steam-account-actions"><button onClick={()=>void navigator.clipboard.writeText(data.profile!.hubId).then(()=>setMessage('Hub ID zkopírováno.')).catch(()=>setMessage('Kopírování se nezdařilo.'))}><Copy size={16}/>Kopírovat Hub ID</button><button disabled={busy} onClick={()=>void action('discord:logout')}><LogOut size={16}/>Odhlásit se</button></div>
 <section className="steam-account" style={{marginTop:16,padding:12}} aria-label="Komunita"><h3 style={{display:'flex',gap:8,alignItems:'center'}}><Users size={20}/> Komunita SimRail Hub</h3>
 <p>{verified?<><ShieldCheck size={16}/> Členství v našem Discordu ověřeno.</>:'Členství zatím není ověřené nebo ověření vypršelo.'}</p>
 <p>Připojením do komunity se tvůj nick, avatar a Hub ID automaticky zobrazí ostatním ověřeným členům komunity. Profil můžeš kdykoliv skrýt.</p>
 {!verified&&<button className="secondary-action" disabled={busy} onClick={()=>void action('discord:verify-community')}>Připojit se ke komunitě přes Discord</button>}
 {verified&&!visible&&<button className="secondary-action" disabled={busy} onClick={()=>void visibility(true)}>Připojit se ke komunitě</button>}
 {visible&&<button disabled={busy} onClick={()=>void visibility(false)}>Skrýt můj profil v komunitě</button>}
 <p>Neukazujeme zprávy, role ani seznam ostatních serverů. Ověření platí 24 hodin.</p>
 {verified&&visible&&<><div className="steam-account-actions"><button disabled={busy} onClick={()=>void refreshList()}><RefreshCw size={15}/>Obnovit členy</button></div><div style={{maxHeight:180,overflowY:'auto'}}>{members===null?<p>Načítám členy…</p>:members.length===0?<p>Zatím nikdo další.</p>:members.map(m=><div key={m.hubId} className="steam-account-identity" style={{padding:'6px 0'}}>{m.avatar?<img src={m.avatar} alt="" width={32} height={32}/>:<UserRound size={23}/>}<div><strong data-no-translate>{m.name}{m.hubId===data.profile?.hubId?' · Ty':''}</strong><span data-no-translate>{m.hubId}</span></div></div>)}</div></>}
 </section></>:<><p>Dobrovolné přihlášení pro budoucí komunitní funkce. Steam, hra, mapy i hlášení fungují nezávisle.</p><p>Discord poskytne pouze tvoje jméno, avatar a ID. Nečteme zprávy, e-mail ani přátele.</p>{data.connected?<><p>Profil čeká na spojení se službou.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Odhlásit se</button></>:<button className="secondary-action" disabled={busy} onClick={()=>void action('discord:connect')}><LogIn size={17}/>Přihlásit přes Discord</button>}</>}
 {(message||data.error)&&<p role="status">{message||data.error}</p>}</div></AppDialog>}</>;
}
