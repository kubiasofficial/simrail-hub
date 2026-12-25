import type {CSSProperties} from 'react';
import {useEffect,useState} from 'react';
import type {Winter} from '@/services/winter';
import {useSettings} from '@/stores/settings';
import '../styles/newYear.css';

const units=['Dnů','Hodin','Minut','Sekund'] as const;
function NewYearCountdown({target,year}:{target:number;year:number}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const seconds=Math.max(0,Math.ceil((target-now)/1000));
 const values=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];
 return <div className="new-year-count" role="timer"><strong><span>Do roku</span> <span data-no-translate>{year}</span></strong><div className="new-year-count-boxes">{units.map((unit,i)=><div key={unit}><b data-no-translate>{String(values[i]).padStart(2,'0')}</b><span>{unit}</span></div>)}</div></div>;
}
function YearMark({year,before,animate}:{year:number;before:boolean;animate:boolean}){
 const old=String(year-1),next=String(year);
 let same=0;while(same<Math.min(old.length,next.length)&&old[same]===next[same])same++;
 if(!before||!animate)return <div className="new-year-mark" aria-hidden="true" data-year={before?old:next}>{before?old:next}</div>;
 return <div className="new-year-mark" aria-hidden="true" data-year={next}><span>{next.slice(0,same)}</span><span className="new-year-flip"><span className="new-year-old">{old.slice(same)}</span><span className="new-year-next">{next.slice(same)}</span></span></div>;
}
const sparks=Array.from({length:36},(_,i)=>({x:((i*71)%997)/997*100,y:((i*173)%991)/991*100,delay:-(i%12)*.97,duration:7+(i%6)*1.8,size:1.6+i%3*.65}));
const fireworkCenters=[{x:16,y:26,delay:0},{x:84,y:19,delay:1.1},{x:68,y:17,delay:2.1}];
function Fireworks(){
 return <div className="new-year-fireworks" aria-hidden="true">{fireworkCenters.map((f,i)=><div className="new-year-burst" key={i} style={{left:f.x+'%',top:f.y+'%',animationDelay:f.delay+'s'} as CSSProperties}>{Array.from({length:18},(_,j)=><i key={j} style={{transform:'rotate('+j*20+'deg) translateY(-'+(j%3===0?62:46)+'px)'} as CSSProperties}/>)}</div>)}</div>;
}
export function NewYearScene({season,motion}:{season:Winter;motion:boolean}){
 const particles=useSettings(s=>s.settings.winter.snow);
 const before=season.phase==='december'||season.phase==='eve';
 return <div className="new-year-scene" data-motion={motion}>
   <div className="new-year-halo"/>
   {before&&<div className="v2-home-year-transition" aria-hidden="true">{season.targetYear-1} → {season.targetYear}</div>}
   <YearMark year={season.targetYear} before={before} animate={motion}/>
   <div className="new-year-foreground"/>
   {particles&&<div className="new-year-sparks" aria-hidden="true">{sparks.map((s,i)=><i key={i} style={{left:s.x+'%',top:s.y+'%',width:s.size,height:s.size,animationDelay:s.delay+'s',animationDuration:s.duration+'s'} as CSSProperties}/>)}</div>}
   {before&&season.target&&<NewYearCountdown target={season.target} year={season.targetYear}/>}
   {motion&&season.celebrate&&<Fireworks/>}
   <div className="new-year-line"/>
 </div>;
}
