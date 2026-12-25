import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../discord-relay/worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../discord-relay/schema.sql',import.meta.url),'utf8'));
const env={ENABLED:'test',DISCORD_CLIENT_ID:'1585919019926552628',DISCORD_TEST_USER_ID:'417061947759001600',REDIRECT_URI:'https://test.invalid/discord/callback',DB:{
 prepare(q){return {bind(...args){const s=db.prepare(q);return {first:async()=>s.get(...args),all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}})}}}},
 async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
}};
let providerCalls=0,providerUser=env.DISCORD_TEST_USER_ID,challenge,providerScope="identify";
const old=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
 providerCalls++;
 assert.equal(options.redirect,'manual');
 if(url.includes('/token')){assert.equal(options.body.get('client_secret'),null);assert.equal(options.body.get('redirect_uri'),env.REDIRECT_URI);const result=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(options.body.get('code_verifier')))).toString('base64url');assert.equal(result,challenge);return Response.json({token_type:'Bearer',scope:providerScope,access_token:'provider-only'});}
 if(url==='https://discord.com/api/v10/users/@me/guilds/1579078812975628382/member'){assert.equal(providerScope,'identify guilds.members.read');return Response.json({roles:[],joined_at:'2026-01-01T00:00:00Z',user:{id:providerUser}});}
 assert.equal(url,'https://discord.com/api/v10/users/@me');assert.equal(options.headers.Authorization,'Bearer provider-only');
 return Response.json({id:providerUser,username:'driver',global_name:'Driver',avatar:null});
};
const post=(path,b={},headers={})=>worker.fetch(new Request('https://test.invalid'+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(b)}),env);
const cb=(state,extra='')=>worker.fetch(new Request(env.REDIRECT_URI+'?state='+state+'&code=mock&iss=https%3A%2F%2Fdiscord.com'+extra),env);
async function start(client=crypto.randomUUID(),community=false,joinCommunity=false){
 const x=await post('/v1/discord/start',{clientId:client,community,joinCommunity});assert.equal(x.status,200);const j=await x.json(),u=new URL(j.url);
 assert.equal(u.origin,'https://discord.com');assert.equal(u.searchParams.get('scope'),community?'identify guilds.members.read':'identify');providerScope=community?'identify guilds.members.read':'identify';challenge=u.searchParams.get('code_challenge');return {client,j,state:u.searchParams.get('state')};
}
try{
 const a=await start();
 assert.equal((await cb('0'.repeat(64))).status,400);assert.equal(providerCalls,0);
 assert.equal((await post('/v1/discord/poll',{code:a.j.code,pollSecret:'0'.repeat(64)})).status,410);
 assert.equal((await cb(a.state,'&state='+a.state)).status,400);
 assert.equal((await cb(a.state)).status,200);assert.equal(providerCalls,2);
 assert.equal((await cb(a.state)).status,400);assert.equal(providerCalls,2);
 const poll=()=>post('/v1/discord/poll',{code:a.j.code,pollSecret:a.j.pollSecret});
 const x=await poll();assert.equal(x.status,200);const logged=await x.json();assert.match(logged.profile.hubId,/^SRH-[0-9A-F]{20}$/);assert.equal(logged.profile.name,'Driver');assert.notEqual(logged.token,'provider-only');
 assert.equal((await poll()).status,410);
 const h={Authorization:'Bearer '+logged.token,'X-SimRail-Client':a.client};
 assert.equal((await post('/v1/discord/profile',{},h)).status,200);
 assert.equal((await post('/v1/discord/profile',{}, {...h,'X-SimRail-Client':crypto.randomUUID()})).status,401);
 const b=await start();assert.equal((await cb(b.state)).status,200);const bLogged=await (await post('/v1/discord/poll',{code:b.j.code,pollSecret:b.j.pollSecret})).json();assert.equal(bLogged.profile.hubId,logged.profile.hubId);
 assert.equal((await post('/v1/discord/logout',{},h)).status,200);assert.equal((await post('/v1/discord/profile',{},h)).status,401);
 providerUser='123456789012345678';const c=await start();assert.equal((await cb(c.state)).status,400);assert.equal((await post('/v1/discord/poll',{code:c.j.code,pollSecret:c.j.pollSecret})).status,410);
 assert.equal(db.prepare('SELECT count(*) AS n FROM discord_profiles').get().n,1);
 assert.equal(db.prepare("SELECT count(*) AS n FROM discord_sessions WHERE token_hash='provider-only'").get().n,0);
 const noMemberHeaders={Authorization:'Bearer '+bLogged.token,'X-SimRail-Client':b.client};
 assert.equal((await post('/v1/discord/community',{},noMemberHeaders)).status,403);
 assert.equal((await post('/v1/discord/community/visibility',{visible:true},noMemberHeaders)).status,403);
 providerUser=env.DISCORD_TEST_USER_ID;
 const member=await start(b.client,true);assert.equal((await cb(member.state)).status,200);
 const m=await (await post('/v1/discord/poll',{code:member.j.code,pollSecret:member.j.pollSecret})).json();
 assert.equal(m.profile.hubId,logged.profile.hubId);assert.ok(m.profile.memberVerifiedAt>0);assert.equal(m.profile.communityVisible,false);
 const mh={Authorization:'Bearer '+m.token,'X-SimRail-Client':b.client};
 assert.equal((await post('/v1/discord/community',{},mh)).status,403);
 assert.equal((await post('/v1/discord/community/visibility',{visible:true},mh)).status,200);
 const list=await (await post('/v1/discord/community',{},mh)).json();
 assert.equal(list.members.length,1);assert.equal(list.members[0].hubId,logged.profile.hubId);assert.equal(list.members[0].discord_id,undefined);
 assert.equal((await post('/v1/discord/community/visibility',{visible:false},mh)).status,200);
 assert.equal((await post('/v1/discord/community',{},mh)).status,403);
 assert.equal((await post('/v1/discord/community/visibility',{visible:true},mh)).status,200);
 db.prepare('UPDATE discord_community SET verified_at=?').run(Date.now()-86400001);
 assert.equal((await post('/v1/discord/community',{},mh)).status,403);
 const rejoin=await start(b.client,true,true);assert.equal((await cb(rejoin.state)).status,200);
 const j=await (await post('/v1/discord/poll',{code:rejoin.j.code,pollSecret:rejoin.j.pollSecret})).json();
 assert.equal(j.profile.communityVisible,true);assert.equal(j.profile.hubId,m.profile.hubId);
 const jh={Authorization:'Bearer '+j.token,'X-SimRail-Client':b.client};
 assert.equal((await post('/v1/discord/community',{},jh)).status,200);
 assert.equal((await post('/v1/discord/community/visibility',{visible:false},jh)).status,200);
 const verifyOnly=await start(b.client,true,false);assert.equal((await cb(verifyOnly.state)).status,200);
 const v=await (await post('/v1/discord/poll',{code:verifyOnly.j.code,pollSecret:verifyOnly.j.pollSecret})).json();
 assert.equal(v.profile.communityVisible,false);
 // Use a clean simulated public DB, never the existing TEST profile.
 db.exec('DELETE FROM login_pending; DELETE FROM discord_sessions; DELETE FROM discord_community; DELETE FROM discord_profiles; DELETE FROM discord_rates;');
 env.ENABLED='public';delete env.DISCORD_TEST_USER_ID;
 const health=await worker.fetch(new Request('https://test.invalid/health'),env);
 assert.equal((await health.json()).channel,'public');
 assert.equal((await worker.fetch(new Request('https://test.invalid/privacy'),env)).status,200);
 assert.equal((await post('/v1/discord/profile')).status,401);
 assert.equal((await post('/v1/discord/delete',{confirm:true})).status,401);
 async function loginAs(id,client=crypto.randomUUID(),join=false){
   providerUser=id;const a=await start(client,join,join);
   assert.equal((await cb(a.state)).status,200);
   const p=await post('/v1/discord/poll',{code:a.j.code,pollSecret:a.j.pollSecret});
   assert.equal(p.status,200);const data=await p.json();
   return {id,client,data,h:{Authorization:'Bearer '+data.token,'X-SimRail-Client':client}};
 }
 const alice=await loginAs('123456789012345678',crypto.randomUUID(),true);
 const bob=await loginAs('987654321098765432',crypto.randomUUID(),false);
 assert.notEqual(alice.data.profile.hubId,bob.data.profile.hubId);
 assert.equal(bob.data.profile.communityVisible,false);
 assert.equal((await post('/v1/discord/community',{},bob.h)).status,403);
 assert.equal((await post('/v1/discord/community',{},alice.h)).status,200);
 assert.equal((await (await post('/v1/discord/community',{},alice.h)).json()).members.length,1);
 const bobJoined=await loginAs(bob.id,bob.client,true);
 assert.equal(bobJoined.data.profile.hubId,bob.data.profile.hubId);
 assert.equal((await (await post('/v1/discord/community',{},alice.h)).json()).members.length,2);
 assert.equal((await post('/v1/discord/profile',{},bob.h)).status,401);
 const otherDevice=await loginAs(alice.id,crypto.randomUUID(),false);
 assert.equal(otherDevice.data.profile.hubId,alice.data.profile.hubId);
 assert.equal((await post('/v1/discord/delete',{},alice.h)).status,400);
 assert.equal((await post('/v1/discord/delete',{confirm:true},alice.h)).status,200);
 assert.equal((await post('/v1/discord/profile',{},alice.h)).status,401);
 assert.equal((await post('/v1/discord/profile',{},otherDevice.h)).status,401);
 const remaining=await (await post('/v1/discord/community',{},bobJoined.h)).json();
 assert.equal(remaining.members.length,1);assert.equal(remaining.members[0].hubId,bobJoined.data.profile.hubId);
 assert.equal(db.prepare('SELECT count(*) AS n FROM discord_profiles').get().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM discord_sessions').get().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM discord_community').get().n,1);
 const newAlice=await loginAs(alice.id,alice.client,false);
 assert.notEqual(newAlice.data.profile.hubId,alice.data.profile.hubId);
 assert.equal(newAlice.data.profile.communityVisible,false);
 console.log('PUBLIC TEST OK: two distinct identities, private default, verified join, isolated sessions, opt-in and account deletion on all devices');
 console.log('AUTOMATIC JOIN TEST OK: explicit join, auto visibility, hide retained on verify-only');
 console.log('COMMUNITY TEST OK: private default, verified membership, opt-in, opt-out, expiry');
 console.log('DISCORD OAUTH TEST OK: PKCE, state, polling secret, replay, device logout, stable ID, owner restriction');
}finally{globalThis.fetch=old;db.close();}
