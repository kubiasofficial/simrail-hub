import {useAudioFocus} from '@/stores/audioFocus';
const KEY='simrail:career-sounds:v1',PLAYED='simrail:career-sound:last:v1';
export function careerSoundEnabled(){try{return localStorage.getItem(KEY)!=='off';}catch{return true;}}
export function setCareerSoundEnabled(enabled:boolean){try{localStorage.setItem(KEY,enabled?'on':'off');}catch{}}
let lastPlayed='';
export function playCareerReward(id:string,achievement:boolean){
 // Mark the award once regardless of muted setting or speech state. Do not replay old XP.
 try{if(lastPlayed===id||sessionStorage.getItem(PLAYED)===id)return ()=>{};sessionStorage.setItem(PLAYED,id);}catch{if(lastPlayed===id)return ()=>{};}
 lastPlayed=id;
 if(!careerSoundEnabled()||useAudioFocus.getState().count>0)return ()=>{};
 const a=new Audio(new URL('./assets/career-sounds/'+(achievement?'achievement.wav':'xp.wav'),window.location.href).href);
 a.volume=achievement ? .22 : .18;let disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;off();a.pause();a.removeAttribute('src');a.load();};
 // A new railway announcement has priority over the optional reward sound.
 const off=useAudioFocus.subscribe(s=>{if(s.count>0)dispose();});
 a.addEventListener('ended',dispose,{once:true});a.addEventListener('error',dispose,{once:true});void a.play().catch(dispose);
 return dispose;
}
