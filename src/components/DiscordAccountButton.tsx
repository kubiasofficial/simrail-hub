import {useEffect,useState} from 'react';
import {LogIn,LogOut,UserRound,Copy} from 'lucide-react';
import {AppDialog} from './AppDialog';
import type {DiscordAccountStatus} from '@/types/discordAccount';
export function DiscordAccountButton(){
 const [data,setData]=useState<DiscordAccountStatus|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{let alive=true;let timer:ReturnType<typeof setInterval>|undefined;const refresh=async()=>{try{const r=await window.simrailHub!.call('discord:status');if(alive&&r.ok)setData(r.data);}catch{}};
 void window.simrailHub?.getAppInfo().then(info=>{if(alive&&info.channel==='test'){void refresh();timer=setInterval(()=>void refresh(),5000);}}).catch(()=>{});
 return()=>{alive=false;if(timer)clearInterval(timer);};},[]);
 if(!data?.enabled)return null;
 const action=async(kind:'discord:connect'|'discord:logout')=>{setBusy(true);setMessage('');try{const r=await window.simrailHub!.call(kind);if(r.ok)setData(r.data);else setMessage(r.error);}catch{setMessage('Služba je nedostupná.');}finally{setBusy(false);}};
 return <><button type="button" className="steam-profile-button no-drag" aria-label="Discord profil" onClick={()=>setOpen(true)}>{data.profile?.avatar?<img src={data.profile.avatar} alt="" width={26} height={26}/>:<UserRound size={17}/>}<span data-no-translate>{data.profile?.name??'Discord'}</span><i className={data.connected?'online':'signed-out'}/></button>{open&&<AppDialog title="Discord · Hub profil" className="steam-profile-dialog" close={()=>setOpen(false)}><div className="steam-profile-dialog-body">
 <span className="eyebrow">SIMRAIL HUB · TEST</span>
 {data.profile?<><div className="steam-account-identity">{data.profile.avatar&&<img src={data.profile.avatar} alt="" width={48} height={48}/>}<div><strong data-no-translate>{data.profile.name}</strong><span data-no-translate>{data.profile.hubId}</span></div></div><p>Tvoje jedinečné Hub ID zůstává stejné i po přihlášení na jiném zařízení.</p><div className="steam-account-actions"><button onClick={()=>void navigator.clipboard.writeText(data.profile!.hubId).then(()=>setMessage('Hub ID zkopírováno.')).catch(()=>setMessage('Kopírování se nezdařilo.'))}><Copy size={16}/>Kopírovat Hub ID</button><button disabled={busy} onClick={()=>void action('discord:logout')}><LogOut size={16}/>Odhlásit se</button></div></>:<><p>Dobrovolné přihlášení pro budoucí komunitní funkce. Steam, hra, mapy i hlášení fungují nezávisle.</p><p>Discord poskytne pouze tvoje jméno, avatar a ID. Nečteme zprávy, e-mail ani přátele.</p>{data.connected?<><p>Profil čeká na spojení se službou.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Odhlásit se</button></>:data.pending?<><p role="status">Dokonči přihlášení v prohlížeči. Hub čeká na potvrzení.</p><button disabled={busy} onClick={()=>void action('discord:logout')}>Zrušit přihlášení</button></>:<button className="secondary-action" disabled={busy} onClick={()=>void action('discord:connect')}><LogIn size={17}/>Přihlásit přes Discord</button>}</>}
 {(message||data.error)&&<p role="status">{message||data.error}</p>}</div></AppDialog>}</>;
}
