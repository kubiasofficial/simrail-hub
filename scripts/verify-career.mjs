import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {career,careerSample,careerGain,careerPoints} from '../discord-relay/career.mjs';
import worker from '../discord-relay/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../discord-relay/schema.sql',import.meta.url),'utf8'));db.exec('PRAGMA foreign_keys=ON');
const env={ENABLED:'public',DISCORD_CLIENT_ID:'1585919019926552628',REDIRECT_URI:'https://test.invalid/discord/callback',DB:{
 prepare(q){return{bind(...args){const s=db.prepare(q);return{first:async()=>s.get(...args),all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}})}}}},
 async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
}};
const a={discord_id:'100000000000000001',client:crypto.randomUUID()},b={discord_id:'100000000000000002',client:crypto.randomUUID()};
for(const x of [a,b])db.prepare('INSERT INTO discord_profiles VALUES(?,?,?,?,?)').run(x.discord_id,'SRH-'+x.discord_id.padStart(20,'0'),x.discord_id,null,Date.now());
const steamA='76561198000000001',steamB='76561198000000002',proofClient=crypto.randomUUID(),proofToken='a'.repeat(64),now=Date.now();
let clock=now,lat=51.2,lon=19.6,owner=steamA,run='RUN-A',dispatchOwner=steamA,providerSteam=steamA,unavailable=false,age=0,expectedService='public';
let calls=0;
const train=()=>({TrainNoLocal:'1234',Type:'User',RunId:run,TrainData:{ControlledBySteamID:owner,Latititude:lat,Longitude:lon}});
const station=()=>({Name:'Katowice',DispatchedBy:dispatchOwner?[{SteamId:dispatchOwner}]:[]});
const fake=async(url,init)=>{
 calls++;
 if(url.includes('accounts')){assert.equal(url,expectedService==='public'?'https://simrail-hub-accounts.suslik-kuba.workers.dev/v1/profile':'https://simrail-hub-accounts-test.suslik-kuba.workers.dev/v1/profile');assert.equal(init.headers.Authorization,'Bearer '+proofToken);assert.equal(init.headers['X-SimRail-Client'],proofClient);return Response.json({profile:{steamId:providerSteam}});}
 assert(url.startsWith('https://panel.simrail.eu:8084/'));if(unavailable)return new Response('fail',{status:503});
 return Response.json({result:true,data:url.includes('stations-open')?[station()]:[train()]},{headers:{Age:String(age)}});
};
const cap=async()=>true;
const act=async(who,action,body={},expected=200)=>{
 const r=await career(null,env,who,clock,{action,...body},cap,fake);
 if(r.status!==expected)throw Error(action+': expected '+expected+' got '+r.status+' '+await r.text());
 return r.json();
};
const start=(who,id,kind='ride',target='1234',expected=200)=>act(who,'start',{id,kind,target,server:'CZ1'},expected);
const pulse=(who,id)=>act(who,'pulse',{id});
const end=(who,id)=>act(who,'end',{id});
const link=who=>act(who,'link',{consent:true,steamClient:proofClient,steamToken:proofToken});
try{
 const unauthed=await worker.fetch(new Request('https://test.invalid/v1/discord/career',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"state"}'}),env);assert.equal(unauthed.status,401);
 assert.equal((await act(a,'state')).linked,false);await start(a,crypto.randomUUID(),'ride','1234',403);
 await act(a,'link',{consent:false,steamClient:proofClient,steamToken:proofToken},401);
 assert.equal((await link(a)).linked,true);
 await act(b,'link',{consent:true,steamClient:proofClient,steamToken:proofToken},409);providerSteam=steamB;assert.equal((await link(b)).linked,true);
 owner=steamB;await start(a,crypto.randomUUID(),'ride','1234',409);owner=steamA;
 const rid=crypto.randomUUID();assert.equal((await start(a,rid)).active.id,rid);
 await start(a,crypto.randomUUID(),'duty','Katowice',409);
 await act(b,'end',{id:rid},404);
 for(let i=0;i<3;i++){clock+=120000;lat+=.01;const s=await pulse(a,rid);assert.equal(s.totals.xp,0);assert(s.active.metres>0);}
 clock+=60000;lat+=.005;let result=await end(a,rid);assert(result.award.xp>0);assert.equal(result.totals.rides,1);assert.deepEqual(result.achievements,[{id:"first-ride",unlockedAt:clock,runId:rid}]);const xp=result.totals.xp,metres=result.totals.metres;
 const replay=await end(a,rid);assert.equal(replay.totals.xp,xp);assert.equal(replay.achievements.length,1);assert.equal((await act(b,'state')).totals.xp,0);assert.deepEqual((await act(b,'state')).achievements,[]);
 assert.equal((await act(a,'state')).active,null);
 const noMove=crypto.randomUUID();await start(a,noMove);clock+=120000;await pulse(a,noMove);clock+=120000;await pulse(a,noMove);clock+=60000;assert.equal((await end(a,noMove)).award.xp,0);
 const duty=crypto.randomUUID();dispatchOwner=steamB;await start(a,duty,'duty','Katowice',409);dispatchOwner=steamA;await start(a,duty,'duty','Katowice');
 for(let i=0;i<3;i++){clock+=120000;await pulse(a,duty);}
 clock+=60000;result=await end(a,duty);assert.equal(result.award.xp,7);assert.equal(result.totals.xp,xp+7);assert.equal(result.totals.duties,1);assert.equal(result.totals.metres,metres);assert.deepEqual(result.achievements.map(a=>a.id).sort(),["first-duty","first-ride","universal"]);assert(result.achievements.filter(a=>a.runId===duty).length===2);
 const gap=crypto.randomUUID();await start(a,gap);clock+=240000;lat+=.02;assert.equal((await pulse(a,gap)).active.metres,0);
 clock+=120000;owner=steamB;await pulse(a,gap);clock+=120000;owner=steamA;lat+=.01;assert.equal((await pulse(a,gap)).active.metres,0);
 clock+=120000;run='RUN-B';assert.equal((await pulse(a,gap)).active.metres,0);unavailable=true;clock+=120000;assert.equal((await end(a,gap)).award.xp,0);unavailable=false;
 assert.equal(careerPoints('duty',299,0),0);assert.equal(careerPoints('ride',240,1999),0);assert.equal(careerPoints('ride',240,2000),4);
 assert.equal(careerSample({result:true,data:[{...station(),DispatchedBy:[]}]},'duty','Katowice',steamA),null);
 assert.equal(careerGain({kind:'ride',last_at:now,verified:1,run:'x',lat:0,lon:0},{run:'x',lat:40,lon:2},now+120000).metres,0);
 // Backfill uses the exact verified original award dates; rerunning does not change rows.
 const earned=(await act(a,'state')).achievements;
 db.prepare('DELETE FROM career_achievements WHERE discord_id=?').run(a.discord_id);
 const migration=readFileSync(new URL('../discord-relay/achievements.sql',import.meta.url),'utf8');
 db.exec(migration);db.exec(migration);assert.deepEqual((await act(a,'state')).achievements,earned);
 // High-value fixture proves every threshold is evaluated from server totals, not submitted XP.
 db.prepare('UPDATE career_profiles SET xp=24496,rides=1,duties=1,metres=998000,duty_seconds=360000 WHERE discord_id=?').run(b.discord_id);
 owner=steamB;run='RUN-B';const big=crypto.randomUUID();await start(b,big);for(let i=0;i<3;i++){clock+=120000;lat+=.01;await pulse(b,big);}clock+=60000;lat+=.005;
 const all=await end(b,big);assert.equal(all.achievements.length,9);assert(all.achievements.every(t=>t.runId===big&&t.unlockedAt===clock));assert.equal((await end(b,big)).achievements.length,9);
 const limited=await career(null,env,a,clock,{action:'state'},async()=>false,fake);assert.equal(limited.status,429);
 // Existing authenticated account delete cleans only the selected account's career.
 const token='b'.repeat(64),hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 db.prepare('INSERT INTO discord_sessions VALUES(?,?,?,?)').run(a.client,a.discord_id,hash,Date.now()+600000);
 const deleted=await worker.fetch(new Request('https://test.invalid/v1/discord/delete',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'X-SimRail-Client':a.client},body:'{"confirm":true}'}),env);assert.equal(deleted.status,200);assert.equal(db.prepare('SELECT count(*) n FROM career_runs WHERE discord_id=?').get(a.discord_id).n,0);assert.equal(db.prepare('SELECT count(*) n FROM career_profiles WHERE discord_id=?').get(a.discord_id).n,0);assert.equal(db.prepare('SELECT count(*) n FROM career_achievements WHERE discord_id=?').get(a.discord_id).n,0);assert.equal((await act(b,'state')).linked,true);
 console.log('CAREER OK: authenticated opt-in, unique Steam link, real ownership checks, distance and duty time, minimums, no points before end, exactly once, stale/changed run, free limit, account deletion.');
}finally{db.close();}
