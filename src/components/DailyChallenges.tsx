import {useId} from 'react';
import {Award,ArrowRight,CalendarCheck2,Check,LockKeyhole,Timer} from 'lucide-react';
import {useDailyChallengeData} from '@/stores/gameCareer';
import {useNavigation} from '@/stores/navigation';
import {useSettings} from '@/stores/settings';
import type {DailyChallengeId,DailyBadge,DailyGoal} from '@/types/gameStats';
import './dailyChallenges.css';
const defs={distance:{name:'Kilometrový mistr',task:'Kilometry na trati',unit:'km',light:'#c5ffe1',mid:'#4abf94',dark:'#123f37'},score:{name:'Zlatý výkon',task:'Herní body',unit:'bodů',light:'#fff0af',mid:'#ca8a30',dark:'#432615'},dispatcher:{name:'Strážce stanice',task:'Čas výpravčího',unit:'min',light:'#d7ebff',mid:'#709dcc',dark:'#1d3353'}} as const;
const dayLabel=(day:string)=>day.split('-').reverse().join('.');
function BadgeMark({kind,locked=false}:{kind:DailyChallengeId;locked?:boolean}){
 const id=useId(),d=defs[kind];
 const fill=`url(#${id}-fill)`,edge=`url(#${id}-edge)`;
 return <svg className={'daily-medal'+(locked?' locked':'')} viewBox="0 0 80 84" aria-hidden="true" focusable="false">
 <defs><linearGradient id={id+'-fill'} x1="0" y1="0" x2="1" y2="1"><stop stopColor={d.mid}/><stop offset=".42" stopColor={d.dark}/><stop offset="1" stopColor="#10181b"/></linearGradient><linearGradient id={id+'-edge'} x1="0" y1="0" x2=".8" y2="1"><stop stopColor={d.light}/><stop offset=".38" stopColor={d.mid}/><stop offset=".68" stopColor={d.light}/><stop offset="1" stopColor={d.mid}/></linearGradient></defs>
 <path d="M40 3 71 16 75 45 64 66 40 81 16 66 5 45 9 16Z" fill="#071217" stroke="#18252b" strokeWidth="3"/>
 <path d="M40 4 70 17 73 44 62 64 40 78 18 64 7 44 10 17Z" fill={fill} stroke={edge} strokeWidth="2.6"/>
 <path d="M40 10 65 21 68 43 58 60 40 72 22 60 12 43 15 21Z" fill="#101a20" fillOpacity=".45" stroke={d.light} strokeOpacity=".5" strokeWidth=".8"/>
 <path d="M20 17 40 8 60 17M20 65 40 76 60 65" fill="none" stroke={d.light} strokeWidth="1.6" opacity=".8"/>
 <circle cx="40" cy="39" r="22" fill="#0a141c" fillOpacity=".66" stroke={d.mid} strokeWidth="1.2"/>
 <g fill="none" stroke={edge} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
 {kind==='distance'?<><path d="M30 54 37 25M50 54 43 25M27 52h26M31 44h18M33 36h14M35 28h10"/><path d="M27 57h26" strokeWidth="1.3"/></>:kind==='score'?<><path d="m40 23 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill={d.mid} fillOpacity=".3"/><path d="M40 19v-3M20 38h-3M60 38h3" strokeWidth="1.4"/></>:<><path d="M29 56V37l11-12 11 12v19M25 56h30M35 56V44h10v12M27 37h26M33 32h14M40 25V19"/><path d="M35 39h10"/><circle cx="40" cy="20" r="2" fill={d.light}/></>}
 </g>
 <path d="m40 65 3 3-3 3-3-3Z" fill={d.light}/>
 <path d="M16 28v8M64 28v8M16 46v5M64 46v5" stroke={d.light} strokeWidth="1.2" opacity=".7"/>
 </svg>;
}
function BadgeTile({badge}:{badge:DailyBadge}){const d=defs[badge.id];return <div className={'daily-badge-tile '+badge.id} data-earned={badge.count>0}><BadgeMark kind={badge.id} locked={badge.count===0}/><div><strong>{d.name}</strong><small>{badge.count>0?<><span data-no-translate>{badge.count}×</span> Získáno</>:<><LockKeyhole size={12}/> Zamčeno</>}</small>{badge.lastDay&&<small data-no-translate>{dayLabel(badge.lastDay)}</small>}</div></div>;}
export function DailyBadges(){const {daily,connected}=useDailyChallengeData();return <section className="daily-badges" aria-label="Moje odznaky z výzev"><header><Award size={17}/><strong>Moje odznaky</strong>{daily&&!daily.issue&&<span data-no-translate>{daily.badges.filter(b=>b.count>0).length} / 3</span>}</header>{connected&&daily&&daily.issue!=='storage'?<div className="daily-badge-grid">{daily.badges.map(b=><BadgeTile key={b.id} badge={b}/>)}</div>:<p>{!connected?'Pro sběr odznaků propoj Steam v kariéře.':daily?.issue==='storage'?'Odznaky se nepodařilo načíst.':'Načítám odznaky...'}</p>}<small className="daily-private">Soukromé odznaky Hubu; ukládají se pouze v tomto počítači.</small></section>;}
function ChallengeCard({goal}:{goal:DailyGoal}){const d=defs[goal.id],locale=useSettings(s=>s.settings.appLanguage);const scale=goal.id==='distance'?1000:1;
 const fmt=(n:number)=> (n/scale).toLocaleString(locale,{maximumFractionDigits:goal.id==='distance'?1:0});
 const progress=goal.progress===null?null:Math.min(goal.target,goal.progress);
 return <article className={'daily-goal '+goal.id} data-state={goal.state}><BadgeMark kind={goal.id} locked={goal.state!=='completed'}/><div className="daily-goal-body"><strong>{d.task}</strong><div><b data-no-translate>{progress===null?'—':fmt(progress)} / {fmt(goal.target)}</b> <span>{d.unit}</span></div><progress max={goal.target} value={progress??0} aria-label={d.task}/><small>{goal.state==='completed'?<><Check size={14}/> Splněno</>:goal.state==='unavailable'?<>Nelze ověřit změnu</>:goal.state==='waiting'?<><Timer size={14}/> Čeká na první dnešní synchronizaci</>:<>Probíhá</>}</small></div></article>;
}
export function DailyChallengePanel(){const {daily,connected}=useDailyChallengeData();const ready=daily&&!daily.issue;return <section className="daily-panel" aria-label="Denní výzvy"><header><div className="daily-title"><CalendarCheck2 size={26}/><div><span>KAŽDÝ DEN NOVÁ CESTA</span><h2>Denní výzvy</h2></div></div>{ready&&<div className="daily-count"><b data-no-translate>{daily.goals.filter(x=>x.state==='completed').length} / 3</b><small>Splněné výzvy</small></div>}</header>{ready?<><div className="daily-goal-grid">{daily.goals.map(goal=><ChallengeCard key={goal.id} goal={goal}/>)}</div><p className="daily-note">Den <span data-no-translate>{dayLabel(daily.day)}</span> (Praha). Počítá se skutečný přírůstek od první dnes dostupné synchronizace Steamu. Steam může mít zpoždění; nejde o výsledek jednotlivé jízdy. Obnova o půlnoci.</p></>:<p className="daily-note">{!connected?'Pro denní výzvy propoj Steam.':daily?.issue==='clock'?'Datum počítače je dřív než uložený den; výzvy jsou pozastavené.':daily?.issue==='storage'?'Denní výzvy se nepodařilo bezpečně uložit.':'Načítám denní výzvy...'}</p>}<DailyBadges/></section>;}
export function DailyChallengeHome(){const {daily,connected}=useDailyChallengeData(),navigate=useNavigation(s=>s.setPage);return <button type="button" className="daily-home" onClick={()=>navigate('career')}><CalendarCheck2 size={21}/><span><strong>Denní výzvy</strong><small>{!connected?'Propoj Steam':daily&&!daily.issue?<><span data-no-translate>{daily.goals.filter(x=>x.state==='completed').length}/3</span> splněno</>:'Čeká na data'}</small></span><ArrowRight size={16}/></button>;}
