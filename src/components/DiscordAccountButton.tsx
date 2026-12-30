
import {useEffect,useState} from 'react';
import {LogIn,LogOut,UserRound,Copy,Users,ShieldCheck} from 'lucide-react';
import {AppDialog} from './AppDialog';
import {DailyBadges} from './DailyChallenges';
import {DiscordSocialPanel} from './DiscordSocialPanel';
import {useNavigation} from '@/stores/navigation';
import {Award} from 'lucide-react';
import {useDiscordIdentity,type DiscordSocialTab} from '@/stores/discordIdentity';
import type {DiscordProfile} from '@/types/discordAccount';

export function DiscordAccountButton(){
 const page=useNavigation(s=>s.page),navigate=useNavigation(s=>s.setPage);
 const data=useDiscordIdentity(s=>s.data),setData=useDiscordIdentity(s=>s.accept);
 const socialRequest=useDiscordIdentity(s=>s.socialRequest);
 const [initialTab,setInitialTab]=useState<DiscordSocialTab>('members');
 const [admin,setAdmin]=useState(false);
 const [test,setTest]=useState(false),[deleteConfirm,setDeleteConfirm]=useState(false);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[members,setMembers]=useState<DiscordProfile[]|null>(null);
 useEffect(()=>{
  let alive=true;let timer:ReturnType<typeof setInterval>|undefined;
  const refresh=async()=>{const revision=useDiscordIdentity.getState().revision;try{const r=await window.simrailHub!.call('discord:status');if(alive&&r.ok&&useDiscordIdentity.getState().revision===revision)setData(r.data);}catch{}};
  void window.simrailHub?.getAppInfo().then(info=>{if(alive&&(info.channel==='test'||info.channel==='stable')){setTest(info.channel==='test');void refresh();timer=setInterval(()=>void refresh(),5000);}}).catch(()=>{});
  return()=>{alive=false;if(timer)clearInterval(timer);};
 },[]);
 useEffect(()=>{if(socialRequest&&data?.enabled){setInitialTab(socialRequest.tab);setOpen(true);setDeleteConfirm(false);setMessage('');}},[socialRequest,data?.enabled]);
 useEffect(()=>{let alive=true;setAdmin(false);if(test&&open&&data?.connected&&data.profile&&!data.pending)void window.simrailHub?.call('admin:access').then(r=>{if(alive)setAdmin(r.ok&&r.data);}).catch(()=>{});return()=>{alive=false};},[test,open,data?.connected,data?.pending,data?.profile?.hubId]);
 const verified=!!data?.profile?.memberVerifiedAt&&Date.now()-data.profile.memberVerifiedAt<86400000;
 const visible=data?.profile?.communityVisible===true;
 useEffect(()=>{
  let live=true;
  if(open&&verified&&visible&&!data?.pending){
   void window.simrailHub!.call('discord:community').then(r=>{if(live){if(r.ok)setMembers(r.data);else setMessage(r.error);}}).catch(()=>{if(live)setMessage('Seznam komunity není dostupný.');});
  }else setMembers(null);
  return()=>{live=false};
 },[open,verified,visible,data?.pending,data?.profile?.hubId]);
 if(!data?.enabled)return null;
 const action=async(kind:'discord:connect'|'discord:logout'|'discord:verify-community'|'discord:delete')=>{
  setBusy(true);setMessage('');try{const r=await window.simrailHub!.call(kind);if(r.ok)setData(r.data);else setMessage(r.error);}catch{setMessage('Služba je nedostupná.');}finally{setBusy(false);}
 };
 const visibility=async(value:boolean)=>{
  setBusy(true);setMessage('');try{const r=await window.simrailHub!.call('discord:visibility',value);if(r.ok)setData(r.data);else setMessage(r.error);}catch{setMessage('Viditelnost se nezdařilo změnit.');}finally{setBusy(false);}
 };
 const refreshList=async()=>{
  setBusy(true);setMessage('');try{const r=await window.simrailHub!.call('discord:community');if(r.ok)setMembers(r.data);else setMessage(r.error);}catch{setMessage('Seznam není dostupný.');}finally{setBusy(false);}
 };
 const privacyUrl=test?'https://simrail-hub-discord-test.suslik-kuba.workers.dev/privacy':'https://simrail-hub-discord.suslik-kuba.workers.dev/privacy';
 const p=data.profile;
 return <>
  <button type="button" className={"steam-profile-button no-drag"+((page==="career"||test&&page==="admin")?" career-profile-selected":"")} aria-current={(page==="career"||test&&page==="admin")?"page":undefined} aria-label="Discord profil" onClick={()=>{setInitialTab('members');setOpen(true);setDeleteConfirm(false);setMessage('');}}>{p?.avatar?<img src={p.avatar} alt="" width={26} height={26}/>:<UserRound size={17}/>}<span data-no-translate>{p?.name??'Discord'}</span><i className={data.connected?'online':'signed-out'}/></button>
  {open&&<AppDialog title="Discord · Hub profil" className={'steam-profile-dialog'+(p?' discord-social-dialog':'')} close={()=>setOpen(false)}><div className="steam-profile-dialog-body discord-profile-content">
  <span className="eyebrow">SIMRAIL HUB{test?' · TEST':''}</span>
  {data.pending?<><p role="status">Dokonči přihlášení v prohlížeči. Hub čeká na potvrzení.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Zrušit a odhlásit se</button></>:p?<>
  <div className="discord-profile-top"><div className="discord-profile-identity"><div className="discord-profile-avatar">{p.avatar?<img src={p.avatar} alt=""/>:<UserRound size={35}/>}</div><div><h3 data-no-translate>{p.name}</h3><span className="hub-id-select" data-no-translate>{p.hubId}</span><small>Jedinečné Hub ID na všech zařízeních</small></div></div><div className="steam-account-actions"><button onClick={async()=>{try{const r=await window.simrailHub!.call('discord:copy-id',p.hubId);setMessage(r.ok?'Hub ID zkopírováno.':'Kopírování se nezdařilo.');}catch{setMessage('Kopírování se nezdařilo.');}}}><Copy size={16}/> Kopírovat Hub ID</button><button disabled={busy} onClick={()=>void action('discord:logout')}><LogOut size={16}/> Odhlásit se</button></div></div>
  <button className="game-career-link" onClick={()=>{navigate("career");setOpen(false);}}><Award size={18}/> Moje kariéra v SimRailu</button>
  <DailyBadges/>
  {admin&&<button className="game-career-link admin-profile-link" onClick={()=>{navigate("admin");setOpen(false);}}><ShieldCheck size={18}/> Správce</button>}
  <div className={'discord-community-banner'+(verified&&visible?' verified':'')}>
   <div className="discord-community-symbol">{verified&&visible?<ShieldCheck size={23}/>:<Users size={23}/>}</div>
   <div className="discord-community-text"><strong>{verified&&visible?'Jsi členem komunity SimRail Hub':verified?'Členství ověřeno · profil skrytý':'Připoj se ke komunitě SimRail Hub'}</strong>
   <span>{verified&&visible?'Tvůj nick, avatar a Hub ID vidí pouze ostatní ověření členové, kteří se také připojili.':verified?'Zviditelněním se automaticky přidáš do seznamu komunity.':'Ověříme členství na našem Discordu. Po připojení se tvůj profil ukáže ostatním ověřeným členům.'}</span>
   {verified&&<small>Ověření platí do {new Date(p.memberVerifiedAt!+86400000).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}.</small>}
   </div>
   <div className="discord-community-controls">{!verified&&<button className="secondary-action" disabled={busy} onClick={()=>void action('discord:verify-community')}>Ověřit přes Discord</button>}
   {verified&&!visible&&<button className="secondary-action" disabled={busy} onClick={()=>void visibility(true)}>Připojit se</button>}
   {visible&&<button disabled={busy} onClick={()=>void visibility(false)}>Skrýt profil</button>}</div>
  </div>
  {verified&&visible&&<DiscordSocialPanel key={p.hubId} initialTab={initialTab} self={p} members={members} refreshMembers={refreshList}/>}
  <details className="discord-profile-privacy"><summary>Soukromí a správa profilu</summary><p>Nečteme zprávy, e-maily, role, seznam přátel v Discordu ani další servery. Přátelství a skupiny v Hubu vznikají až po potvrzení. Sdílíme jen vybraný návrh jízdy ve skupině. Profil můžeš kdykoliv skrýt.</p><p><a href={privacyUrl} target="_blank" rel="noreferrer">Zásady soukromí</a> · Přihlášení je dobrovolné. Relace platí maximálně 30 dnů.</p><button disabled={busy} onClick={()=>setDeleteConfirm(v=>!v)}>Smazat Discord profil Hubu</button>
  {deleteConfirm&&<div role="alert" style={{marginTop:10}}><p>Trvale smaže tvůj Hub profil, kariéru (XP a historii), přátelství i členství ve skupině a odhlásí všechna zařízení. Nové přihlášení vytvoří nové Hub ID. Steam ani herní data se nesmažou.</p><div className="steam-account-actions"><button disabled={busy} onClick={()=>{setDeleteConfirm(false);void action('discord:delete');}}>Potvrdit smazání profilu</button><button disabled={busy} onClick={()=>setDeleteConfirm(false)}>Zrušit</button></div></div>}
  </details></>:<>
   <p>Dobrovolné přihlášení pro přátele, skupiny a plánování společných jízd. Steam, hra, mapy i hlášení fungují nezávisle.</p><p>Discord poskytne pouze tvoje jméno, avatar a ID. Nečteme zprávy, e-mail ani přátele.</p>
   {data.connected?<><p>Profil čeká na spojení se službou.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Odhlásit se</button></>:<button className="secondary-action" disabled={busy} onClick={()=>void action('discord:connect')}><LogIn size={17}/> Přihlásit přes Discord</button>}
   <p><a href={privacyUrl} target="_blank" rel="noreferrer">Soukromí Discord profilu</a> · Přihlášení je dobrovolné.</p></>}
  {(message||data.error)&&<p role="status" className="hub-social-error">{message||data.error}</p>}
  </div></AppDialog>}
 </>;
}
