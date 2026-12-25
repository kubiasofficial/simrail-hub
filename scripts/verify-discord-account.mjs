import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../discord-relay/worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../discord-relay/schema.sql',import.meta.url),'utf8'));
const env={ENABLED:'test',DISCORD_CLIENT_ID:'1585919019926552628',DISCORD_TEST_USER_ID:'417061947759001600',REDIRECT_URI:'https://test.invalid/discord/callback',DB:{
 prepare(q){return {bind(...args){const s=db.prepare(q);return {first:async()=>s.get(...args),run:async()=>({meta:{changes:Number(s.run(...args).changes)}})}}}},
 async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
}};
let providerCalls=0,providerUser=env.DISCORD_TEST_USER_ID,challenge;
const old=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
 providerCalls++;
 assert.equal(options.redirect,'manual');
 if(url.includes('/token')){assert.equal(options.body.get('client_secret'),null);assert.equal(options.body.get('redirect_uri'),env.REDIRECT_URI);const result=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(options.body.get('code_verifier')))).toString('base64url');assert.equal(result,challenge);return Response.json({token_type:'Bearer',scope:'identify',access_token:'provider-only'});}
 assert.equal(url,'https://discord.com/api/v10/users/@me');assert.equal(options.headers.Authorization,'Bearer provider-only');
 return Response.json({id:providerUser,username:'driver',global_name:'Driver',avatar:null});
};
const post=(path,b={},headers={})=>worker.fetch(new Request('https://test.invalid'+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(b)}),env);
const cb=(state,extra='')=>worker.fetch(new Request(env.REDIRECT_URI+'?state='+state+'&code=mock&iss=https%3A%2F%2Fdiscord.com'+extra),env);
async function start(client=crypto.randomUUID()){
 const x=await post('/v1/discord/start',{clientId:client});assert.equal(x.status,200);const j=await x.json(),u=new URL(j.url);
 assert.equal(u.origin,'https://discord.com');assert.equal(u.searchParams.get('scope'),'identify');challenge=u.searchParams.get('code_challenge');return {client,j,state:u.searchParams.get('state')};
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
 console.log('DISCORD OAUTH TEST OK: PKCE, state, polling secret, replay, device logout, stable ID, owner restriction');
}finally{globalThis.fetch=old;db.close();}
