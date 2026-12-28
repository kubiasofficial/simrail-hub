
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../discord-relay/worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../discord-relay/schema.sql',import.meta.url),'utf8'));
db.exec('PRAGMA foreign_keys=ON');
const env={ENABLED:'public',DISCORD_CLIENT_ID:'1585919019926552628',REDIRECT_URI:'https://test.invalid/discord/callback',DB:{
 prepare(q){return {bind(...args){const s=db.prepare(q);return {first:async()=>s.get(...args),all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}})}}}},
 async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
}};
const hash=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
async function profile(i,visible=1){
 const id=String(100000000000000000n+BigInt(i)),hubId='SRH-'+i.toString(16).toUpperCase().padStart(20,'0'),client=crypto.randomUUID(),token=crypto.randomUUID().replaceAll('-','').repeat(2);
 db.prepare('INSERT INTO discord_profiles VALUES(?,?,?,?,?)').run(id,hubId,'Driver '+i,null,Date.now());
 db.prepare('INSERT INTO discord_community VALUES(?,?,?)').run(id,Date.now(),visible);
 db.prepare('INSERT INTO discord_sessions VALUES(?,?,?,?)').run(client,id,await hash(token),Date.now()+10000000);
 return {id,hubId,h:{Authorization:'Bearer '+token,'X-SimRail-Client':client}};
}
const post=(path,b={},user)=>worker.fetch(new Request('https://test.invalid'+path,{method:'POST',headers:{'Content-Type':'application/json',...user?.h},body:JSON.stringify(b)}),env);
const act=(user,action,hubId)=>post('/v1/discord/social',{action,...(hubId?{hubId}:{})},user);
const status=async(p,n)=>{const r=await p;if(r.status!==n)throw Error('Expected '+n+' got '+r.status+' '+await r.text());return r.json();};
const a=await profile(1),b=await profile(2),c=await profile(3),d=await profile(4,0),e=await profile(5),f=await profile(6),g=await profile(7),h=await profile(8);
try{
 await status(act(null,'state'),401);await status(act(d,'state'),403);
 await status(act(a,'request',a.hubId),404);await status(act(a,'request',d.hubId),404);await status(act(a,'request','BAD'),400);
 let s=await status(act(a,'request',b.hubId),200);assert.equal(s.relations[0].status,'outgoing');
 assert.equal((await status(act(b,'state'),200)).relations[0].status,'incoming');
 assert.equal((await status(act(b,'request',a.hubId),200)).relations[0].status,'incoming');
 await status(act(a,'accept',b.hubId),409);
 assert.equal((await status(act(b,'accept',a.hubId),200)).relations[0].status,'friend');
 assert.equal((await status(act(c,'state'),200)).relations.length,0);
 const group=(await status(act(a,'group-create'),200)).group;assert.equal(group.own,true);assert.equal(group.members.length,1);
 await status(act(a,'group-invite',c.hubId),403);
 await status(act(a,'group-invite',b.hubId),200);
 const invite=(await status(act(b,'state'),200)).group;assert.equal(invite.accepted,false);assert.equal(invite.members.length,0);assert.equal(invite.owner.hubId,a.hubId);
 await status(act(b,'group-kick',a.hubId),403);
 assert.equal((await status(act(b,'group-accept'),200)).group.members.length,2);
 const ownerAfterAcceptance=(await status(act(a,'state'),200)).group;assert.equal(ownerAfterAcceptance.members.find(x=>x.hubId===b.hubId).accepted,true);assert.equal(ownerAfterAcceptance.members.filter(x=>x.accepted).length,2);
 const proposal={server:'CZ1',station:'Warszawa Centralna',at:Date.now()+600000,trainNumbers:['1234','5678']};
 await status(post('/v1/discord/social',{action:'group-plan',plan:proposal},b),403);
 await status(post('/v1/discord/social',{action:'group-plan',plan:{...proposal,trainNumbers:['1234','1234']}},a),400);
 await status(post('/v1/discord/social',{action:'group-plan',plan:{...proposal,trainNumbers:['1234','5678','9999']}},a),409);
 assert.equal((await status(post('/v1/discord/social',{action:'group-plan',plan:proposal},a),200)).group.proposal.station,proposal.station);
 assert.deepEqual((await status(act(b,'state'),200)).group.proposal.trainNumbers,proposal.trainNumbers);
 assert.equal((await status(act(c,'state'),200)).group,null);

 assert.equal((await status(act(c,'state'),200)).group,null);
 for(const x of [c,e,f,g]){
  await status(act(a,'request',x.hubId),200);await status(act(x,'accept',a.hubId),200);await status(act(a,'group-invite',x.hubId),200);await status(act(x,'group-accept'),200);
 }
 assert.equal((await status(act(a,'state'),200)).group.members.length,6);
 assert.equal((await status(act(a,'state'),200)).group.proposal,null);
 await status(act(a,'request',h.hubId),200);await status(act(h,'accept',a.hubId),200);await status(act(a,'group-invite',h.hubId),409);
 // Hide and expiry do not expose hidden profiles even to a previous friend.
 await status(post('/v1/discord/community/visibility',{visible:false},c),200);
 s=await status(act(a,'state'),200);assert.equal(s.group.members.some(m=>m.hubId===c.hubId),false);assert.equal(s.relations.some(m=>m.hubId===c.hubId),false);
 db.prepare('UPDATE discord_community SET verified_at=? WHERE discord_id=?').run(Date.now()-86400001,e.id);
 await status(act(e,'state'),403);assert.equal((await status(act(a,'state'),200)).group.members.some(m=>m.hubId===e.hubId),false);
 await status(act(b,'group-leave'),200);assert.equal((await status(act(b,'state'),200)).group,null);
 await status(act(a,'group-kick',f.hubId),200);assert.equal((await status(act(f,'state'),200)).group,null);
 // Explicit owner account deletion cleans friendships and all invitations/members.
 await status(post('/v1/discord/delete',{confirm:true},a),200);
 assert.equal(db.prepare('SELECT count(*) n FROM discord_friends WHERE a=? OR b=?').get(a.id,a.id).n,0);
 assert.equal(db.prepare('SELECT count(*) n FROM discord_ride_groups').get().n,0);
 assert.equal(db.prepare('SELECT count(*) n FROM discord_ride_members').get().n,0);
 assert.equal((await status(act(b,'state'),200)).relations.length,0);
 assert.equal((await status(act(g,'state'),200)).group,null);
 console.log('SOCIAL OK: mutual confirmation, privacy, group invitation, six-driver limit, ownership, removal, hide/expiry, account deletion.');
}finally{db.close();}
