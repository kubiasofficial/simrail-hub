import {useEffect,useRef,useState} from 'react';
import {create} from 'zustand';
import {Award,Clock3,TrainFront,TrainTrack,Trophy,UserRound,RefreshCw,ShieldCheck,CheckCircle2,LogIn,X,Timer,Building2} from 'lucide-react';
import {useSteamAccount} from '@/stores/steamAccount';
import {useDiscordIdentity} from '@/stores/discordIdentity';
import {useDriving} from '@/stores/driving';
import {useSettings} from '@/stores/settings';
import type {GameCareerStatus,GameSyncRow} from '@/types/gameStats';
import './gameCareer.css';

type State={data:GameCareerStatus|null;identity:string|null};
const useGameCareer=create<State>(()=>({data:null,identity:null}));
const locale=()=>useSettings.getState().settings.appLanguage;
const format=(n:number|null|undefined)=>n===null||n===undefined?'—':n.toLocaleString(locale());
const duration=(m:number|null|undefined)=>m===null||m===undefined?'—':Math.floor(m/60).toLocaleString(locale())+' h '+m%60+' min';
const km=(m:number|null|undefined)=>m===null||m===undefined?'—':(m/1000).toLocaleString(locale(),{maximumFractionDigits:0})+' km';
const time=(t:number|null|undefined)=>t?new Date(t).toLocaleString(locale(),{day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
function Badge({row}:{row:GameSyncRow}){return <span className={'gc-status '+(row.state==='updated'?'gc-updated':'gc-pending')}>{row.state==='updated'?<CheckCircle2 size={15}/>:<RefreshCw size={15}/>} {row.state==='updated'?'Statistiky aktualizovány':'Čeká na synchronizaci'}</span>;}
export function GameCareerHost(){
 const connected=useSteamAccount(s=>s.data?.connected),steamId=useSteamAccount(s=>s.data?.profile?.steamId),identity=connected&&steamId?steamId:null;
 const lastDrive=useDriving(s=>s.data?.lastDrive?.id),lastDuty=useDriving(s=>s.data?.lastDuty?.id);
 const data=useGameCareer(s=>s.identity===identity?s.data:null);
 const notified=useRef(new Set<string>());
 useEffect(()=>{
  let alive=true,busy=false;
  useGameCareer.setState(s=>s.identity===identity?s:{identity,data:null});
  const refresh=async()=>{if(busy)return;busy=true;try{const result=await window.simrailHub!.call('game-career:status');if(alive&&result.ok&&result.data.steamId===identity)useGameCareer.setState({identity,data:result.data});}catch{}finally{busy=false;}};
  void refresh();const t=setInterval(()=>void refresh(),15000);return()=>{alive=false;clearInterval(t);};
 },[identity,lastDrive,lastDuty]);
 const notice=data?.notice;
 useEffect(()=>{
  if(!notice||notice.state!=='pending'||notified.current.has(notice.id))return;
  notified.current.add(notice.id);if(!useSettings.getState().settings.announcements.gameOverlay)return;
  void window.simrailHub!.call('gameNotice:show',{kind:notice.kind==='ride'?'career-ride-ended':'career-duty-ended'},false,'career:'+notice.id).catch(()=>{});
 },[notice?.id,notice?.state]);
 if(!notice)return null;
 const close=()=>{void window.simrailHub!.call('game-career:dismiss',notice.id).then(result=>{if(result.ok)useGameCareer.setState(s=>s.data?.notice?.id===notice.id?{data:{...s.data,notice:null}}:{});}).catch(()=>{});};
 return <aside className="gc-notice" role="status"><div className="gc-notice-icon">{notice.kind==='ride'?<TrainFront size={27}/>:<Building2 size={27}/>}</div><div className="gc-notice-body"><h3>{notice.kind==='ride'?'Jízda ukončena':'Směna ukončena'}</h3><p>{notice.state==='updated'?'Steam aktualizoval souhrnné herní statistiky.':'Statistiky se aktualizují po synchronizaci se Steamem.'}</p><div className="gc-notice-status"><Badge row={notice}/><small>{notice.state==='updated'?'Bez přiřazení bodů jednotlivé jízdě':Date.now()-(notice.ended??0)<3600000?'Obvykle do 60 minut':'Steam stále čeká na aktualizaci'}</small></div></div><button className="gc-dismiss" onClick={close} aria-label="Zavřít oznámení"><X size={20}/></button></aside>;
}
export function GameCareerPage(){
 const appLanguage=useSettings(s=>s.settings.appLanguage);
 void appLanguage;
 const steam=useSteamAccount(s=>s.data),accept=useSteamAccount(s=>s.accept),discord=useDiscordIdentity(s=>s.data?.profile);
 const identity=steam?.connected&&steam?.profile?.steamId?steam.profile.steamId:null;
 const data=useGameCareer(s=>s.identity===identity?s.data:null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const login=async()=>{setBusy(true);setError('');try{const r=await window.simrailHub!.call('account:connect');if(r.ok)accept(r.data);else setError(r.error);}catch{setError('Přihlášení se nezdařilo.');}finally{setBusy(false);}};
 const refresh=async()=>{setBusy(true);setError('');try{const r=await window.simrailHub!.call('game-career:status');const current=useSteamAccount.getState().data;if(r.ok&&r.data.steamId===identity&&current?.connected&&current.profile?.steamId===identity)useGameCareer.setState({identity,data:r.data});else if(!r.ok)setError(r.error);}catch{setError('Statistiky nyní nelze načíst.');}finally{setBusy(false);}};
 const s=data?.stats,metrics=[{icon:TrainTrack,label:'Najeté kilometry',value:km(s?.distanceMetres)},{icon:Building2,label:'Čas výpravčího',value:duration(s?.dispatcherMinutes)},{icon:Clock3,label:'Celkem ve hře',value:duration(s?.playMinutes)}];
 return <section className="game-career-page">
 <div className="gc-breadcrumb"><UserRound size={20}/> Profil <span>/</span> <b>Kariéra</b></div>
 <header className="gc-profile"><div className="gc-user-avatar">{discord?.avatar?<img src={discord.avatar} alt=""/>:steam?.profile?.avatar?<img src={steam.profile.avatar} alt=""/>:<UserRound size={34}/>}</div><div className="gc-heading"><h1>Moje kariéra v SimRailu</h1><p>Steam • Herní statistiky</p></div><button onClick={()=>void refresh()} disabled={busy||!identity} className="gc-refresh"><RefreshCw size={21}/><span><span>Poslední data:</span> <span data-no-translate>{time(s?.updatedAt)}</span></span></button></header>
 {!s&&<div className="gc-info"><ShieldCheck size={23}/><div><strong>{data?.reason??'Načítám místní statistiky ze Steamu…'}</strong><p>Statistiky se čtou pouze z tvého počítače a nejsou odesílány na server.</p></div>{!steam?.connected&&<button disabled={busy||steam?.pending} onClick={()=>void login()}><LogIn size={17}/> {steam?.pending?'Čekám na Steam…':'Přihlásit přes Steam'}</button>}</div>}
 {error&&<p role="alert">{error}</p>}
 <div className="gc-metrics"><article className="gc-hero"><Trophy size={34}/><div><span>Herní body</span><strong>{format(s?.score)}</strong></div><svg aria-hidden="true" viewBox="0 0 230 130"><g stroke="currentColor" fill="none" strokeWidth="2"><path d="M25 130 Q100 50 225 0M105 130 Q165 45 230 0"/>{Array.from({length:11},(_,i)=><path key={i} d={`M${25+i*14} ${130-i*11} L${105+i*10} ${130-i*11}`}/>)}</g></svg></article>{metrics.map(m=><article key={m.label}><m.icon size={27}/><div><span>{m.label}</span><strong>{m.value}</strong></div></article>)}</div>
 <div className="gc-grid"><section className="gc-history"><h2><TrainFront/> Historie jízd a směn</h2>{data?.history.length?data.history.map(r=><article key={r.id} className="gc-row"><div className="gc-row-icon">{r.kind==='ride'?<TrainFront/>:<Building2/>}</div><div><strong><span>{r.kind==='ride'?'Jízda':'Směna'}</span> · <span data-no-translate>{r.target}</span></strong><small data-no-translate>{r.server.toUpperCase()} · {time(r.ended)}</small></div><Badge row={r}/></article>):<div className="gc-empty"><TrainFront size={32}/><strong>Zatím žádná nová ukončená evidence</strong><span>Po ukončení jízdy či směny se tu objeví stav synchronizace.</span></div>}<p className="gc-muted">Steam poskytuje celkové hodnoty. Body jednotlivé jízdě zatím nelze spolehlivě přiřadit. Starší Hub XP a historie zůstaly zachovány.</p></section>
 <div className="gc-sidebar"><section className="gc-achievements"><h2><Award/> Steam achievementy</h2><strong>{s?.achievementCount===null||s?.achievementCount===undefined?'—':format(s.achievementCount)+(s.achievementTotal?' / '+format(s.achievementTotal):'')}</strong><span>Odemčeno</span><div className="gc-icons"><TrainFront/><TrainTrack/><Timer/><Trophy/><Building2/></div></section><section className="gc-source"><h2><ShieldCheck size={20}/> Místní data Steamu</h2><p>Zobrazení je informativní. Po zpoždění synchronizace Steam může aktualizovat souhrn později. Nejde o nové Hub XP ani žebříček.</p><span>TEST • Zdarma</span></section></div></div>
 </section>;
}
