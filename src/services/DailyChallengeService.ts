import type {DailyBadge,DailyChallengeId,DailyChallengeStatus,DailyGoal,GameStats} from '../types/gameStats';

type Db={getKv(key:string):string|null;setKv(key:string,value:string):void};
type Metric={baseline:number;last:number;stamp:number;awarded:boolean;blocked:boolean};
type Saved={day:string;metrics:Partial<Record<DailyChallengeId,Metric>>;badges:DailyBadge[]};
const ids:DailyChallengeId[]=['distance','score','dispatcher'];
const fields={distance:'distanceMetres',score:'score',dispatcher:'dispatcherMinutes'} as const;
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit'});
export function challengeDay(epoch:number):string{
 const parts=Object.fromEntries(dateFormatter.formatToParts(new Date(epoch)).map(p=>[p.type,p.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
export function dailyTargets(day:string):Record<DailyChallengeId,number>{
 const alternate=Math.floor(Date.parse(day+'T00:00:00Z')/86400000)%2===0;
 return {distance:alternate?50_000:100_000,score:2000,dispatcher:alternate?30:60};
}
const validNumber=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const validStamp=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=8.64e15;
const validDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'));
const emptyBadges=():DailyBadge[]=>ids.map(id=>({id,count:0,lastDay:null}));
function validate(value:unknown):value is Saved{
 if(!value||typeof value!=='object')return false;
 const s=value as Saved;
 if(!validDay(s.day)||!s.metrics||typeof s.metrics!=='object'||Array.isArray(s.metrics)||!Array.isArray(s.badges)||s.badges.length!==ids.length)return false;
 return ids.every(id=>{
  const badge=s.badges.find(b=>b?.id===id),m=s.metrics[id];
  return !!badge&&validNumber(badge.count)&&(badge.lastDay===null||validDay(badge.lastDay)&&badge.lastDay<=s.day)&&
   (!m||(validNumber(m.baseline)&&validNumber(m.last)&&m.last>=m.baseline&&validStamp(m.stamp)&&challengeDay(m.stamp)===s.day&&typeof m.awarded==='boolean'&&typeof m.blocked==='boolean'));
 });
}
function snapshot(day:string,s:Saved|null,issue:DailyChallengeStatus['issue']=null):DailyChallengeStatus{
 const targets=dailyTargets(day);
 const goals:DailyGoal[]=ids.map(id=>{
  const m=s?.day===day&&!issue?s.metrics[id]:undefined;
  return {id,target:targets[id],progress:m?Math.min(targets[id],m.last-m.baseline):null,state:issue?'unavailable':m?.awarded?'completed':m?.blocked?'unavailable':m?'active':'waiting'};
 });
 return {day,goals,badges:s?.badges.map(b=>({...b}))??emptyBadges(),issue};
}
/** Local, account-scoped challenges. The Steam cache is cumulative and may be late.
 * Start each metric at the first valid cache observation for that Prague calendar day;
 * accept a later observation on that same day only. Never assign a specific trip or
 * backfill an earlier day. Store the badge award and progress atomically in one KV. */
export class DailyChallengeService{
 constructor(private db:Db,private now=Date.now,private key='steam.daily-challenges.v1'){}
 observe(account:string|null,stats:GameStats|null):DailyChallengeStatus|null{
  if(!account||!/^7656\d{13}$/.test(account))return null;
  const now=this.now(),day=challengeDay(now),key=this.key+':'+account;
  let saved:Saved|null=null;
  try{const raw=this.db.getKv(key);if(raw!==null){const value:unknown=JSON.parse(raw);if(!validate(value))return snapshot(day,null,'storage');saved=value;}}catch{return snapshot(day,null,'storage');}
  if(saved&&saved.day>day)return snapshot(day,saved,'clock');
  const current:Saved=saved?.day===day?structuredClone(saved):{day,metrics:{},badges:saved?.badges.map(b=>({...b}))??emptyBadges()};
  const before=JSON.stringify(saved);
  const stamp=stats?.updatedAt;
  if(stats&&validStamp(stamp)&&stamp<=now&&challengeDay(stamp)===day){
   const targets=dailyTargets(day);
   for(const id of ids){
    const value=stats[fields[id]];if(!validNumber(value))continue;
    const m=current.metrics[id];
    if(!m){current.metrics[id]={baseline:value,last:value,stamp,awarded:false,blocked:false};continue;}
    if(stamp<=m.stamp||m.blocked||m.awarded)continue;
    m.stamp=stamp;
    if(value<m.last){m.blocked=true;continue;} // counter reset: do not infer missing gains
    m.last=value;
    if(value-m.baseline>=targets[id]){m.awarded=true;const badge=current.badges.find(b=>b.id===id)!;if(badge.lastDay!==day){badge.count++;badge.lastDay=day;}}
   }
  }
  try{const rendered=JSON.stringify(current);if(rendered!==before)this.db.setKv(key,rendered);}catch{return snapshot(day,saved,'storage');}
  return snapshot(day,current);
 }
}
