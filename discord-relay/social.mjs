
const TTL=86400000;
const HUB=/^SRH-[0-9A-F]{20}$/;
const sql=(env,q,...args)=>env.DB.prepare(q).bind(...args);
const selectProfile='p.hub_id AS hubId,p.name,p.avatar';
const visible='c.visible=1 AND c.verified_at>?';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const error=(text,status=400)=>reply({error:text},status);
const pair=(a,b)=>a<b?[a,b]:[b,a];
const targetByHub=(env,hub,now)=>sql(env,`SELECT p.discord_id FROM discord_profiles p JOIN discord_community c ON c.discord_id=p.discord_id WHERE p.hub_id=? AND ${visible}`,hub,now-TTL).first();

function validatePlan(p){
 if(!p||typeof p!=='object'||!/^[-\w]{1,40}$/.test(p.server||'')||typeof p.station!=='string'||p.station.trim().length<1||p.station.length>100||/[\u0000-\u001f]/.test(p.station)||!Number.isSafeInteger(p.at)||p.at<0||p.at>4102444800000||!Array.isArray(p.trainNumbers)||p.trainNumbers.length<2||p.trainNumbers.length>6||p.trainNumbers.some(n=>typeof n!=='string'||!/^\d{1,12}$/.test(n))||new Set(p.trainNumbers).size!==p.trainNumbers.length)return null;
 return {server:p.server,station:p.station.trim(),at:p.at,trainNumbers:p.trainNumbers};
}

