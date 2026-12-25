import type {CareerTotals} from './career';
export const ACHIEVEMENTS = [
 {id:'first-ride',name:'První výprava',group:'Strojvedoucí',tier:'Bronz',color:'#b87542',goal:'1 ověřená jízda',metric:'rides',amount:1},
 {id:'100-km',name:'Sto kilometrů',group:'Strojvedoucí',tier:'Stříbro',color:'#91afc8',goal:'100 ověřených km',metric:'metres',amount:100000},
 {id:'1000-km',name:'Železniční veterán',group:'Strojvedoucí',tier:'Zlato',color:'#dfaa49',goal:'1 000 ověřených km',metric:'metres',amount:1000000},
 {id:'first-duty',name:'První služba',group:'Výpravčí',tier:'Bronz',color:'#b87542',goal:'1 ověřená směna',metric:'duties',amount:1},
 {id:'signal-master',name:'Pán návěstidel',group:'Výpravčí',tier:'Stříbro',color:'#91afc8',goal:'10 hodin ověřené služby',metric:'dutySeconds',amount:36000},
 {id:'guardian',name:'Strážce provozu',group:'Výpravčí',tier:'Zlato',color:'#dfaa49',goal:'100 hodin ověřené služby',metric:'dutySeconds',amount:360000},
 {id:'universal',name:'Univerzál',group:'Kariéra',tier:'Speciální',color:'#4bcba2',goal:'1 jízda a 1 směna',metric:'universal',amount:2},
 {id:'master',name:'Mistr kolejí',group:'Kariéra',tier:'Epický',color:'#8d9cfb',goal:'Úroveň 10',metric:'xp',amount:4500},
 {id:'legend',name:'Železniční legenda',group:'Kariéra',tier:'Legendární',color:'#f6b74b',goal:'Úroveň 50',metric:'xp',amount:24500}
] as const;
export type AchievementDefinition=typeof ACHIEVEMENTS[number];
export type AchievementId=AchievementDefinition['id'];
export const achievementIds=new Set<string>(ACHIEVEMENTS.map(a=>a.id));
export interface CareerAchievement{id:AchievementId;unlockedAt:number;runId:string}
const format=(n:number)=>n.toLocaleString('cs-CZ',{maximumFractionDigits:1});
export function achievementProgress(a:AchievementDefinition,t:CareerTotals){
 const value=a.metric==='universal'?Math.min(1,t.rides)+Math.min(1,t.duties):t[a.metric];
 const current=Math.min(a.amount,Math.max(0,value));
 const fmt=(n:number)=>a.metric==='metres'?format(n/1000):a.metric==='dutySeconds'?format(n/3600):format(n);
 const unit=a.metric==='metres'?' km':a.metric==='dutySeconds'?' h':a.metric==='xp'?' XP':'';
 return {percent:100*current/a.amount,label:fmt(current)+' / '+fmt(a.amount)+unit};
}
