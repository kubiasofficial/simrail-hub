import {useEffect,useRef,useState} from 'react';
import {useSettings} from '@/stores/settings';
import {winter,type Winter} from '@/services/winter';
import {paint} from './winterArt';
import '../styles/winter.css';

export function useWinter(){
  const enabled=useSettings(s=>s.loaded && s.settings.winter.enabled);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if(!enabled)return;
    let id:number;
    const sync=()=>{
      const current=Date.now();
      setNow(current);
      clearTimeout(id);
      id=window.setTimeout(sync,60000-current%60000);
    };
    sync();
    document.addEventListener('visibilitychange',sync);
    return ()=>{clearTimeout(id);document.removeEventListener('visibilitychange',sync)};
  },[enabled]);
  return enabled?winter(now):null;
}

export function WinterGreeting({phase}:{phase:Winter['phase']}){
  const text=phase==='newYear'?'Šťastný nový rok!':phase==='winter'?'Šťastnou cestu!':
    phase==='december'||phase==='eve'?'Šťastnou cestu do nového roku!':'Veselé Vánoce a šťastnou cestu!';
  return <p className="winter-greeting">{text}</p>;
}

function Countdown({target,advent}:{target:number;advent:boolean}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const id=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(id);
  },[]);
  const seconds=Math.max(0,Math.ceil((target-now)/1000));
  return <div className="winter-count" role="timer">
    <strong>{advent?'Do Štědrého dne':'Do nového roku'}</strong>
    {['Dní','Hodin','Minut','Sekund'].map((unit,i)=><span key={unit}>
      <b>{String(Math.floor(seconds/[86400,3600,60,1][i])%[100,24,60,60][i]).padStart(2,'0')}</b>{unit}
    </span>)}
  </div>;
}

// Keep a snapshot, since resizing a hidden Electron window can clear its canvas.
const sprites=new Map<string|number,string>();
function sprite(kind:Parameters<typeof paint>[1]){
  const cached=sprites.get(kind);
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=kind==='tree'?[300,340]:kind==='lights'?[1440,68]:[890,66];
  paint(canvas,kind);
  const url=canvas.toDataURL();
  sprites.set(kind,url);
  return url;
}

function Train(){
  const first=useRef(true);
  const [kind,setKind]=useState<0|1|2>(0);
  return <img alt="" key={kind} src={sprite(kind)} width={890} height={66} className="winter-train"
    data-train={['ED250','EU07','ET22'][kind]} style={{animationDuration:[15,19,23][kind]+'s',animationDelay:first.current?'-8s':'var(--winter-delay)'}}
    onAnimationEnd={e=>{
      e.currentTarget.parentElement?.style.setProperty('--winter-delay',(1+Math.random()*4)+'s');
      first.current=false;setKind(k=>k===0?1:k===1?2:0)}}/>;
}

function Snow(){
  const [backgroundImage]=useState(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=600;
    const ctx=canvas.getContext('2d')!;
    for(let i=0;i<65;i++){
      ctx.fillStyle='rgba(245,250,255,'+(.25+Math.random()*.55)+')';
      ctx.beginPath();ctx.arc(Math.random()*600,Math.random()*600,.6+Math.random()**3*1.9,0,Math.PI*2);ctx.fill();
    }
    return 'url('+canvas.toDataURL()+')';
  });
  return <div aria-hidden="true" className="winter-snow" style={{backgroundImage}}/>;
}

export function WinterScene({season}:{season:Winter}){
  const {winter:options,animations}=useSettings(s=>s.settings);
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setReduced(query.matches);
    query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const motion=animations&&!reduced;
  return <div className="winter-scene" data-motion={motion}>
    <img alt="" src={sprite('lights')} width="1440" height="68" className="winter-lights"/>
    <img alt="" src={sprite('tree')} width="300" height="340" className="winter-tree"/>
    {options.trains&&<><div className="winter-rail"/><Train/></>}
    {options.snow&&<Snow/>}
    {season.target&&<Countdown target={season.target} advent={season.phase==='advent'}/>}
    {motion&&season.phase==='eve'&&<div className="winter-fireworks" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{transform:'rotate('+i*22.5+'deg) translateY(-45px)'}}/>)}</div>}
  </div>;
}