async function state(env,me,now){
 const relations=(await sql(env,`SELECT ${selectProfile}, f.accepted, CASE WHEN f.requested_by=? THEN 'outgoing' ELSE 'incoming' END AS direction FROM discord_friends f JOIN discord_profiles p ON p.discord_id=CASE WHEN f.a=? THEN f.b ELSE f.a END JOIN discord_community c ON c.discord_id=p.discord_id WHERE (f.a=? OR f.b=?) AND ${visible} ORDER BY f.created DESC LIMIT 50`,me,me,me,me,now-TTL).all()).results.map(x=>({hubId:x.hubId,name:x.name,avatar:x.avatar,status:x.accepted?'friend':x.direction}));
 const membership=await sql(env,'SELECT m.group_id AS id,m.accepted,g.owner FROM discord_ride_members m JOIN discord_ride_groups g ON g.id=m.group_id WHERE m.discord_id=?',me).first();
 let group=null;
 if(membership){
  const owner=await sql(env,`SELECT ${selectProfile} FROM discord_profiles p JOIN discord_community c ON c.discord_id=p.discord_id WHERE p.discord_id=? AND ${visible}`,membership.owner,now-TTL).first();
  const members=membership.accepted?(await sql(env,`SELECT ${selectProfile},m.accepted FROM discord_ride_members m JOIN discord_profiles p ON p.discord_id=m.discord_id JOIN discord_community c ON c.discord_id=p.discord_id WHERE m.group_id=? AND ${visible} AND (m.accepted=1 OR ?=?) ORDER BY m.accepted DESC,p.name LIMIT 6`,membership.id,now-TTL,me,membership.owner).all()).results.map(x=>({hubId:x.hubId,name:x.name,avatar:x.avatar,accepted:!!x.accepted})):[];
  const stored=membership.accepted&&owner?await sql(env,'SELECT plan,created FROM discord_ride_plans WHERE group_id=?',membership.id).first():null;
  const proposal=stored?{...JSON.parse(stored.plan),createdAt:stored.created}:null;
  group={id:membership.id,owner,own:membership.owner===me,accepted:!!membership.accepted,members,proposal};
 }
 return {relations,group};
}
export function socialDeletion(env,me){
 return [
  sql(env,'DELETE FROM discord_friends WHERE a=? OR b=?',me,me),
  sql(env,'DELETE FROM discord_ride_plans WHERE group_id IN (SELECT group_id FROM discord_ride_members WHERE discord_id=?)',me),
  sql(env,'DELETE FROM discord_ride_members WHERE group_id IN (SELECT id FROM discord_ride_groups WHERE owner=?) OR discord_id=?',me,me),
  sql(env,'DELETE FROM discord_ride_groups WHERE owner=?',me)
 ];
}
// All actions are authenticated and restricted to explicitly visible, freshly verified Hub participants.
export async function social(req,env,me,now,b,cap){
 const current=await sql(env,'SELECT visible,verified_at FROM discord_community WHERE discord_id=?',me).first();
 if(!current?.visible||current.verified_at<=now-TTL)return error('Join the verified Hub community first.',403);
 const action=b.action;
 if(action==='state')return reply(await state(env,me,now));
 if(!['request','accept','remove','group-create','group-invite','group-accept','group-leave','group-kick','group-plan','group-plan-clear'].includes(action))return error('Invalid action.');
 const day=Math.floor(now/TTL);
 if(!await cap(env,'social:'+day+':'+me,30,(day+1)*TTL))return error('Daily action limit reached.',429);
 let target=null;
 if(['request','accept','remove','group-invite','group-kick'].includes(action)){
  if(typeof b.hubId!=='string'||!HUB.test(b.hubId))return error('Invalid Hub ID.');
  target=await targetByHub(env,b.hubId,now);
  if(!target||target.discord_id===me)return error('Member unavailable.',404);
 }
 if(['request','accept','remove'].includes(action)){
  const [a,z]=pair(me,target.discord_id);
  if(action==='request'){
   // An opposite-direction pending request is not accepted automatically.
   await sql(env,`INSERT INTO discord_friends(a,b,requested_by,accepted,created)
     SELECT ?,?,?,0,? WHERE (SELECT COUNT(*) FROM discord_friends WHERE a=? OR b=?)<50 AND (SELECT COUNT(*) FROM discord_friends WHERE a=? OR b=?)<50
     ON CONFLICT(a,b) DO NOTHING`,a,z,me,now,me,me,target.discord_id,target.discord_id).run();
   if(!await sql(env,'SELECT 1 FROM discord_friends WHERE a=? AND b=?',a,z).first())return error('Friend list is full.',409);
  }else if(action==='accept'){
   const r=await sql(env,'UPDATE discord_friends SET accepted=1 WHERE a=? AND b=? AND requested_by<>? AND accepted=0',a,z,me).run();
   if(!r.meta.changes)return error('No incoming request.',409);
  }else{
   await sql(env,'DELETE FROM discord_friends WHERE a=? AND b=?',a,z).run();
  }
 }else{
  const membership=await sql(env,'SELECT m.group_id AS id,m.accepted,g.owner FROM discord_ride_members m JOIN discord_ride_groups g ON g.id=m.group_id WHERE m.discord_id=?',me).first();
  if(action==='group-create'){
   if(membership)return error('Leave your current group first.',409);
   const id=crypto.randomUUID();
   await env.DB.batch([
    sql(env,'INSERT INTO discord_ride_groups(id,owner,created) VALUES(?,?,?)',id,me,now),
    sql(env,'INSERT INTO discord_ride_members(group_id,discord_id,accepted) VALUES(?,?,1)',id,me)
   ]);
  }else if(action==='group-plan'||action==='group-plan-clear'){
   if(!membership?.accepted||membership.owner!==me)return error('Group owner required.',403);
   if(action==='group-plan-clear'){await sql(env,'DELETE FROM discord_ride_plans WHERE group_id=?',membership.id).run();}
   else {
    const plan=validatePlan(b.plan);if(!plan)return error('Invalid plan.');
    const n=await sql(env,'SELECT COUNT(*) AS n FROM discord_ride_members m JOIN discord_community c ON c.discord_id=m.discord_id WHERE m.group_id=? AND m.accepted=1 AND c.visible=1 AND c.verified_at>?',membership.id,now-TTL).first();
    if(n.n!==plan.trainNumbers.length)return error('Group roster has changed.',409);
    await sql(env,'INSERT INTO discord_ride_plans(group_id,plan,created) VALUES(?,?,?) ON CONFLICT(group_id) DO UPDATE SET plan=excluded.plan,created=excluded.created',membership.id,JSON.stringify(plan),now).run();
   }
  }else if(action==='group-accept'){
   if(!membership||membership.accepted)return error('No invitation.',409);
   const owner=await sql(env,'SELECT visible,verified_at FROM discord_community WHERE discord_id=?',membership.owner).first();
   if(!owner?.visible||owner.verified_at<=now-TTL)return error('Group unavailable.',409);
   const [a,z]=pair(me,membership.owner);
   if(!await sql(env,'SELECT 1 FROM discord_friends WHERE a=? AND b=? AND accepted=1',a,z).first())return error('Friendship required.',409);
   const r=await sql(env,'UPDATE discord_ride_members SET accepted=1 WHERE discord_id=? AND group_id=? AND accepted=0',me,membership.id).run();
   if(!r.meta.changes)return error('Invitation expired.',409);
   await sql(env,'DELETE FROM discord_ride_plans WHERE group_id=?',membership.id).run();
  }else if(action==='group-leave'){
   if(!membership)return error('No group.',409);
   if(membership.accepted)await sql(env,'DELETE FROM discord_ride_plans WHERE group_id=?',membership.id).run();
   if(membership.owner===me)await env.DB.batch([
    sql(env,'DELETE FROM discord_ride_members WHERE group_id=?',membership.id),
    sql(env,'DELETE FROM discord_ride_groups WHERE id=? AND owner=?',membership.id,me)
   ]);
   else await sql(env,'DELETE FROM discord_ride_members WHERE group_id=? AND discord_id=?',membership.id,me).run();
  }else{
   if(!membership?.accepted||membership.owner!==me)return error('Group owner required.',403);
   if(action==='group-invite'){
    const [a,z]=pair(me,target.discord_id);
    if(!await sql(env,'SELECT 1 FROM discord_friends WHERE a=? AND b=? AND accepted=1',a,z).first())return error('Friendship required.',403);
    const r=await sql(env,`INSERT INTO discord_ride_members(group_id,discord_id,accepted)
      SELECT ?,?,0 WHERE (SELECT COUNT(*) FROM discord_ride_members WHERE group_id=?)<6 AND EXISTS(SELECT 1 FROM discord_ride_groups WHERE id=? AND owner=?)
      ON CONFLICT(discord_id) DO NOTHING`,membership.id,target.discord_id,membership.id,membership.id,me).run();
    if(!r.meta.changes)return error('Group full or member already has a group/invitation.',409);
   }else{
    const r=await sql(env,'DELETE FROM discord_ride_members WHERE group_id=? AND discord_id=?',membership.id,target.discord_id).run();
    if(!r.meta.changes)return error('Member not in group.',404);
    await sql(env,'DELETE FROM discord_ride_plans WHERE group_id=?',membership.id).run();
   }
  }
 }
 return reply(await state(env,me,now));
}
