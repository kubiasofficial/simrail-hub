import {it,expect,vi} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {handle,validateEvent} from '../community-relay/worker.mjs';
import {CommunityRelay} from '../src/services/CommunityRelay';
import {DrivingJournal,discordPayload} from '../src/services/DrivingJournal';
const NOW=1806000000000;
function setup(){const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../community-relay/schema.sql',import.meta.url),'utf8'));const db={prepare:(query:string)=>{const make=(values:any[])=>({bind:(...args:any[])=>make(args),first:async()=>sql.prepare(query).get(...values)??null,run:async()=>sql.prepare(query).run(...values)});return make([]);},batch:async(statements:any[])=>{for(const s of statements)await s.run();}};const env={DB:db,DISCORD_WEBHOOK:'https://discord.com/api/webhooks/123456789012345678/'+ 'x'.repeat(60),DISCORD_TRAIN_WEBHOOK:'https://discord.com/api/webhooks/223456789012345678/mock-train',DISCORD_STATION_WEBHOOK:'https://discord.com/api/webhooks/323456789012345678/mock-station',TURNSTILE_SECRET:'turnstile-private',SIGNING_SECRET:'signing-private',TURNSTILE_SITEKEY:'public-sitekey'};let clock=NOW;let discordCount=0;let siteverify:any=null;let discordResult:any={id:'123456789012345678'};let discordStatus=200;const delivered:any[]=[];
const fetcher=vi.fn(async(input:any,init:any)=>{if(init.redirect==='error')throw new TypeError('Unsupported redirect mode');if(String(input).includes('siteverify'))return new Response(JSON.stringify(siteverify??{success:false}),{status:200});discordCount++;delivered.push(JSON.parse(init.body));return new Response(JSON.stringify(discordResult),{status:discordStatus});});
const request=async(path:string,data:any,headers:Record<string,string>={})=>{const req=new Request('https://relay.invalid'+path,{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...headers},body:JSON.stringify(data)});const r=await handle(req,env,{now:()=>clock,fetch:fetcher});return {status:r.status,body:await r.json()};};
const enroll=async()=>{const client=randomUUID(),r=await request('/v1/register',{clientId:client});expect(r.status).toBe(200);siteverify={success:true,hostname:'relay.invalid',action:'simrail-connect',cdata:r.body.code};expect((await request('/v1/activate',{code:r.body.code,token:'verified'})).status).toBe(200);const status=await request('/v1/register-status',{code:r.body.code,pollSecret:r.body.pollSecret});expect(status.body.state).toBe('ready');return {client,token:status.body.token,headers:{Authorization:'Bearer '+status.body.token,'X-SimRail-Client':client}};};return {sql,env,request,enroll,fetcher,delivered,now:()=>clock,advance:(ms:number)=>clock+=ms,setSiteverify:(v:any)=>siteverify=v,setDiscord:(status:number,result:any)=>{discordStatus=status;discordResult=result;},count:()=>discordCount};}
const event=()=>({eventId:randomUUID(),kind:'drive-start',revision:0,payload:discordPayload('Tester právě převzal vlak 16133',[{name:'Trasa',value:'Warszawa → Wrocław'},{name:'Server',value:'CZ1'},{name:'Začátek řízení',value:'Warszawa Centralna'}],NOW)});
it('requires a server-validated challenge, private polling secret and a valid device token',async()=>{const s=setup();try{expect((await s.request('/v1/events',event())).status).toBe(401);const r=await s.request('/v1/register',{clientId:randomUUID()});expect((await s.request('/v1/register-status',{code:r.body.code,pollSecret:'a'.repeat(64)})).status).toBe(410);expect((await s.request('/v1/register-status',{code:r.body.code,pollSecret:r.body.pollSecret})).body.state).toBe('pending');s.setSiteverify({success:true,hostname:'evil.invalid',action:'simrail-connect',cdata:r.body.code});expect((await s.request('/v1/activate',{code:r.body.code,token:'forged'})).status).toBe(403);expect(s.count()).toBe(0);const a=await s.enroll();expect((await s.request('/v1/events',event(),a.headers)).body.kind).toBe('sent');expect(s.count()).toBe(1);}finally{s.sql.close();}});
it('sends an event once and returns its receipt on retries without exposing any webhook',async()=>{const s=setup();try{const a=await s.enroll(),e=event();const r=await s.request('/v1/events',e,a.headers);expect(r.body).toEqual({kind:'sent',messageId:'123456789012345678'});expect((await s.request('/v1/events',e,a.headers)).body).toEqual(r.body);expect(s.count()).toBe(1);const conflicting=structuredClone(e);conflicting.payload.embeds[0].fields[0].value='Different';expect((await s.request('/v1/events',conflicting,a.headers)).status).toBe(409);expect(JSON.stringify(r.body)).not.toContain('webhooks');expect(s.delivered[0].allowed_mentions.parse).toEqual([]);expect(s.delivered[0].embeds[0].footer.text).not.toContain('TEST');}finally{s.sql.close();}});
it('keeps ambiguous sends unresolved and only a new explicit revision can send again',async()=>{const s=setup();try{const a=await s.enroll(),e=event();s.setDiscord(502,{error:'unknown'});expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('unknown');s.setDiscord(200,{id:'456'});expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('unknown');expect(s.count()).toBe(1);e.revision++;expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('sent');expect(s.count()).toBe(2);}finally{s.sql.close();}});
it('respects Discord retry-after and quota limits using atomic SQL counters',async()=>{const s=setup();try{const a=await s.enroll(),e=event();s.setDiscord(429,{retry_after:2});expect((await s.request('/v1/events',e,a.headers)).status).toBe(429);expect((await s.request('/v1/events',e,a.headers)).status).toBe(429);expect(s.count()).toBe(1);s.advance(2100);s.setDiscord(200,{id:'456'});expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('sent');for(let i=0;i<10;i++)expect((await s.request('/v1/events',event(),a.headers)).status).toBe(200);expect((await s.request('/v1/events',event(),a.headers)).status).toBe(429);expect(s.count()).toBe(12);}finally{s.sql.close();}});
it('rejects arbitrary embeds, invalid event kinds and oversized requests, and strips mention permissions',async()=>{const s=setup();try{const a=await s.enroll(),e=event();e.payload.embeds[0].image={url:'https://evil.invalid'} as any;expect((await s.request('/v1/events',e,a.headers)).status).toBe(400);expect((await s.request('/v1/events',{...event(),kind:'arbitrary-post'},a.headers)).status).toBe(400);expect((await s.request('/v1/events',{blob:'x'.repeat(17000)},a.headers)).status).toBe(413);const payload=validateEvent({...event(),payload:{...event().payload,allowed_mentions:{parse:['everyone']}}},NOW);expect(payload.allowed_mentions.parse).toEqual([]);expect(s.count()).toBe(0);}finally{s.sql.close();}});
it('invalidates expired enrollment and device credentials',async()=>{const s=setup();try{const a=await s.enroll(),pending=await s.request('/v1/register',{clientId:randomUUID()});s.advance(600001);expect((await s.request('/v1/register-status',{code:pending.body.code,pollSecret:pending.body.pollSecret})).status).toBe(410);s.advance(31*86400000);expect((await s.request('/v1/events',event(),a.headers)).status).toBe(401);}finally{s.sql.close();}});
it('keeps device credentials encrypted in the main-process store and never exposes them in connection status',async()=>{const s=setup(),storage=new Map<string,string>(),db={getKv:(k:string)=>storage.get(k)??null,setKv:(k:string,v:string)=>storage.set(k,v)},opened:string[]=[];const vault={encrypt:(v:string)=>'sealed:'+Buffer.from(v).toString('base64'),decrypt:(v:string)=>Buffer.from(v.slice(7),'base64').toString()};const fetcher=(async(url:any,init:any)=>handle(new Request(String(url),init),s.env,{now:s.now,fetch:s.fetcher})) as typeof fetch;const client=new CommunityRelay(db,vault,fetcher,async url=>{opened.push(url);},'https://relay.invalid',s.now);try{expect(()=>client.ensureReady()).toThrow();await client.connect();const code=new URL(opened[0]).searchParams.get('code');s.setSiteverify({success:true,hostname:'relay.invalid',action:'simrail-connect',cdata:code});await s.request('/v1/activate',{code,token:'ok'});s.advance(5100);const connected=await client.status();expect(connected.verified).toBe(true);expect(JSON.stringify(connected)).not.toContain('token');expect(storage.get('community.credential.v1')).toMatch(/^sealed:/);client.ensureReady();const again=new CommunityRelay(db,vault,fetcher,async()=>{},'https://relay.invalid',s.now);expect((await again.status()).verified).toBe(true);const e=event();expect((await client.send(e.payload,{id:e.eventId,kind:e.kind})).kind).toBe('sent');expect(s.count()).toBe(1);}finally{s.sql.close();}});

