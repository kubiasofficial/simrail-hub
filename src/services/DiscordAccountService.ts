import {randomUUID} from 'node:crypto';
import type {CareerData,CareerStatus,CareerRun,CareerKind} from '../types/career';
import {achievementIds} from '../types/careerAchievements';
import type {Database} from './Database';
import type {DiscordAccountStatus,DiscordProfile,DiscordSocialAction,DiscordSocialState,DiscordRideProposal} from '../types/discordAccount';
export const DISCORD_TEST_ENDPOINT='https://simrail-hub-discord-test.suslik-kuba.workers.dev';
export const DISCORD_PUBLIC_ENDPOINT='https://simrail-hub-discord.suslik-kuba.workers.dev';
export const DISCORD_CLIENT_ID='1585919019926552628';
const hex=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9-]{36}$/i,key='discord.identity.session.v1';
interface Vault {encrypt(text:string):string;decrypt(text:string):string}
interface Session {token:string;expires:number}
interface Pending {code:string;pollSecret:string;expires:number}
function profile(p:unknown):DiscordProfile {
 const x=p as DiscordProfile;
 if(!x||!/^SRH-[0-9A-F]{20}$/.test(x.hubId)||typeof x.name!=='string'||!x.name||x.name.length>100||x.avatar!==null&&!(typeof x.avatar==='string'&&/^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/(a_)?[a-f0-9]{32}\.png\?size=128$/.test(x.avatar)))throw Error('Neplatný profil.');
 return {hubId:x.hubId,name:x.name,avatar:x.avatar,...(Number.isFinite(x.memberVerifiedAt)?{memberVerifiedAt:Number(x.memberVerifiedAt),communityVisible:x.communityVisible===true}:{})};
}

const socialActions=new Set(['state','request','accept','remove','group-create','group-invite','group-accept','group-leave','group-kick','group-plan','group-plan-clear']);
const targetActions=new Set(['request','accept','remove','group-invite','group-kick']);
function safePlan(raw:unknown):DiscordRideProposal{
 const p=raw as DiscordRideProposal;
 if(!p||typeof p.server!=='string'||!/^[-\w]{1,40}$/.test(p.server)||typeof p.station!=='string'||p.station.trim().length<1||p.station.length>100||/[\u0000-\u001f]/.test(p.station)||!Number.isSafeInteger(p.at)||p.at<0||p.at>4102444800000||!Array.isArray(p.trainNumbers)||p.trainNumbers.length<2||p.trainNumbers.length>6||p.trainNumbers.some(n=>typeof n!=='string'||!/^\d{1,12}$/.test(n))||new Set(p.trainNumbers).size!==p.trainNumbers.length)throw Error('Neplatný návrh jízdy.');
 return {server:p.server,station:p.station.trim(),at:p.at,trainNumbers:p.trainNumbers};
}
function socialInput(raw:unknown){
 const b=raw as DiscordSocialAction;
 if(!b||typeof b!=='object'||!socialActions.has(b.action))throw Error('Neplatná akce.');
 if(b.action==='group-plan')return {action:b.action,plan:safePlan(b.plan)};
 if(targetActions.has(b.action)){
  const hubId=(b as {hubId?:unknown}).hubId;
  if(typeof hubId!=='string'||!/^SRH-[0-9A-F]{20}$/.test(hubId))throw Error('Neplatné Hub ID.');
  return {action:b.action,hubId};
 }
 return {action:b.action};
}
function socialResult(raw:unknown):DiscordSocialState{
 const s=raw as DiscordSocialState;
 if(!s||!Array.isArray(s.relations)||s.relations.length>50)throw Error('Neplatná odpověď.');
 const relations=s.relations.map(x=>{if(!['friend','incoming','outgoing'].includes(x.status))throw Error('Neplatná žádost.');return {...profile(x),status:x.status};});
 if(s.group===null)return {relations,group:null};
 const g=s.group;
 if(!g||!uuid.test(g.id)||typeof g.own!=='boolean'||typeof g.accepted!=='boolean'||!Array.isArray(g.members)||g.members.length>6)throw Error('Neplatná skupina.');
 const proposal=g.proposal===null?null:{...safePlan(g.proposal),createdAt:Number(g.proposal.createdAt)};if(proposal&&!Number.isSafeInteger(proposal.createdAt))throw Error('Neplatný čas návrhu.');
 return {relations,group:{proposal,id:g.id,own:g.own,accepted:g.accepted,owner:g.owner===null?null:profile(g.owner),members:g.members.map(m=>{if(typeof m.accepted!=='boolean')throw Error('Neplatný člen.');return {...profile(m),accepted:m.accepted};})}};
}

