import {useEffect,useState} from 'react';
import {Award,TrainFront,Clock3,ShieldCheck,RefreshCw,LogIn} from 'lucide-react';
import {AppDialog} from './AppDialog';
import {useCareer} from '@/stores/career';
import {useDiscordIdentity} from '@/stores/discordIdentity';
import {useDriving} from '@/stores/driving';
import {useSteamAccount} from '@/stores/steamAccount';
import {useNavigation} from '@/stores/navigation';
import {GameCareerHost} from './GameCareerPage';
import {careerLevel} from '@/types/career';
import {AchievementGallery,NewAchievements} from './AchievementGallery';
import {careerSoundEnabled,setCareerSoundEnabled,playCareerReward} from './careerSound';
import './career.css';
const km=(m:number)=>(m/1000).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' km';
const time=(s:number)=>Math.floor(s/3600)+' h '+Math.floor(s%3600/60)+' min';
const whole=(n:number)=>n.toLocaleString('cs-CZ');
function Progress({xp}:{xp:number}){const l=careerLevel(xp);return <><div className="career-progress"><span style={{width:100*l.progress/l.next+'%'}}/></div><small>{whole(l.progress)} / {l.next} XP</small></>;}
export function CareerHomeBadge(){
 const c=useCareer(s=>s.data?.data),open=useDiscordIdentity(s=>s.openSocial);
 const test=useSteamAccount(s=>s.test),navigate=useNavigation(s=>s.setPage);if(test)return <button type='button' className='career-home-badge' aria-label='Moje kariéra v SimRailu' onClick={()=>navigate('career')}><Award size={15}/> Moje kariéra v SimRailu</button>;
 if(!c?.linked)return null;const l=careerLevel(c.totals.xp);
 return <button type="button" className="career-home-badge" aria-label="Moje kariéra v Hubu" onClick={()=>open('members')}><Award size={15}/><span>Úroveň {l.level} · {l.rank}</span><Progress xp={c.totals.xp}/></button>;
}
export function CareerPanel(){
 const data=useCareer(s=>s.data),accept=useCareer(s=>s.accept),refresh=useCareer(s=>s.refresh);
 const steam=useSteamAccount(s=>s.data),steamAccept=useSteamAccount(s=>s.accept);
 const localDrive=useDriving(s=>s.data?.drive?.id),localDuty=useDriving(s=>s.data?.duty?.id);
 const c=data?.data,[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirm,setConfirm]=useState(false),[sounds,setSounds]=useState(careerSoundEnabled);
 const act=async(kind:'link'|'delete'|'finish')=>{if(busy)return;setBusy(true);setMessage('');try{
  const result=kind==='link'?await window.simrailHub!.call('career:link'):kind==='delete'?await window.simrailHub!.call('career:delete',true):await window.simrailHub!.call('career:finish',c!.active!.id);
  if(!result.ok)throw Error(result.error);accept(result.data);if(result.data.error)setMessage(result.data.error);
 }catch(e){setMessage((e as Error).message);}finally{setBusy(false);setConfirm(false);}};
 const steamLogin=async()=>{setBusy(true);try{const r=await window.simrailHub!.call('account:connect');if(r.ok)steamAccept(r.data);else setMessage(r.error);}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}};
 const l=careerLevel(c?.totals.xp??0);
 return <section className="career-panel" aria-label="Kariéra Hubu">
 <div className="career-head"><span className="career-emblem"><Award size={25}/></span><div><span className="eyebrow">HUB XP · BETA · ZDARMA</span><h3>{c?.linked?'Moje kariéra':'Kariéra na železnici'}</h3></div>{c?.linked&&<span className="career-level">Úroveň {l.level}</span>}</div>
 {!c?<p>Načítám kariéru… <button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={14}/> Obnovit</button></p>:!c.linked?<><p>Za skutečnou jízdu a obsazenou výpravnu dostaneš XP při ukončení evidence. Kariéra je soukromá a dobrovolná.</p><p className="career-muted">Aktivací propojíš svůj ověřený Steam ID s Hub ID. Hub bude během potvrzené jízdy či služby ověřovat vlastnictví v živém API. Bez veřejného žebříčku a bez ukládání trasy.</p><div className="career-actions">{!steam?.connected&&<button disabled={busy||steam?.pending===true} onClick={()=>void steamLogin()}><LogIn size={15}/>{steam?.pending?'Čekám na Steam…':'Přihlásit přes Steam'}</button>}<button className="hub-social-primary" disabled={busy||!steam?.connected} onClick={()=>void act('link')}><ShieldCheck size={16}/> Aktivovat kariéru zdarma</button></div></>:<>
 <div className="career-rank"><strong>{l.rank}</strong><b>{whole(c.totals.xp)} XP celkem</b></div><div className="career-progress-row"><Progress xp={c.totals.xp}/></div>
 <div className="career-metrics"><div><TrainFront size={17}/><strong>{whole(c.totals.rides)}</strong><small>Odměněné jízdy</small></div><div><TrainFront size={17}/><strong>{km(c.totals.metres)}</strong><small>Ověřená vzdálenost</small></div><div><Clock3 size={17}/><strong>{whole(c.totals.duties)}</strong><small>Odměněné směny</small></div><div><Clock3 size={17}/><strong>{time(c.totals.dutySeconds)}</strong><small>Ověřená služba</small></div></div>
 <AchievementGallery data={c}/>
 <label className="career-sound-toggle"><input type="checkbox" checked={sounds} onChange={e=>{setSounds(e.target.checked);setCareerSoundEnabled(e.target.checked);}}/> Zvuky kariéry a odznaků</label>
 {c.active&&<div className="career-active"><strong>{c.active.kind==='ride'?'Probíhá jízda':'Probíhá služba'} · {c.active.target} · {c.active.server.toUpperCase()}</strong><small>{c.active.verified?'Poslední vzorek ověřen':'Čekám na potvrzení API'} · {time(c.active.seconds)}{c.active.kind==='ride'?' · '+km(c.active.metres):''}. Body až při ukončení.</small>{c.active.id!==localDrive&&c.active.id!==localDuty&&<button disabled={busy} onClick={()=>void act('finish')}>Dokončit čekající záznam</button>}</div>}
 <details className="career-history"><summary>Historie kariéry ({c.history.length})</summary>{c.history.length?c.history.map(r=><div key={r.id} className="career-history-row"><div><strong>{r.kind==='ride'?'Vlak ':''}{r.target} · {r.server.toUpperCase()}</strong><small>{r.ended?new Date(r.ended).toLocaleString('cs-CZ'):''} · {r.kind==='ride'?km(r.metres):time(r.seconds)}</small></div><b>+{r.xp} XP</b></div>):<p>Zatím žádná ověřená ukončená evidence.</p>}</details>
 <details className="career-history"><summary>Jak se získávají body</summary><p>Jízda: 2 XP za celý ověřený kilometr, nejméně 2 km a 4 minuty. Služba: 1 XP za ověřenou minutu, nejméně 5 minut. Jde o odhad vzorkované vzdálenosti a doby obsazení, ne hodnocení řízení či práce výpravčího. Zastaralá data, neověřené mezery a neplatné přihlášení body nevytvářejí. Při dosažení Free limitu se nové vzorky nepočítají.</p><button disabled={busy} onClick={()=>setConfirm(v=>!v)}>Smazat kariéru</button>{confirm&&<div role="alert"><p>Trvale smažeš XP, získané odznaky, propojení Steam ID a historii. Discord profil zůstane.</p><button disabled={busy} onClick={()=>void act('delete')}>Potvrdit smazání XP</button> <button onClick={()=>setConfirm(false)}>Zrušit</button></div>}</details>
 </>}
 {(message||data?.error)&&<p role="status" className="hub-social-error">{message||data?.error}</p>}
 </section>;
}
export function CareerHost(){const test=useSteamAccount(s=>s.test),known=useSteamAccount(s=>s.available);return !known?null:test?<GameCareerHost/>:<LegacyCareerHost/>;}
function LegacyCareerHost(){
 const profile=useDiscordIdentity(s=>s.data?.profile?.hubId),data=useCareer(s=>s.data),accept=useCareer(s=>s.accept),refresh=useCareer(s=>s.refresh),reset=useCareer(s=>s.reset);
 useEffect(()=>{reset();if(!profile)return;void refresh();const t=setInterval(()=>void refresh(),4000);return()=>clearInterval(t);},[profile,refresh,reset]);
 const r=data?.notice;const badge=!!r&&!!data?.data?.achievements?.some(a=>a.runId===r.id);
 useEffect(()=>{if(r&&r.xp>0)return playCareerReward(r.id,badge);},[r?.id,r?.xp,badge]);
 if(!r||!data?.data?.linked)return null;
 const close=()=>void window.simrailHub!.call('career:dismiss').then(q=>{if(q.ok)accept(q.data);});
 const l=careerLevel(data.data.totals.xp);
 return <AppDialog title={r.kind==='ride'?'Jízda ukončena':'Směna ukončena'} close={close} className="career-award-dialog"><div className="career-award"><span className="career-award-medal"><Award size={52}/></span><p>{r.kind==='ride'?'Vlak ':''}{r.target} · {r.server.toUpperCase()}</p><strong className="career-award-xp">+{whole(r.xp)} XP</strong><p>{r.kind==='ride'?km(r.metres)+' · ':''}{time(r.seconds)} ověřeno</p>{r.xp===0?<p className="career-muted">Minimum pro získání XP nebylo splněno.</p>:<p>Úroveň {l.level} · Do další úrovně zbývá {l.next-l.progress} XP.</p>}<div className="career-progress-row"><Progress xp={data.data.totals.xp}/></div><NewAchievements data={data.data} runId={r.id}/><button className="hub-social-primary" onClick={close}>Pokračovat</button></div></AppDialog>;
}
