import {isChristmasPhase,isNewYearPhase} from '@/services/winter';
import {DiscordAccountButton} from './DiscordAccountButton';
import {useNavigation,type PageId} from '@/stores/navigation';
import {LanguageMenu} from '@/components/LanguageMenu';
import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Square, Copy, X, ChevronDown, Settings, Menu, Info } from 'lucide-react';

import {useWinter} from './WinterHome';
import {TutorialDialog} from './TutorialDialog';

const primaryPages:{id:PageId;label:string}[]=[
  {id:'home',label:'Domů'},{id:'servers',label:'Servery'},{id:'map',label:'Mapa'},{id:'dashboard',label:'Palubní PC'},{id:'dispatch',label:'Výpravní pult'}
];
const morePages:{id:PageId;label:string}[]=[
  {id:'history',label:'Historie a oblíbené'},{id:'categories',label:'Kategorie vlaků'},
  {id:'dlc',label:'Dostupná DLC'},{id:'mods',label:'Rozšíření launcheru'}
];

export function TitleBar() {
  const winter=useWinter();
  const page=useNavigation(s=>s.page),navigate=useNavigation(s=>s.setPage);
  const more=useRef<HTMLDivElement>(null);
  const moreButton=useRef<HTMLButtonElement>(null);
  const morePanelId=useId();
  const [moreOpen,setMoreOpen]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const [maximized, setMaximized] = useState(false);
  const [fixtures, setFixtures] = useState(false);
  const [testChannel,setTestChannel]=useState(false);
  const [version,setVersion]=useState('');

  useEffect(() => {
    const api = window.simrailHub;
    if (!api) return;
    void api.getAppInfo().then(info=>{setTestChannel(info.channel==='test');setVersion(info.version);}).catch(()=>undefined);
    void api.call('diag:info').then((d) => setFixtures(d.fixtures)).catch(() => undefined);
    void api.getWindowState().then((s) => setMaximized(s.maximized));
    return api.onWindowStateChanged((s) => setMaximized(s.maximized));
  }, []);

  useEffect(()=>{
    if(!moreOpen)return;
    function closeOutside(event: PointerEvent){
      if(event.target instanceof Node&&!more.current?.contains(event.target))setMoreOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent){
      if(event.key!=='Escape')return;
      setMoreOpen(false);
      if(more.current?.contains(document.activeElement)){
        event.preventDefault();
        moreButton.current?.focus();
      }
    }
    document.addEventListener('pointerdown',closeOutside,true);
    document.addEventListener('keydown',closeOnEscape);
    return ()=>{
      document.removeEventListener('pointerdown',closeOutside,true);
      document.removeEventListener('keydown',closeOnEscape);
    };
  },[moreOpen]);

  const btn = 'v2-window-button no-drag';

  return (
    <header className="v2-titlebar drag" data-home={page==='home'||undefined}>
      <div className="v2-brand">
        <>{page==='home'&&<svg className="v2-home-brand-mark" viewBox="0 0 270 57" fill="none" aria-hidden="true"><path d="M4 28h152c29 0 47-23 74-23h36M4 40h152m0-12c29 0 47 23 74 23h36" stroke="currentColor" strokeWidth="5"/><circle cx="156" cy="28" r="7" fill="currentColor"/></svg>}<span>SimRail Hub</span></>{isChristmasPhase(winter)&&<span className="winter-star" aria-hidden="true">❄</span>}
        {isNewYearPhase(winter)&&<span className="winter-star new-year-star" aria-hidden="true">&#10022;</span>}
        {testChannel&&<small title={'Verze '+version}>TEST</small>}
        {fixtures&&<small className="v2-fixtures-badge">Ukázková data</small>}
      </div>
      <nav className="v2-main-nav no-drag" aria-label="Hlavní navigace">
        {testChannel?<><button type="button" className="v2-menu-toggle" aria-current={page==='menu'?'page':undefined} onClick={()=>navigate('menu')}><Menu size={22} aria-hidden="true"/> Menu</button><button type="button" className="v2-info-toggle" aria-label="Nápověda" title="Nápověda" aria-haspopup="dialog" onClick={()=>setHelpOpen(true)}><Info size={20} aria-hidden="true"/></button></>:primaryPages.map(item=><button key={item.id} aria-current={page===item.id?'page':undefined} onClick={()=>navigate(item.id)}>{item.label}</button>)}
      </nav>
      <div className="v2-window-controls">
        {!testChannel&&<div ref={more} className="v2-more no-drag">
          <button ref={moreButton} type="button" className="v2-more-toggle" aria-expanded={moreOpen} aria-controls={morePanelId} onClick={()=>setMoreOpen(open=>!open)}>
            Více <ChevronDown size={14} aria-hidden="true"/>
          </button>
          <nav id={morePanelId} className="v2-more-panel" aria-label="Další stránky" hidden={!moreOpen}>
            {morePages.map(item=><button key={item.id} aria-current={page===item.id?'page':undefined} onClick={()=>{navigate(item.id);setMoreOpen(false);moreButton.current?.focus();}}>{item.label}</button>)}
          </nav>
        </div>}
        <DiscordAccountButton/><LanguageMenu/>
        <button className={btn} aria-label="Nastavení" aria-current={page==='settings'?'page':undefined} onClick={()=>navigate('settings')}><Settings size={17}/></button>
        <button className={btn} aria-label="Minimalizovat" onClick={() => void window.simrailHub?.minimize()}>
          <Minus size={15} />
        </button>
        <button
          className={btn}
          aria-label={maximized ? 'Obnovit velikost okna' : 'Maximalizovat'}
          onClick={() => void window.simrailHub?.toggleMaximize().then((s) => setMaximized(s.maximized))}
        >
          {maximized ? <Copy size={13} /> : <Square size={12} />}
        </button>
        <button className={`${btn} hover:!bg-red-600`} aria-label="Zavřít" onClick={() => void window.simrailHub?.close()}>
          <X size={16} />
        </button>
      </div>
      {testChannel&&helpOpen&&<TutorialDialog page={page} close={()=>setHelpOpen(false)}/>}
    </header>
  );
}