function careerResult(raw:unknown):CareerData{
 const d=raw as CareerData;
 const n=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 const run=(r:CareerRun)=>r&&uuid.test(r.id)&&['ride','duty'].includes(r.kind)&&typeof r.server==='string'&&r.server.length<=40&&typeof r.target==='string'&&r.target.length<=150&&n(r.started)&&n(r.observedAt)&&(r.ended===null||n(r.ended))&&n(r.seconds)&&n(r.metres)&&n(r.xp)&&['active','ended','interrupted'].includes(r.state)&&typeof r.verified==='boolean';
 if(!d||typeof d.linked!=='boolean'||!d.totals||!['xp','rides','duties','metres','dutySeconds'].every(k=>n(d.totals[k as keyof typeof d.totals]))||!Array.isArray(d.history)||d.history.length>25||!d.history.every(run)||d.active!==null&&!run(d.active)||d.award!==null&&!run(d.award))throw Error('Neplatná odpověď kariéry.');
 const earned=d.achievements??[];
 if(!Array.isArray(earned)||earned.length>9||earned.some(a=>!a||!achievementIds.has(a.id)||!n(a.unlockedAt)||!uuid.test(a.runId))||new Set(earned.map(a=>a.id)).size!==earned.length)throw Error('Neplatné odznaky kariéry.');
 return {...d,achievements:earned};
}
export class DiscordAccountService {
 private client:string;private session:Session|null=null;private pending:Pending|null=null;private data:DiscordProfile|null=null;private error:string|null=null;
 private next=0;private flight:Promise<void>|null=null;private generation=0;private busy=false;
 private adminVerified:{session:Session;until:number}|null=null;
 private careerData:CareerData|null=null;private careerNext=0;private careerFlight:Promise<void>|null=null;private careerError:string|null=null;private careerNotice:CareerRun|null=null;private notified=new Set<string>();
 private resetCareer(){this.careerData=null;this.careerNext=0;this.careerError=null;this.careerNotice=null;this.notified.clear();}
 constructor(private db:Pick<Database,'getKv'|'setKv'>,private vault:Vault,private fetcher:typeof fetch,private open:(url:string)=>Promise<void>,private enabled:boolean,private now=Date.now,private endpoint=DISCORD_TEST_ENDPOINT){
  const stored=db.getKv('discord.identity.client.v1');this.client=stored&&uuid.test(stored)?stored:randomUUID();
  if(!enabled)return;
  db.setKv('discord.identity.client.v1',this.client);
  try{const raw=db.getKv(key);if(raw){const s=JSON.parse(vault.decrypt(raw)) as Session;if(hex.test(s.token)&&Number.isFinite(s.expires)&&s.expires>now()&&s.expires<now()+31*86400000)this.session=s;}}catch{}
 }
 private snapshot():DiscordAccountStatus{return {enabled:this.enabled,pending:!!this.pending,connected:!!this.session,profile:this.data,error:this.error};}
 private clear(){this.session=null;this.data=null;this.resetCareer();this.db.setKv(key,'');}
 private async request(path:string,body:unknown,session?:Session){
  if(!this.enabled)throw Error('Testovací přihlášení není aktivní.');
  const headers:Record<string,string>={'Content-Type':'application/json'};if(session){headers.Authorization='Bearer '+session.token;headers['X-SimRail-Client']=this.client;}
  const r=await this.fetcher(this.endpoint+path,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
  const t=await r.text();if(t.length>40000)throw Error('Neplatná odpověď služby.');return {status:r.status,ok:r.ok,data:JSON.parse(t)};
 }
 async connect(community=false){
  if(!this.enabled||this.busy||this.pending||this.session&&!community)return this.snapshot();
  this.busy=true;this.error=null;const generation=++this.generation;
  try{
   const r=await this.request('/v1/discord/start',{clientId:this.client,community,joinCommunity:community}),q=r.data;
   if(generation!==this.generation)return this.snapshot();
   if(!r.ok)throw Error('Přihlášení není dostupné. Zkus to později.');
   const u=new URL(String(q.url));if(u.origin!=='https://discord.com'||u.pathname!=='/oauth2/authorize'||u.username||u.password||u.searchParams.get('client_id')!==DISCORD_CLIENT_ID||u.searchParams.get('redirect_uri')!==this.endpoint+'/discord/callback'||u.searchParams.get('scope')!==(community?'identify guilds.members.read':'identify')||u.searchParams.get('response_type')!=='code'||u.searchParams.get('code_challenge_method')!=='S256'||!hex.test(u.searchParams.get('state')||'')||!/^[a-zA-Z0-9_-]{43}$/.test(u.searchParams.get('code_challenge')||'')||!uuid.test(q.code)||!hex.test(q.pollSecret)||!Number.isFinite(q.expires)||q.expires<=this.now()||q.expires>this.now()+660000)throw Error('Neplatná přihlašovací adresa.');
   this.pending={code:q.code,pollSecret:q.pollSecret,expires:q.expires};this.next=this.now()+5000;await this.open(u.href);
  }catch{if(generation===this.generation){this.pending=null;this.error='Přihlášení se nepodařilo otevřít. Zkus to znovu.';}}finally{this.busy=false;}
  return this.snapshot();
 }
 private async refresh(){
  const generation=this.generation, pending=this.pending,session=this.session,now=this.now();
  if(pending&&pending.expires<=now){this.pending=null;this.error='Přihlášení vypršelo.';return;}
  if(session&&session.expires<=now){this.clear();return;}
  if(now<this.next)return;
  if(pending){
   this.next=now+5000;
   const r=await this.request('/v1/discord/poll',{code:pending.code,pollSecret:pending.pollSecret});
   if(generation!==this.generation)return;
   if(r.status===429){this.next=now+60000;this.error='Bezplatný limit služby. Zkus to později.';return;}
   if(r.status===410){this.pending=null;this.error='Přihlášení skončilo. Zkus to znovu.';return;}
   if(!r.ok)throw Error('Čekám na připojení ke službě.');
   if(r.data.state==='ready'){
    const q=r.data;if(!hex.test(q.token)||!Number.isFinite(q.expires)||q.expires<=now||q.expires>now+31*86400000)throw Error('Neplatná relace.');
    const p=profile(q.profile),s={token:q.token,expires:q.expires};this.db.setKv(key,this.vault.encrypt(JSON.stringify(s)));this.session=s;this.data=p;this.resetCareer();this.pending=null;this.next=now+900000;this.error=null;
   }
  }else if(session){
   this.next=now+900000;const r=await this.request('/v1/discord/profile',{},session);
   if(generation!==this.generation)return;
   if(r.status===401){this.clear();this.error='Přihlášení vypršelo.';return;}
   if(!r.ok)throw Error('Profil je dočasně nedostupný.');
   this.data=profile(r.data.profile);this.error=null;
  }
 }
 async status(){if(!this.enabled)return this.snapshot();if(!this.flight){this.flight=this.refresh().catch(()=>{this.error='Služba Discord je dočasně nedostupná.';this.next=this.now()+30000;}).finally(()=>{this.flight=null;});}await this.flight;return this.snapshot();}
 // TEST OAuth issues sessions solely to the configured owner Discord ID.
 async testOwnerAuthorized():Promise<boolean>{
  const session=this.session,generation=this.generation;
  if(!this.enabled||this.endpoint!==DISCORD_TEST_ENDPOINT||!session||this.pending||session.expires<=this.now())return false;
  if(this.adminVerified?.session===session&&this.adminVerified.until>this.now())return true;
  try{const r=await this.request('/v1/discord/profile',{},session);
   if(generation!==this.generation||this.session!==session||this.pending||!r.ok)return false;
   profile(r.data.profile);this.adminVerified={session,until:Math.min(session.expires,this.now()+60000)};return true;
  }catch{return false;}
 }
 async membershipVisibility(visible:boolean){
  if(!this.session||this.pending)throw Error('Přihlas se a ověř členství.');
  const session=this.session,generation=this.generation;
  const r=await this.request('/v1/discord/community/visibility',{visible},session);
  if(generation!==this.generation)return this.snapshot();
  if(!r.ok)throw Error('Změnu viditelnosti nelze uložit. Ověř členství nebo zkus později.');
  this.data=profile(r.data.profile);return this.snapshot();
 }
 async communityMembers():Promise<DiscordProfile[]>{
  if(!this.session||this.pending)throw Error('Přihlas se a ověř členství.');
  const generation=this.generation,r=await this.request('/v1/discord/community',{},this.session);
  if(generation!==this.generation)return [];
  if(!r.ok||!Array.isArray(r.data.members)||r.data.members.length>50)throw Error('Seznam komunity není dostupný.');
  return r.data.members.map(profile);
 }

 async socialAction(action:unknown):Promise<DiscordSocialState>{
  const body=socialInput(action);
  if(!this.enabled||!this.session||this.pending)throw Error('Přihlas se a ověř členství.');
  const generation=this.generation,r=await this.request('/v1/discord/social',body,this.session);
  if(generation!==this.generation)throw Error('Přihlášení se změnilo.');
  if(r.status===403)throw Error('Ověř členství a připoj se ke komunitě.');
  if(r.status===429)throw Error('Bezplatný limit akcí. Zkus to později.');
  if(r.status===404)throw Error('Člen není dostupný nebo Hub ID neexistuje.');
  if(r.status===409)throw Error('Akci nelze dokončit: skupina je plná, člen má již skupinu nebo žádost není platná.');
  if(!r.ok)throw Error('Komunitní služba je dočasně nedostupná.');
  return socialResult(r.data);
 }

 private careerSnapshot():CareerStatus{return {data:this.careerData,notice:this.careerNotice,error:this.careerError};}
 private async careerRequest(body:unknown,notice=false){
  if(!this.enabled||!this.session||this.pending)throw Error('Nejdřív se přihlas přes Discord.');
  const generation=this.generation,session=this.session;
  try{
   const r=await this.request('/v1/discord/career',body,session);
   if(generation!==this.generation||this.session!==session)return this.careerSnapshot();
   if(r.status===401){this.clear();throw Error('Přihlášení vypršelo.');}
   if(!r.ok)throw Error(typeof r.data?.error==='string'?r.data.error.slice(0,200):'Kariéra je dočasně nedostupná.');
   this.careerData=careerResult(r.data);this.careerError=null;this.careerNext=this.now()+900000;
   const a=this.careerData.award;if(notice&&a&&!this.notified.has(a.id)){this.notified.add(a.id);this.careerNotice=a;}
   return this.careerSnapshot();
  }catch(e){if(generation===this.generation){this.careerError=(e as Error).message;this.careerNext=this.now()+120000;}return this.careerSnapshot();}
 }
 async careerStatus(force=false):Promise<CareerStatus>{
  if(!this.enabled||!this.session||this.pending)return {data:null,notice:null,error:null};
  if(force&&this.careerNext-this.now()>840000)this.careerNext=0;
  if(this.now()<this.careerNext)return this.careerSnapshot();
  if(!this.careerFlight)this.careerFlight=this.careerRequest({action:'state'}).then(()=>{}).finally(()=>{this.careerFlight=null;});
  await this.careerFlight;return this.careerSnapshot();
 }
 async careerLink(proof:{steamClient:string;steamToken:string}){if(this.careerFlight)await this.careerFlight;return this.careerRequest({action:'link',consent:true,...proof});}
 async careerStart(id:string,kind:CareerKind,server:string,target:string){
  const s=await this.careerStatus();if(!s.data?.linked)return s;
  if(s.data.active?.id===id)return s;
  return this.careerRequest({action:'start',id,kind,server,target});
 }
 async careerPulse(id:string){const a=this.careerData?.active;if(a?.id!==id||!this.session||this.now()-a.observedAt<110000||this.careerError&&this.now()<this.careerNext)return this.careerSnapshot();return this.careerRequest({action:'pulse',id});}
 async careerEnd(id:string){
  const s=await this.careerStatus();
  if(s.data?.active?.id!==id)return s;
  return this.careerRequest({action:'end',id},true);
 }
 async careerDelete(){if(this.careerFlight)await this.careerFlight;const s=await this.careerRequest({action:'delete',confirm:true});if(s.data&&!s.data.linked){this.careerNotice=null;this.notified.clear();}return this.careerSnapshot();}
 dismissCareerNotice(){this.careerNotice=null;return this.careerSnapshot();}
 async deleteAccount(){
  if(!this.enabled||!this.session||this.pending)throw Error('Sign in before deleting your profile.');
  const session=this.session,generation=this.generation;
  const r=await this.request('/v1/discord/delete',{confirm:true},session);
  if(generation!==this.generation)return this.snapshot();
  if(!r.ok||r.data.ok!==true)throw Error('Profile deletion failed. Please try again.');
  this.generation++;this.clear();this.error=null;return this.snapshot();
 }
 async logout(){
  if(!this.enabled)return this.snapshot();
  this.generation++;const session=this.session;this.pending=null;this.clear();this.error=null;
  if(session)try{const r=await this.request('/v1/discord/logout',{},session);if(!r.ok&&r.status!==401)throw Error();}catch{this.error='Místní odhlášení hotové. Odvolání na serveru se nezdařilo; relace vyprší.';}
  return this.snapshot();
 }
}
