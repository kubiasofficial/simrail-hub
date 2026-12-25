import {DiscordHomeWelcome} from '@/components/DiscordHomeWelcome';
import {useEffect,useState,type CSSProperties} from 'react';
import {homePhoto} from '@/services/homeBackground';
import {isChristmasPhase,isNewYearPhase} from '@/services/winter';
import {FolderSearch,Play,RefreshCw} from 'lucide-react';
import {useGame} from '@/stores/game';
import {useAutomaticUpdates} from '@/stores/automaticUpdates';

import {useWinter,WinterScene,WinterGreeting} from '@/components/WinterHome';

let startupShown=false;

export function HomePage() {
  const season=useWinter();
  const [startup]=useState(()=>!startupShown);
  const [background]=useState(()=>{
    try{return homePhoto(window.localStorage);}catch{return homePhoto(null);}
  });
  // Custom-property URLs otherwise resolve relative to the bundled stylesheet, not Home.
  const newYear=isNewYearPhase(season);
  const displayBackground=newYear?'platform':background;
  const backgroundUrl=new URL('./assets/home/rotation/'+displayBackground+'.webp',window.location.href).href;
  const backgroundStyle={'--home-background':'url('+JSON.stringify(backgroundUrl)+')'} as CSSProperties;
  useEffect(()=>{startupShown=true;},[]);
  const {detect,launch,pickFolder,result,error,loading,launching}=useGame();
  const update=useAutomaticUpdates(s=>s.state);
  const checkUpdates=useAutomaticUpdates(s=>s.check);
  const busy=update?.status==='checking'||update?.status==='downloading'||update?.status==='ready';
  useEffect(()=>{void detect();},[detect]);

  return <section className="v2-home" data-winter={season?.phase} data-new-year={newYear||undefined} data-startup={startup} data-background={displayBackground} style={backgroundStyle} aria-labelledby="v2-home-title">
    {season&&<WinterScene season={season}/>}
    <DiscordHomeWelcome/>
    <div className="v2-home-content">
      <svg className="v2-track-logo" viewBox="0 0 270 57" fill="none" aria-hidden="true">
        <defs><clipPath id="home-track-sweep"><rect className="v2-track-sweep" x="-38" width="38" height="57"/></clipPath></defs>
        <g id="home-track-mark">
        <path d="M4 28h152c29 0 47-23 74-23h36M4 40h152m0-12c29 0 47 23 74 23h36" stroke="currentColor" strokeWidth="5"/>
        <circle cx="156" cy="28" r="7" fill="currentColor" stroke="#14241e" strokeWidth="2"/>
        </g>
        {startup&&<use className="v2-track-shine" href="#home-track-mark" clipPath="url(#home-track-sweep)"/>}
        {isChristmasPhase(season)&&<g transform="translate(234 -3) rotate(14)"><path fill="#b82330" d="M0 5 Q3 -39 39 -8 L47 1 Q33 -6 29 5Z"/><rect x="-3" y="0" width="36" height="9" rx="4" fill="white"/><circle cx="47" cy="1" r="6" fill="white"/></g>}
        {newYear&&<g className="new-year-logo-sparks" fill="#F7D587"><path d="M253 -22 258 -10 270 -5 258 0 253 12 248 0 236 -5 248 -10Z"/><path fill="#FFF1BA" d="M232 -24 234 -19 239 -17 234 -15 232 -10 230 -15 225 -17 230 -19Z"/></g>}
      </svg>
      <h1 id="v2-home-title">SimRail Hub</h1>
      {season&&<WinterGreeting phase={season.phase}/>}
      <div className="v2-home-actions">
        {result?.install
          ? <button className="v2-action v2-action-primary" disabled={loading||launching} onClick={()=>void launch()}><Play size={22} fill="currentColor"/>{launching?'Spouštím…':'Spustit hru'}</button>
          : <button className="v2-action v2-action-primary" disabled={loading||!result&&!error} onClick={()=>void pickFolder()}><FolderSearch size={22}/>{loading||!result&&!error?'Hledám SimRail…':'Vybrat složku SimRailu'}</button>}
        <button className="v2-action" disabled={busy} onClick={()=>void checkUpdates()}><RefreshCw size={22}/>Zkontrolovat aktualizace</button>
      </div>
      <a className="v2-home-discord" href="https://discord.gg/jg2rxtZ68W" target="_blank" rel="noreferrer">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.5 5.2a17 17 0 0 0-4-1.2l-.5 1a15 15 0 0 0-6 0l-.5-1a17 17 0 0 0-4 1.2A17 17 0 0 0 2 17a16 16 0 0 0 5 2.6l1-1.7-1.6-.8.4-.3a12 12 0 0 0 10.4 0l.4.3-1.6.8 1 1.7a16 16 0 0 0 5-2.6 17 17 0 0 0-2.5-11.8ZM8.7 14.8c-1 0-1.7-.8-1.7-1.8s.7-1.8 1.7-1.8 1.7.8 1.7 1.8-.7 1.8-1.7 1.8Zm6.6 0c-1 0-1.7-.8-1.7-1.8s.7-1.8 1.7-1.8 1.7.8 1.7 1.8-.7 1.8-1.7 1.8Z"/></svg>
        Komunitní Discord <span aria-hidden="true">↗</span>
      </a>
      {!loading&&!result?.install&&(result||error)&&<p className="v2-home-status">SimRail nebyl nalezen. Vyber složku, ve které je hra nainstalovaná.</p>}
      {error&&<p className="v2-home-status" role="alert">{error}</p>}
      {update&&update.status!=='idle'&&update.status!=='downloading'&&update.status!=='ready'&&<p className="v2-home-status" data-status={update.status} role="status">{update.message}</p>}
    </div>
  </section>;
}
