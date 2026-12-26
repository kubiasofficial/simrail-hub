import {useEffect,useState} from 'react';
import {ArrowDownToLine,ShieldCheck,Package,HardDrive,RefreshCw,ExternalLink,AlertTriangle,BarChart3,Clock3,ArrowLeft} from 'lucide-react';
import {useNavigation} from '@/stores/navigation';
import {useDiscordIdentity} from '@/stores/discordIdentity';
import type {AdminDownloadStatus} from '@/types/adminDownloads';
import './adminPage.css';
const fmt=(n:number|undefined)=>n===undefined?'—':n.toLocaleString();
const time=(n:number|string)=>new Date(n).toLocaleString();
export function AdminPage(){
 const go=useNavigation(s=>s.setPage),profile=useDiscordIdentity(s=>s.data?.profile),connected=useDiscordIdentity(s=>s.data?.connected);
 const [data,setData]=useState<AdminDownloadStatus|null>(null),[busy,setBusy]=useState(true),[allowed,setAllowed]=useState<boolean|null>(null),[error,setError]=useState(false),[version,setVersion]=useState('');
 const refresh=async()=>{setBusy(true);setError(false);try{
 const a=await window.simrailHub!.call('admin:access');if(!a.ok||!a.data){setAllowed(false);setData(null);return;}
 setAllowed(true);const r=await window.simrailHub!.call('admin:downloads');if(r.ok)setData(r.data);else {setAllowed(false);setData(null);}
 }catch{setError(true);setAllowed(false);setData(null);}finally{setBusy(false);}};
 useEffect(()=>{void window.simrailHub?.getAppInfo().then(i=>setVersion(i.version));if(!connected||!profile){setData(null);setAllowed(false);setBusy(false);return;}void refresh();
 const timer=setInterval(()=>void window.simrailHub?.call('admin:access').then(r=>{if(!r.ok||!r.data){setData(null);setAllowed(false);}}).catch(()=>{setData(null);setAllowed(false);}),60000);
 return()=>clearInterval(timer);},[connected,profile?.hubId]);
 const stats=data?.data,latest=stats?.releases.find(r=>!r.prerelease),max=Math.max(1,...(stats?.releases.map(r=>r.setup+r.portable)??[]));
 return <div className="admin-page">
 <div className="admin-top"><button onClick={()=>go('home')}><ArrowLeft size={17}/> Domů</button><span><ShieldCheck size={18}/> Správa SimRail Hubu</span></div>
 <header className="admin-hero"><div className="admin-hero-icon"><ShieldCheck size={38}/></div><div><span className="admin-eyebrow">ADMIN / TEST</span><h1>Správce</h1><p>Přehled vydaných verzí a stažení SimRail Hubu</p></div><div className="admin-current"><span>Testovací verze</span><b data-no-translate>{version||'—'}</b></div></header>
 {allowed!==true?<div role="status" className="admin-empty"><ShieldCheck size={32}/><h2>{busy?'Ověřuji přístup':'Přístup je pouze pro správce'}</h2><p>{error?'Služba není dostupná.':'Vyžaduje ověřený účet Discord v TEST verzi.'}</p><button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/> Obnovit</button></div>:<>
 <section className="admin-metrics">
 <article className="admin-total"><ArrowDownToLine/><div><span>Celkem stažení</span><strong data-no-translate>{fmt(stats?stats.setup+stats.portable:undefined)}</strong><small>Setup + Portable</small></div></article>
 <article><Package/><div><span>Instalátor</span><strong data-no-translate>{fmt(stats?.setup)}</strong><small>Setup (.exe)</small></div></article>
 <article><HardDrive/><div><span>Přenosná verze</span><strong data-no-translate>{fmt(stats?.portable)}</strong><small>Portable (.exe)</small></div></article>
 <article><BarChart3/><div><span>Poslední stabilní verze</span><strong data-no-translate>{latest?.tag??'—'}</strong><small data-no-translate>{latest?time(latest.publishedAt):'—'}</small></div></article>
 </section>
 <div className="admin-content"><section className="admin-card admin-table"><div className="admin-card-title"><div><h2><BarChart3 size={22}/> Stažení podle verze</h2><p>Veřejné statistiky GitHub Releases</p></div><button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/> Obnovit</button></div>
 {data?.error&&<div role="status" className="admin-warning"><AlertTriangle size={18}/>{data.error==='GitHub rate limit'?'Dočasně vyčerpán limit GitHubu.':'GitHub je dočasně nedostupný.'} {stats?'Zobrazuji poslední dostupná data.':'Statistiky zatím nemáme.'}</div>}
 {!stats?<div className="admin-empty"><Clock3 size={28}/>{busy?'Načítám statistiky':'Data nejsou dostupná'}</div>:<><div className="admin-table-scroll"><table><thead><tr><th>Verze</th><th>Instalátor</th><th>Portable</th><th>Celkem</th></tr></thead><tbody>{stats.releases.map(r=><tr key={r.tag}><td><strong data-no-translate>{r.tag}</strong>{r.prerelease&&<small> Test</small>}<div className="admin-meter"><i style={{width:100*(r.setup+r.portable)/max+'%'}}/></div></td><td data-no-translate>{fmt(r.setup)}</td><td data-no-translate>{fmt(r.portable)}</td><td className="admin-count" data-no-translate>{fmt(r.setup+r.portable)}</td></tr>)}</tbody></table></div>{!stats.complete&&<p className="admin-warning">Zobrazený součet zahrnuje pouze načtené verze.</p>}</>}
 </section><aside className="admin-card admin-source"><h2><ShieldCheck size={20}/> Zdroj statistik</h2><p>Počty stažení souborů z oficiálních GitHub Releases. Nejedná se o unikátní hráče ani aktivní instalace.</p><div className="admin-source-row"><Clock3 size={17}/><div><span>Poslední načtení</span><strong data-no-translate>{stats?time(stats.updatedAt):'—'}</strong></div></div><p>Automatické aktualizace a jiné soubory nejsou samostatně vykazovány. Počítají se pouze stažení instalačních a přenosných EXE.</p><a href="https://github.com/kubiasofficial/simrail-hub/releases" target="_blank" rel="noreferrer">Otevřít GitHub Releases <ExternalLink size={15}/></a></aside></div></>}
 </div>;
}