it('delivers each saved drive and station duty action once through the relay',async()=>{
 const s=setup();
 const enrolled=await s.enroll(),kv=new Map<string,string>([
  ['community.client.v1',enrolled.client],
  ['community.credential.v1',JSON.stringify({token:enrolled.token,expires:NOW+86400000})]
 ]);
 const db={getKv:(k:string)=>kv.get(k)??null,setKv:(k:string,v:string)=>{kv.set(k,v);}};
 const events:{eventId:string;kind:string;revision:number;payload:unknown}[]=[];
 const fetcher=(async(url:URL,init:RequestInit)=>handle(new Request(url,init),s.env,{now:s.now,fetch:s.fetcher})) as typeof fetch;
 const relay=new CommunityRelay(db,{encrypt:v=>v,decrypt:v=>v},fetcher,async()=>{},'https://relay.invalid',s.now);
 const send:ConstructorParameters<typeof DrivingJournal>[2]=(payload,e)=>{
  events.push({eventId:e.id,kind:e.kind,revision:e.manualRevision??0,payload});
  return relay.send(payload,e);
 };
 const train={nickname:'Test @everyone',server:'cz1',number:'16133',runId:'run',from:'A',to:'B',origin:'A',originVerified:true};
 const duty={nickname:'Výpravčí QA',server:'cz1',station:'Katowice'};
 const id=randomUUID();
 vi.useFakeTimers();
 let journal=new DrivingJournal(db,true,send,s.now);
 try{
  expect(relay.isVerified()).toBe(true);
  const drive=journal.startDrive(train).drive!;
  journal.startDrive(train);
  await vi.waitFor(()=>expect(journal.status().deliveries.filter(e=>e.state==='sent')).toHaveLength(1));
  journal.endDrive(drive.id,'B',true,'',null);
  journal.endDrive(drive.id,'B',true,'',null);
  await vi.waitFor(()=>expect(journal.status().deliveries.filter(e=>e.state==='sent')).toHaveLength(2));
  journal.startDuty(duty,id);
  journal.startDuty(duty,id);
  await vi.waitFor(()=>expect(journal.status().deliveries.filter(e=>e.state==='sent')).toHaveLength(3));
  journal.dispose();
  journal=new DrivingJournal(db,true,send,s.now);
  journal.startDuty(duty,id);
  s.advance(63000);
  journal.endDuty(id);
  journal.endDuty(id);
  await vi.waitFor(()=>expect(journal.status().deliveries.filter(e=>e.state==='sent')).toHaveLength(4));
  expect(events.map(e=>e.kind)).toEqual(['drive-start','drive-end','duty-start','duty-end']);
  expect(journal.status().deliveries.map(e=>e.state)).toEqual(['sent','sent','sent','sent']);
  expect(s.delivered.map(p=>p.embeds[0].title)).toEqual([
   '🚆 Převzetí vlaku · 16133','🏁 Ukončení jízdy · 16133','Nástup do služby · Katowice','Ukončení služby · Katowice'
  ]);
  expect(s.delivered[3].embeds[0].fields).toContainEqual({name:'Délka služby',value:'**00:01:03**',inline:false});
  expect(s.delivered[3].embeds[0].color).toBe(0x61a5e8);
  expect(s.delivered[2].embeds[0].color).toBe(0x54bd88);
  for(const event of events)expect((await s.request('/v1/events',event,enrolled.headers)).body.kind).toBe('sent');
  expect((await s.request('/v1/events',{...events[3],revision:1},enrolled.headers)).status).toBe(400);
  expect(s.count()).toBe(4);
  expect(s.fetcher.mock.calls.filter(([url])=>new URL(String(url)).hostname==='discord.com').map(([url])=>new URL(String(url)).pathname.split('/')[3])).toEqual(['223456789012345678','223456789012345678','323456789012345678','323456789012345678']);
 }finally{journal.dispose();vi.useRealTimers();s.sql.close();}
});

it('limits a connection probe to a fixed non-driving message once per device per day',async()=>{const s=setup();try{const a=await s.enroll(),e={eventId:randomUUID(),kind:'connection-test',revision:0,payload:{}};expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('sent');expect(s.delivered[0].embeds[0].description).toContain('Nejde o převzetí vlaku');expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('sent');expect(s.count()).toBe(1);expect((await s.request('/v1/events',{...e,eventId:randomUUID()},a.headers)).status).toBe(429);}finally{s.sql.close();}});

it('does not send to the legacy webhook when a split destination is missing',async()=>{
 const s=setup();
 try{
  const a=await s.enroll(),e=event(),station=s.env.DISCORD_STATION_WEBHOOK;
  s.env.DISCORD_STATION_WEBHOOK='';
  expect((await s.request('/v1/events',e,a.headers)).status).toBe(503);
  expect(s.count()).toBe(0);
  s.env.DISCORD_STATION_WEBHOOK=station;
  expect((await s.request('/v1/events',e,a.headers)).body.kind).toBe('sent');
  expect(s.count()).toBe(1);
 }finally{s.sql.close();}
});
