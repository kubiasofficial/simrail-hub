import '../styles/serversV2.css';
import {serverFlag} from '@/services/serverFlags';
import { useMemo, useState, useCallback, useEffect, memo } from 'react';
import { RefreshCw, Search, TriangleAlert, Globe2, Star, ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { useSelection } from '@/stores/selection';
import { useNavigation } from '@/stores/navigation';
import { useServers } from '@/stores/servers';
import { useSettings } from '@/stores/settings';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import type { ServerRow } from '@/types/servers';
import { sortServers } from '@/services/serverPrefs';

type Filter = 'all' | 'active' | 'inactive';

function regionLabel(region: string) {
  if(region==='Europe')return 'Evropa';
  if(region==='North_America')return 'Severní Amerika';
  return region;
}

function serverLanguage(server: ServerRow) {
  const language=server.language??/\(([^)]+)\)/.exec(server.name)?.[1];
  if(language?.startsWith('International'))return 'Mezinárodní';
  if(language==='Czech')return 'Česky';
  return language??null;
}

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  return s < 60 ? `před ${s} s` : `před ${Math.round(s / 60)} min`;
}

export function ServersPage() {
  const { snapshot, error, loading, refresh } = useServers();
  const [favorites,setFavorites]=useState<string[]>(()=>{try{const v=JSON.parse(localStorage.getItem('simrail:favorites:v1')??'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,50):[];}catch{return [];}});
  const toggleFavorite=useCallback((code:string)=>setFavorites(current=>{const next=current.includes(code)?current.filter(x=>x!==code):[...current,code];try{localStorage.setItem('simrail:favorites:v1',JSON.stringify(next));}catch{}return next;}),[]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [onlyFavorites,setOnlyFavorites]=useState(false);
  const [region, setRegion] = useState('all');
  const [expiredAt,setExpiredAt]=useState<number|null>(null);
  const [auto, setAuto] = useState(true);
  const refreshSeconds = useSettings((st) => st.settings.dataRefreshSeconds);
  const sharePresence=useSettings(st=>st.settings.shareLauncherPresence);
  const [presenceCount,setPresenceCount]=useState<number|null>(null);
  useEffect(()=>{
    if(!sharePresence){setPresenceCount(null);return;}
    let active=true;
    const refreshPresence=async()=>{
      try{
        const count=await window.simrailHub?.call('presence:count');
        if(active)setPresenceCount(count??null);
      }catch{if(active)setPresenceCount(null);}
    };
    void refreshPresence();
    const timer=setInterval(()=>void refreshPresence(),5000);
    return()=>{active=false;clearInterval(timer);};
  },[sharePresence]);

  const tick = useCallback(() => { void refresh(false); }, [refresh]);
  useAutoRefresh(tick, refreshSeconds * 1000, auto);
  const fresh=!!snapshot&&!error&&expiredAt!==snapshot.fetchedAt&&Date.now()-snapshot.fetchedAt<90_000;
  useEffect(()=>{
    if(!snapshot)return;
    const id=setTimeout(()=>setExpiredAt(snapshot.fetchedAt),Math.max(0,snapshot.fetchedAt+90_000-Date.now()));
    return()=>clearTimeout(id);
  },[snapshot]);

  const regions = useMemo(
    () => [...new Set((snapshot?.servers ?? []).map((s) => s.region).filter((r): r is string => !!r))].sort(),
    [snapshot]
  );
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortServers(snapshot?.servers ?? []).filter((s: ServerRow) =>
      (!onlyFavorites||favorites.includes(s.code)) &&
      (filter === 'all' || fresh&&s.reportedActive!==null&&(filter === 'active') === s.active) &&
      (region === 'all' || s.region === region) &&
      (!q || `${s.name} ${s.code} ${s.region ?? ''} ${s.region?regionLabel(s.region):''} ${serverLanguage(s)??''}`.toLowerCase().includes(q)));
  }, [snapshot, query, filter, region,onlyFavorites,favorites,fresh]);
  const favoriteRows=[...rows].sort((a,b)=>Number(favorites.includes(b.code))-Number(favorites.includes(a.code)));

  const field = 'rounded-lg border border-line bg-ink-800 px-3 py-2 text-sm text-slate-200 outline-none focus:border-sky-brand';

  return (
    <section className="v2-servers v2-photo" aria-labelledby="v2-servers-title">
     <div className="v2-servers-content">
      <div className="v2-servers-head">
        <h1 id="v2-servers-title">Servery</h1>
        <div className="v2-server-tools">
          {sharePresence&&presenceCount!==null&&<span className="self-center text-sm">Připojené launchery · <strong>{presenceCount}</strong></span>}
          <button onClick={()=>void refresh(true)} disabled={loading}><RefreshCw size={16}/> Obnovit</button>
          <details className="v2-server-filters">
          <summary><SlidersHorizontal size={16}/> Filtry</summary>
          <div className="v2-server-filter-fields">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className={`${field} w-44 pl-8`} placeholder="Hledat server…" aria-label="Hledat server" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className={field} aria-label="Stav serveru" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">Všechny stavy</option><option value="active">Aktivní</option><option value="inactive">Neaktivní</option>
        </select>
        <select className={field} aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="all">Všechny regiony</option>
          {regions.map((r) => <option key={r} value={r}>{regionLabel(r)}</option>)}
        </select>
        <label className="flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={onlyFavorites} onChange={e=>setOnlyFavorites(e.target.checked)}/>Jen oblíbené servery</label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Automaticky ({refreshSeconds} s)
        </label>
          </div></details>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" />
          <div>{error}{snapshot && <div className="mt-1 text-xs text-amber-200/70">Zobrazena poslední úspěšně načtená data ({ago(snapshot.fetchedAt, Date.now())}).</div>}</div>
        </div>
      )}

      {!snapshot && loading && <p className="text-sm text-slate-400">Načítám servery…</p>}
      {!snapshot && !loading && !error && <p className="text-sm text-slate-400">Zatím nejsou žádná data.</p>}

      {snapshot&&!fresh&&!error&&<p role="status">Zobrazená data jsou zastaralá. Stav serverů je neznámý.</p>}
      {snapshot&&<div className="v2-server-grid">{favoriteRows.map(server=><ServerTile key={server.code} server={server} fresh={fresh} favorite={favorites.includes(server.code)} toggleFavorite={toggleFavorite}/>)}{!rows.length&&<p className="muted">{snapshot.servers.length?'Žádný server neodpovídá filtrům.':'Seznam serverů je prázdný.'}</p>}</div>}
      {snapshot && <p className="text-xs text-slate-500">Zdroj: {snapshot.source} · aktualizováno {ago(snapshot.fetchedAt, Date.now())}. Počet hráčů = vlaky řízené hráči; počet hráčů ve hře API neposkytuje.</p>}
     </div>
    </section>
  );
}

const ServerTile=memo(function ServerTile({server:s,fresh,favorite,toggleFavorite}:{server:ServerRow;fresh:boolean;favorite:boolean;toggleFavorite:(code:string)=>void}){
 const flag=serverFlag(s,true);
 const state=!fresh||s.reportedActive===null?'unknown':s.active?'online':'offline';
 const stats=state==='online'?s.stats:null;
 const language=serverLanguage(s);
 function openMap(){
   useSelection.getState().set({mode:'live',server:s.code,train:null});
   useNavigation.getState().setPage('map');
 }
 return <article className="v2-server-tile">
   <header>
     <div className="v2-server-identity">{flag?<img src={flag} alt=""/>:<Globe2 aria-hidden="true"/>}<h2 data-no-translate>{s.code.toUpperCase()}</h2></div>
     <button className="v2-favorite" aria-label={'Oblíbený server '+s.name} aria-pressed={favorite} onClick={()=>toggleFavorite(s.code)}><Star size={18} fill={favorite?'currentColor':'none'}/></button>
   </header>
   <div className="v2-server-meta"><span>{language??'Jazyk neznámý'}</span>{s.region&&<small>{regionLabel(s.region)}</small>}</div>
   <div className="v2-server-state" data-state={state}>
     <span className="v2-signal" aria-hidden="true"><i/><i/></span>
     <strong>{state==='online'?'Online':state==='offline'?'Offline':'Stav neznámý'}</strong>
   </div>
   {stats&&<dl className="v2-server-stats">
     <div><dt>Strojvedoucí</dt><dd>{stats.trainsUser}</dd></div>
     <div><dt>Dispečeři</dt><dd>{stats.dispatchers}</dd></div>
     <div><dt>Hráčské vlaky</dt><dd>{stats.trainsUser}</dd></div>
     <div><dt>AI vlaky</dt><dd>{stats.trainsBot}</dd></div>
   </dl>}
   {state==='online'&&s.statsError&&<p className="v2-server-stat-error">Statistiky nejsou dostupné.</p>}
   <button className="v2-server-map" disabled={state!=='online'} onClick={openMap}>Otevřít mapu <ArrowUpRight size={15}/></button>
 </article>;
});
