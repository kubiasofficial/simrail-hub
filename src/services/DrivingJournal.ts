import {originDescription} from './takeoverOrigin';
import {randomUUID} from 'node:crypto';
import type {Database} from './Database';
import type {DiscordPayload,DriveSession,DriveSummary,StationDuty,SharedShift,DeliverySummary,DrivingStatus} from '../types/driving';
export type SendResult={kind:'sent';messageId:string}|{kind:'failed';error:string;retryAfterMs?:number}|{kind:'unknown';error:string};
export interface DeliveryContext {id:string;kind:string;manualRevision?:number}
interface Event extends DeliverySummary {manualRevision?:number;key:string;payload:DiscordPayload;retryAt?:number}
interface Stored {schema:1;revision:number;nickname:string;drive:DriveSession|null;shift:SharedShift|null;events:Event[];summaries?:DriveSummary[];duty?:StationDuty|null;duties?:(StationDuty&{endedAt:number})[]}
export const cleanText=(v:unknown,max=150)=>{if(typeof v!=='string')throw Error('Chybí textový údaj.');const s=v.replace(/[\u0000-\u001f\u007f]/g,' ').trim();if(!s||s.length>max)throw Error('Textový údaj je prázdný nebo příliš dlouhý.');return s;};
const markdown=(s:string)=>s.replace(/([\\`*_~|<>])/g,'\\$1').replace(/@/g,'@\u200b');
const field=(name:string,value:string|number)=>({name,value:markdown(String(value)).slice(0,1024),inline:false});
export function discordPayload(title:string,fields:{name:string;value:string;inline?:boolean}[],at:number,color=0x87cdec):DiscordPayload{return {allowed_mentions:{parse:[]},embeds:[{title:markdown(title).slice(0,256),fields,color,timestamp:new Date(at).toISOString(),footer:{text:'SimRail Hub TEST · uživatelem potvrzená evidence, bez ověření účtu Steamu'}}]};}
export class DrivingJournal {
 private state:Stored;private interrupted=false;private busy=false;private timer:ReturnType<typeof setTimeout>|null=null;private closed=false;
 constructor(private db:Pick<Database,'getKv'|'setKv'>,private configured:boolean,private send:(p:DiscordPayload,event:DeliveryContext)=>Promise<SendResult>,private now:()=>number=Date.now,private key='driving.journal.v1'){
  const empty:Stored={schema:1,revision:0,nickname:'',drive:null,shift:null,events:[]};this.state=empty;
  try{const raw=db.getKv(this.key);if(raw&&raw.length<2000000){const s=JSON.parse(raw) as Stored;if(s.schema===1&&Array.isArray(s.events)&&s.events.length<=300&&typeof s.nickname==='string'){this.state={...s,revision:Number.isSafeInteger(s.revision)?s.revision:0};this.interrupted=!!s.drive;for(const e of this.state.events)if(e.state==='sending'){e.state='unknown';e.error='Odesílání přerušil restart; ověř zprávu na Discordu.';}}}}catch{this.state=empty;}
  this.persist(this.state);this.kick();
 }
 private persist(s:Stored){this.db.setKv(this.key,JSON.stringify(s));}
 private change(fn:(s:Stored)=>void){const next=structuredClone(this.state);fn(next);next.revision=this.state.revision+1;this.persist(next);this.state=next;this.kick();}
 private event(s:Stored,key:string,kind:string,title:string,fields:{name:string;value:string;inline?:boolean}[],color?:number,required=true){
  if(s.events.some(e=>e.key===key))return;
  if(s.events.length>=250)s.events=s.events.filter(e=>e.state!=='sent').concat(s.events.filter(e=>e.state==='sent').slice(-80));
  if(s.events.length>=300){
   if(required)throw Error('Fronta oznámení je plná. Zkontroluj doručení zpráv.');
   return;
  }
  s.events.push({id:randomUUID(),key,kind,createdAt:this.now(),state:'queued',attempts:0,payload:discordPayload(title,fields,this.now(),color)});
 }
 status():DrivingStatus{const lastDuty=this.state.duties?.at(-1);return {duty:structuredClone(this.state.duty??null),lastDuty:lastDuty?{...lastDuty,durationSeconds:Math.floor((lastDuty.endedAt-lastDuty.startedAt)/1000)}:null,lastDrive:structuredClone(this.state.summaries?.at(-1)??null),revision:this.state.revision,configured:this.configured,nickname:this.state.nickname,drive:structuredClone(this.state.drive),shift:structuredClone(this.state.shift),interrupted:this.interrupted,deliveries:this.state.events.slice(-30).map(({payload:_,key:__,retryAt:___,...event})=>event)};}
 startDrive(input:Omit<DriveSession,'id'|'startedAt'|'shiftId'>){
  if(!this.configured)throw Error('Discord není v této TEST instalaci nastavený.');
  const active=this.state.drive;if(active){if(active.server===input.server&&active.number===input.number&&active.runId===input.runId)return this.status();throw Error('Nejdřív ukonči nebo obnov rozpracované řízení.');}
  const drive:DriveSession={...input,id:randomUUID(),startedAt:this.now(),shiftId:null};
  this.change(s=>{s.drive=drive;s.nickname=drive.nickname;this.event(s,drive.id+':start','drive-start',drive.nickname+' právě převzal vlak '+drive.number,[field('Trasa',drive.from+' → '+drive.to),field('Začátek řízení',drive.origin),field('Místo',originDescription(drive.originSource,drive.originVerified)),field('Server',drive.server.toUpperCase())]);});this.interrupted=false;return this.status();
 }
 resume(id:string){if(this.state.drive?.id!==id)throw Error('Řízení už není aktivní.');this.interrupted=false;this.change(()=>{});return this.status();}
 endDrive(id:string,location:string,verified:boolean,note:string,delay:number|null,automaticEndAt?:number){
  const d=this.state.drive;if(!d){if(this.state.events.some(e=>e.key===id+':end'))return this.status();throw Error('Řízení už není aktivní.');}if(d.id!==id)throw Error('Záznam řízení se změnil.');
  const endedAt=Math.max(d.startedAt,automaticEndAt??this.now());
  const summary:DriveSummary={id:d.id,number:d.number,server:d.server,runId:d.runId,from:d.from,to:d.to,startedAt:d.startedAt,endedAt,location,automatic:automaticEndAt!==undefined};
  this.change(s=>{
   s.summaries=[...(s.summaries??[]).slice(-99),summary];
   this.event(s,d.id+':end','drive-end',d.nickname+' ukončil řízení vlaku '+d.number,[field('Trasa',d.from+' → '+d.to),field('Začátek řízení',d.origin),field('Konec řízení',location),field('Místo',automaticEndAt!==undefined?'Konec přidělené trasy a předání AI':verified?'Potvrzená PH zastávka podle polohy':'Ručně uvedené strojvedoucím'),field('Doba evidence',Math.max(0,Math.floor((endedAt-d.startedAt)/60000))+' min'+(this.interrupted?' · zahrnuje přerušení aplikace':'')),field('Server',d.server.toUpperCase()),...(delay!==null?[field('Zpoždění – odhad z launcheru',(delay>0?'+':'')+delay+' min')]:[]),...(note?[field('Poznámka',note)]:[])],0x97d2b1);s.drive=null;});this.interrupted=false;return this.status();
 }
 startDuty(input:Omit<StationDuty,'id'|'startedAt'>,id:string,notify=this.configured){
  if(this.state.duty?.id===id||this.state.duties?.some(d=>d.id===id))return this.status();
  if(this.state.duty)throw Error('Už eviduješ službu na jiné nebo stejné stanici.');
  const duty={...input,id,startedAt:this.now()};
  this.change(s=>{
   s.duty=duty;
   if(notify)this.event(s,'duty:'+id+':start','duty-start',duty.nickname+' nastoupil do služby',[
    field('Stanice',duty.station),field('Server',duty.server.toUpperCase()),field('Nástup',new Date(duty.startedAt).toISOString())
   ],0x54bd88,false);
  });
  return this.status();
 }
 endDuty(id:string,notify=this.configured){
  const duty=this.state.duty;
  if(this.state.duties?.some(d=>d.id===id))return this.status();
  if(!duty||duty.id!==id)throw Error('Tato služba už není aktivní.');
  const endedAt=Math.max(duty.startedAt,this.now());
  this.change(s=>{
   s.duties=[...(s.duties??[]).slice(-99),{...duty,endedAt}];
   s.duty=null;
   if(notify)this.event(s,'duty:'+id+':end','duty-end',duty.nickname+' ukončil službu',[
    field('Stanice',duty.station),field('Server',duty.server.toUpperCase()),
    field('Nástup',new Date(duty.startedAt).toISOString()),field('Konec',new Date(endedAt).toISOString()),
    field('Délka služby',Math.floor((endedAt-duty.startedAt)/1000)+' s')
   ],0x61a5e8,false);
  });
  return this.status();
 }
 retry(id:string,confirmed:boolean){const event=this.state.events.find(e=>e.id===id);if(!event||event.kind.startsWith('shift-')||!['failed','unknown'].includes(event.state))return this.status();if(event.kind.startsWith('duty-')&&event.state==='unknown')return this.status();if(event.state==='unknown'&&!confirmed)throw Error('Výsledek je nejasný. Nejdřív ověř zprávu na Discordu a potvrď riziko duplicity.');if(event.retryAt&&this.now()<event.retryAt)throw Error('Discord žádá chvíli počkat.');this.change(s=>{const e=s.events.find(e=>e.id===id)!;e.state='queued';e.error=undefined;e.retryAt=undefined;e.attempts=0;if(!e.kind.startsWith('duty-'))e.manualRevision=(e.manualRevision??0)+1;});return this.status();}
 private kick(){if(this.closed||this.busy||!this.configured)return;if(this.timer)clearTimeout(this.timer);const queued=this.state.events.filter(e=>e.state==='queued'&&!e.kind.startsWith('shift-'));const event=queued.find(e=>(e.retryAt??0)<=this.now());if(!event){if(queued.length)this.timer=setTimeout(()=>this.kick(),Math.max(100,Math.min(...queued.map(e=>e.retryAt??this.now()))-this.now()));return;}this.busy=true;this.change(s=>{const e=s.events.find(e=>e.id===event.id)!;e.state='sending';e.attempts++;});
  void this.send(event.payload,{id:event.id,kind:event.kind,manualRevision:event.manualRevision??0}).catch(()=>({kind:'unknown',error:'Spojení skončilo bez potvrzení. Ověř doručení na Discordu.'} as SendResult)).then(result=>{if(this.closed)return;this.change(s=>{const e=s.events.find(e=>e.id===event.id)!;if(result.kind==='sent'){e.state='sent';e.messageId=result.messageId;e.error=undefined;}else if(result.kind==='failed'&&result.retryAfterMs!==undefined&&e.attempts<3){e.state='queued';e.retryAt=this.now()+Math.max(1000,Math.min(3600000,result.retryAfterMs));e.error='Discord omezuje rychlost; čekám na další pokus.';}else{e.state=result.kind;e.error=result.error;}});}).finally(()=>{this.busy=false;if(!this.closed)this.timer=setTimeout(()=>this.kick(),1500);});
 }
 dispose(){this.closed=true;if(this.timer)clearTimeout(this.timer);}
}
export function validDiscordWebhook(value:string){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='discord.com'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/api\/webhooks\/\d{17,20}\/[A-Za-z0-9_-]{40,200}$/.test(u.pathname);}catch{return false;}}
export async function sendDiscord(url:string,payload:DiscordPayload,fetcher:typeof fetch=fetch):Promise<SendResult>{
 if(!validDiscordWebhook(url))return {kind:'failed',error:'Webhook není platně nastavený.'};
 try{const target=new URL(url);target.searchParams.set('wait','true');const r=await fetcher(target,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
 if(r.status===429){let seconds=30;try{const data=await r.json() as {retry_after?:number};if(typeof data.retry_after==='number'&&Number.isFinite(data.retry_after))seconds=data.retry_after;}catch{}return {kind:'failed',error:'Discord omezuje rychlost odesílání.',retryAfterMs:Math.max(1000,Math.min(3600000,seconds*1000))};}
 if(r.ok){const data=await r.json() as {id?:string};if(typeof data.id==='string'&&/^\d+$/.test(data.id))return {kind:'sent',messageId:data.id};return {kind:'unknown',error:'Discord neposkytl potvrzení zprávy. Ověř doručení.'};}
 return r.status>=500?{kind:'unknown',error:'Discord nepotvrdil doručení. Ověř zprávu před opakováním.'}:{kind:'failed',error:'Discord odmítl zprávu (HTTP '+r.status+').'};
 }catch{return {kind:'unknown',error:'Spojení skončilo bez potvrzení. Ověř zprávu na Discordu.'};}
}
