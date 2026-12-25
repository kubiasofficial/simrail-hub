import type {CSSProperties} from 'react';
import {Lock,Award} from 'lucide-react';
import {ACHIEVEMENTS,achievementProgress,type AchievementDefinition} from '@/types/careerAchievements';
import type {CareerData} from '@/types/career';
import './achievements.css';
const icon=(a:AchievementDefinition)=>new URL('./assets/achievements/'+a.id+'.svg',window.location.href).href;
const date=(n:number)=>new Date(n).toLocaleDateString('cs-CZ');
export function AchievementGallery({data}:{data:CareerData}){
 const earned=data.achievements??[],byId=new Map(earned.map(x=>[x.id,x]));
 return <details className="achievement-gallery">
  <summary><span><Award size={20}/> Sbírka železničních odznaků</span><strong>{earned.length} / {ACHIEVEMENTS.length}</strong></summary>
  <div className="achievement-intro">Odměny se odemykají za skutečně vyhodnocené jízdy a směny. Celá sbírka je soukromá a zdarma.</div>
  {(['Strojvedoucí','Výpravčí','Kariéra'] as const).map(group=><section className="achievement-group" key={group}><h4>{group}</h4><div className="achievement-grid">{ACHIEVEMENTS.filter(a=>a.group===group).map(a=>{
   const hit=byId.get(a.id),p=achievementProgress(a,data.totals);
   return <article className="achievement-card" key={a.id} data-locked={!hit} style={{'--badge-accent':a.color} as CSSProperties}>
    <div className="achievement-icon"><img src={icon(a)} alt="" />{!hit&&<span className="achievement-lock"><Lock size={13}/></span>}</div>
    <div className="achievement-info"><small className="achievement-tier">{a.tier}</small><strong>{a.name}</strong><small>{a.goal}</small>
     {hit?<span className="achievement-date">Získáno {date(hit.unlockedAt)}</span>:<><div className="achievement-progress"><i style={{width:p.percent+'%'}}/></div><span className="achievement-date">{p.label}</span></>}
    </div>
   </article>;
  })}</div></section>)}
 </details>;
}
export function NewAchievements({data,runId}:{data:CareerData;runId:string}){
 const ids=new Set((data.achievements??[]).filter(a=>a.runId===runId).map(a=>a.id)),newOnes=ACHIEVEMENTS.filter(a=>ids.has(a.id));
 if(!newOnes.length)return null;
 return <section className="achievement-award" aria-label="Nové odznaky"><b>{newOnes.length===1?'NOVÝ ODZNAK!':'NOVÉ ODZNAKY!'}</b><div>{newOnes.map(a=><article key={a.id} style={{'--badge-accent':a.color} as CSSProperties}><img src={icon(a)} alt=""/><strong>{a.name}</strong><span>{a.tier}</span></article>)}</div></section>;
}
