import {useState} from 'react';
import {BookOpen,ChevronRight,CircleHelp,Check} from 'lucide-react';
import {AppDialog} from './AppDialog';
import type {PageId} from '@/stores/navigation';
import {tutorialSection,tutorialSections} from './tutorialSections';
import '@/styles/tutorial.css';

export function TutorialDialog({page,close}:{page:PageId;close:()=>void}){
 const [selected,setSelected]=useState<PageId>(page);
 const section=tutorialSection(selected);
 return <AppDialog title="Nápověda SimRail Hub" close={close} className="hub-tutorial">
  <div className="tutorial-intro"><BookOpen size={22} aria-hidden="true"/><p>Vyber sekci nebo pokračuj v nápovědě k aktuální stránce.</p></div>
  <div className="tutorial-layout">
   <nav className="tutorial-sections" aria-label="Sekce nápovědy">{tutorialSections.filter(item=>item.id!=='admin'||page==='admin').map(item=><button type="button" key={item.id} aria-current={selected===item.id?'page':undefined} onClick={()=>setSelected(item.id)}><span>{item.label}</span><ChevronRight size={16} aria-hidden="true"/></button>)}</nav>
   <article className="tutorial-detail" aria-live="polite">
    <div className="tutorial-detail-icon"><CircleHelp size={32} aria-hidden="true"/></div>
    <h3>{section.label}</h3>
    <p>{section.description}</p>
   </article>
  </div>
  <footer className="tutorial-footer"><button type="button" onClick={close}><Check size={18} aria-hidden="true"/> Rozumím</button></footer>
 </AppDialog>;
}
