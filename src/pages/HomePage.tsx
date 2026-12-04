import {CURRENT_RELEASE as release} from '@/data/currentRelease';
import {useEffect,useState} from 'react';
import {ArrowRight,FolderSearch,Play} from 'lucide-react';
import {useGame} from '@/stores/game';
import {useNavigation} from '@/stores/navigation';
import {useServers} from '@/stores/servers';
import {useSelection} from '@/stores/selection';
import {useSettings} from '@/stores/settings';
import {pickDefaultServer} from '@/services/serverPrefs';
import {serverFlag} from '@/services/serverFlags';
import heroes from '@/data/home-heroes.json';
import './homeOverview.css';

const hero=heroes.find(image=>image.name.startsWith('ED250'))??heroes[0];

export function HomePage(){
 const game=useGame();
 const snapshot=useServers(state=>state.snapshot),refresh=useServers(state=>state.refresh),serverError=useServers(state=>state.error);
 const preferred=useSettings(state=>state.settings.selectedServer);
 const navigate=useNavigation(state=>state.setPage);
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{void game.detect();void refresh(false);},[game.detect,refresh]);
 useEffect(()=>{
  if(!snapshot)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,snapshot.fetchedAt+90_000-Date.now())+10);
  return()=>clearTimeout(timer);
 },[snapshot]);
 const servers=snapshot?.servers??[];
 const code=pickDefaultServer(servers,preferred);
 const server=servers.find(entry=>entry.code===code)??servers.find(entry=>entry.code===preferred)??null;
 const fresh=!!snapshot&&!serverError&&Math.max(now,Date.now())-snapshot.fetchedAt<90_000;
 const stats=fresh&&server?.active&&!server.statsError?server.stats:null;
 const status=serverError||snapshot&&!fresh?'Spojení nedostupné':!snapshot?'Načítám server…':
  !server?'Žádný dostupný server':!server.active?'Server mimo provoz':!stats?'Provozní údaje nedostupné':'Online';
 const flag=server?serverFlag(server):null;
 const found=!!game.result?.install;
 const showFolder=!game.loading&&!found&&(!!game.result||!!game.error);
 const gameStatus=game.loading||!game.result&&!game.error?'Hledám SimRail…':found?'SimRail je nainstalovaný':
  game.result?'SimRail se nepodařilo najít':'Stav instalace nelze ověřit';
 return <div className="home-overview">
  <section className="home-overview-hero" aria-labelledby="home-overview-title">
   <img src={hero.image} alt={hero.name}/>
   <div className="home-overview-copy">
    <h1 id="home-overview-title">Připraveno k jízdě</h1>
    <p role="status">{gameStatus}</p>
    <div className="home-overview-actions">
     <button className="button button-primary" disabled={game.launching||game.loading} onClick={()=>void game.launch()}><Play size={17} fill="currentColor"/>{game.launching?'Spouštím…':'Spustit hru'}</button>
     {showFolder&&<button className="button button-secondary" onClick={()=>void game.pickFolder()}><FolderSearch size={17}/>Vybrat složku ručně</button>}
    </div>
    {game.error&&<p role="alert" className="home-overview-error">{game.error}</p>}
   </div>
   <a className="home-overview-photo-credit" href={hero.source} target="_blank" rel="noreferrer">Snímek ze hry ↗</a>
  </section>
  <section className="home-overview-row" aria-label="Výchozí server">
   <div className="home-overview-server">
    <h2>Výchozí server</h2>
    <p>{flag&&<img src={flag} alt=""/>}<strong>{server?.name??'—'}</strong></p>
    <small role="status" data-online={!!stats}>{status}</small>
   </div>
   <dl className="home-overview-counts">
    <div><dt>Hráčské vlaky</dt><dd>{stats?.trainsUser??'—'}</dd></div>
    <div><dt>AI vlaky</dt><dd>{stats?.trainsBot??'—'}</dd></div>
   </dl>
   <button className="button button-secondary" disabled={!fresh||!server?.active} onClick={()=>{if(!server)return;useSelection.getState().set({mode:'live',server:server.code,train:null});navigate('map');}}>Otevřít mapu <ArrowRight size={16}/></button>
  </section>
  <section className="home-overview-row home-overview-news" aria-label="Co je nového">
   <h2>Co je nového <span>v{release.version}</span></h2>
   <p>{release.subtitle}</p>
   <a href="https://github.com/kubiasofficial/simrail-hub/releases" target="_blank" rel="noreferrer">Historie změn <ArrowRight size={15}/></a>
  </section>
 </div>;
}
