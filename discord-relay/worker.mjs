import {social,socialDeletion} from './social.mjs';
import {career,careerDeletion} from './career.mjs';
// Separate TEST and public D1 bindings; no Steam, UBD or Discord bot access.
const GUILD_ID='1579078812975628382'; const MEMBER_TTL=86400000; const id = /^[0-9]{17,20}$/;
const uuid = /^[a-f0-9-]{36}$/i;
const hex = /^[a-f0-9]{64}$/;
const random = () => [...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const hash = async value => [...await digest(value)].map(x=>x.toString(16).padStart(2,'0')).join('');
const challenge = async value => btoa(String.fromCharCode(...await digest(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json = (data,status=200) => Response.json(data,{status,headers});
const error = (text,status=400) => json({error:text},status);
const page = (success,channel) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SimRail Hub</title><style>body{background:#121c19;color:#effbf4;font:18px system-ui;text-align:center;padding:80px 20px}h1{color:#77e3a8}</style><h1>SimRail Hub</h1><p>'+ (success?'Discord connected. You can return to SimRail Hub'+(channel==='test'?' TEST':'')+'.':'Discord sign-in did not finish. Return to Hub and try again.')+'</p>',{status:success?200:400,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
const sql=(env,query,...args)=>env.DB.prepare(query).bind(...args);
const changed=r=>r.meta.changes===1;
const privacy = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SimRail Hub - Discord profile privacy</title><style>body{background:#121c19;color:#effbf4;font:17px system-ui;max-width:760px;margin:48px auto;padding:0 20px;line-height:1.55}h1,h2{color:#77e3a8}a{color:#77e3a8}</style><h1>SimRail Hub &middot; Discord profile privacy</h1><p>Discord sign-in is optional. The game, maps and announcements work without it. SimRail Hub is an independent community project.</p><h2>Stored information</h2><p>We store your Discord account ID, display name, avatar URL, a randomly assigned Hub ID, account creation date, and hashed device session credentials (valid for up to 30 days). Temporary login state expires after 10 minutes; daily rate limits use a hash of the network IP address. Discord OAuth tokens are not stored. Cloudflare hosts the endpoint and database; avatar images are loaded from Discord.</p><h2>Community</h2><p>Only when you explicitly join the Hub community do we request verification of membership in our SimRail Hub Discord server. We record a verification timestamp, valid for 24 hours, not roles or messages. Your name, avatar and Hub ID are displayed only to other verified, opted-in members. You can hide your profile at any time. Hub friends and ride groups require explicit requests/acceptance; only opted-in verified Hub members appear in those lists. Friends, group membership and the group owner’s selected timetable proposal (server, station, simulated time and train numbers) are stored in Hub, not read from Discord. The proposal is visible only to accepted, verified group participants and does not reserve a train. We do not access email, messages, Discord friends lists or other servers.</p><h2>Optional career XP</h2><p>Only when you activate career, we verify your signed-in Hub Steam profile via the existing Steam account service and link its Steam ID to your Hub ID. No Steam session credential is stored here. During a reported ride or station duty we independently check the SimRail live feed at bounded intervals; only confirmed intervals count. The current position is overwritten, then cleared on ending. Award records store train or station, server, verified approximate distance or time, end date, XP and achievement unlock dates, privately for your own profile. No public ranking or GPS history. You can delete career separately.</p><h2>Control and deletion</h2><p>Use Discord profile &rarr; Hide profile, Log out, or Delete Discord Hub profile. Deletion removes your friendships, invitations, ride group membership, profile, career and community information and revokes all current Hub Discord sessions. Signing in again creates a new Hub ID. Expired session and rate data are removed on subsequent sign-ins. You can also revoke OAuth access in Discord settings. For questions or private assistance, contact the SimRail Hub administrator through the community Discord.</p><p><a href="https://discord.gg/jg2rxtZ68W">SimRail Hub Discord</a></p></html>';
async function cap(env,key,limit,expires){
 const n=await sql(env,'INSERT INTO discord_rates(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count',key,expires,limit).first();
 return !!n;
}
async function auth(req,env,now){
 const client=req.headers.get('X-SimRail-Client')||'',token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
 if(!uuid.test(client)||!hex.test(token))return null;
 return sql(env,'SELECT discord_id,client,token_hash FROM discord_sessions WHERE client=? AND token_hash=? AND expires>?',client,await hash(token),now).first();
}
async function profile(env,discordId){
  const p=await sql(env,'SELECT p.hub_id AS hubId,p.name,p.avatar,coalesce(c.verified_at,0) AS memberVerifiedAt,coalesce(c.visible,0) AS communityVisible FROM discord_profiles p LEFT JOIN discord_community c ON c.discord_id=p.discord_id WHERE p.discord_id=?',discordId).first();
 return p?{...p,communityVisible:!!p.communityVisible}:null;
}
async function callback(req,env,now){
 const q=new URL(req.url).searchParams;
 if(q.getAll('state').length!==1||!hex.test(q.get('state')||'')||q.getAll('code').length>1||q.getAll('iss').length>1||q.has('iss')&&q.get('iss')!=='https://discord.com')return page(false,env.ENABLED);
 // Atomically consume the callback before making the external request.
 const p=await sql(env,"UPDATE login_pending SET phase=CASE WHEN phase='pending-join' THEN 'exchanging-join' ELSE 'exchanging' END WHERE state=? AND phase IN ('pending','pending-join') AND expires>? RETURNING code,verifier,phase",q.get('state'),now).first();
 if(!p)return page(false,env.ENABLED);
 try{
  const c=q.get('code');if(!c||c.length>512||q.has('error'))throw Error('denied');
  const body=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,grant_type:'authorization_code',code:c,redirect_uri:env.REDIRECT_URI,code_verifier:p.verifier});
  if(env.DISCORD_CLIENT_SECRET)body.set('client_secret',env.DISCORD_CLIENT_SECRET);
  const t=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,redirect:'manual',signal:AbortSignal.timeout(12000)});
  if(!t.ok)throw Error('exchange');
  const token=await t.json();
  if(!token.access_token||String(token.token_type).toLowerCase()!=='bearer'||!String(token.scope).split(' ').includes('identify'))throw Error('bad token');
  const r=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token.access_token},redirect:'manual',signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('identity');
  const u=await r.json();if(!id.test(u.id)||(env.ENABLED==='test'&&u.id!==env.DISCORD_TEST_USER_ID)||typeof u.username!=='string')throw Error('bad identity');
  const name=String(u.global_name||u.username).trim().slice(0,100)||'Discord user';
  const avatar=typeof u.avatar==='string'&&/^(a_)?[a-f0-9]{32}$/.test(u.avatar)?'https://cdn.discordapp.com/avatars/'+u.id+'/'+u.avatar+'.png?size=128':null;
  // Random, non-identifying public Hub ID with a DB uniqueness constraint.
  await sql(env,'INSERT INTO discord_profiles(discord_id,hub_id,name,avatar,created) VALUES(?,?,?,?,?) ON CONFLICT(discord_id) DO UPDATE SET name=excluded.name,avatar=excluded.avatar',u.id,'SRH-'+random().slice(0,20).toUpperCase(),name,avatar,now).run();
  // Only verify the signed-in user's membership in the one Hub server.
  // Never store the returned roles/member record, provider tokens, or other guilds.
  if(String(token.scope).split(' ').includes('guilds.members.read')){
   let verified=0;
   try{
    const member=await fetch('https://discord.com/api/v10/users/@me/guilds/'+GUILD_ID+'/member',{headers:{Authorization:'Bearer '+token.access_token},redirect:'manual',signal:AbortSignal.timeout(12000)});
    if(member.ok){const m=await member.json();if(Array.isArray(m.roles)&&typeof m.joined_at==='string'&&(!m.user||m.user.id===u.id))verified=now;}
   }catch{}
   // New client explicitly discloses automatic profile visibility before this join.
   // Legacy verification alone is not consent; explicit hidden profiles remain hidden unless they rejoin.
   const join=verified>0&&p.phase==='exchanging-join'?1:0;
   await sql(env,'INSERT INTO discord_community(discord_id,verified_at,visible) VALUES(?,?,?) ON CONFLICT(discord_id) DO UPDATE SET verified_at=excluded.verified_at,visible=CASE WHEN excluded.visible=1 THEN 1 ELSE discord_community.visible END',u.id,verified,join).run();
  }
  const ready=await sql(env,"UPDATE login_pending SET phase='ready',discord_id=?,verifier='' WHERE code=? AND phase IN ('exchanging','exchanging-join') AND expires>?",u.id,p.code,Date.now()).run();
  // Discord user tokens stay in memory only; never returned or written to D1.
  return page(changed(ready),env.ENABLED);
 }catch{
  await sql(env,"UPDATE login_pending SET phase='failed',verifier='' WHERE code=? AND phase IN ('exchanging','exchanging-join')",p.code).run();
  return page(false,env.ENABLED);
 }
}
export default {
 async fetch(req,env){
  const u=new URL(req.url),now=Date.now();
  if(!['test','public'].includes(env.ENABLED)||!id.test(env.DISCORD_CLIENT_ID||'')||(env.ENABLED==='test'&&!id.test(env.DISCORD_TEST_USER_ID||''))||env.REDIRECT_URI!==u.origin+'/discord/callback')return error('Service not enabled.',503);
  try{
   if(req.method==='GET'&&u.pathname==='/health')return json({ok:true,channel:env.ENABLED});
   if(req.method==='GET'&&u.pathname==='/privacy')return new Response(privacy,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
   if(!((req.method==='GET'&&u.pathname==='/discord/callback')||(req.method==='POST'&&['/v1/discord/start','/v1/discord/poll','/v1/discord/profile','/v1/discord/logout','/v1/discord/delete','/v1/discord/community','/v1/discord/community/visibility','/v1/discord/social','/v1/discord/career'].includes(u.pathname))))return error('Not found.',404);
   const day=Math.floor(now/86400000),until=(day+1)*86400000;
   if(!await cap(env,'all:'+day,env.ENABLED==='public'?6000:2500,until))return error('Daily free service limit reached.',429);
   if(req.method==='GET'&&u.pathname==='/discord/callback')return await callback(req,env,now);
   if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return error('Not found.',404);
   if(Number(req.headers.get('Content-Length')||0)>4096)return error('Too large.',413);
   const raw=await req.text();if(raw.length>4096)return error('Too large.',413);
   let b;try{b=JSON.parse(raw);}catch{return error('Invalid request.');}
   if(!b||typeof b!=='object')return error('Invalid request.');
   if(u.pathname==='/v1/discord/start'){
    if(!uuid.test(b.clientId||''))return error('Invalid client.');
    const ipHash=await hash(req.headers.get('CF-Connecting-IP')||'local');
    if(!await cap(env,'login:'+day+':'+ipHash,12,until)||!await cap(env,'starts:'+day,env.ENABLED==='public'?200:100,until))return error('Login limit reached.',429);
    await env.DB.batch([sql(env,'DELETE FROM login_pending WHERE expires<=?',now),sql(env,'DELETE FROM discord_sessions WHERE expires<=?',now),sql(env,'DELETE FROM discord_rates WHERE expires<=?',now)]);
    const code=crypto.randomUUID(),pollSecret=random(),state=random(),verifier=random(),expires=now+600000;
    await sql(env,'INSERT INTO login_pending(code,client,poll_hash,state,verifier,expires,phase) VALUES(?,?,?,?,?,?,?)',code,b.clientId,await hash(pollSecret),state,verifier,expires,b.community===true&&b.joinCommunity===true?'pending-join':'pending').run();
    const url=new URL('https://discord.com/oauth2/authorize');
    url.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:env.REDIRECT_URI,scope:b.community===true?'identify guilds.members.read':'identify',state,code_challenge:await challenge(verifier),code_challenge_method:'S256'}).toString();
    return json({code,pollSecret,expires,url:url.href});
   }
   if(u.pathname==='/v1/discord/poll'){
    if(!uuid.test(b.code||'')||!hex.test(b.pollSecret||''))return error('Invalid request.');
    const pollHash=await hash(b.pollSecret);
    const p=await sql(env,'SELECT client,phase,discord_id FROM login_pending WHERE code=? AND poll_hash=? AND expires>?',b.code,pollHash,now).first();
    if(!p)return error('Login expired.',410);
    if(p.phase==='failed'||p.phase==='consumed')return error('Login ended.',410);
    if(p.phase!=='ready')return json({state:'pending'});
    const token=random(),expires=now+30*86400000,tokenHash=await hash(token);
    const a=await env.DB.batch([
     sql(env,"INSERT INTO discord_sessions(client,discord_id,token_hash,expires) SELECT client,discord_id,?,? FROM login_pending WHERE code=? AND poll_hash=? AND phase='ready' AND expires>? ON CONFLICT(client) DO UPDATE SET discord_id=excluded.discord_id,token_hash=excluded.token_hash,expires=excluded.expires",tokenHash,expires,b.code,pollHash,now),
     sql(env,"UPDATE login_pending SET phase='consumed' WHERE code=? AND poll_hash=? AND phase='ready' AND expires>?",b.code,pollHash,now)
    ]);
    if(!changed(a[0])||!changed(a[1]))return error('Login ended.',410);
    return json({state:'ready',token,expires,profile:await profile(env,p.discord_id)});
   }
   const s=await auth(req,env,now);if(!s)return error('Sign in again.',401);
   if(u.pathname==='/v1/discord/career')return await career(req,env,s,now,b,cap);
   if(u.pathname==='/v1/discord/social')return await social(req,env,s.discord_id,now,b,cap);
   if(u.pathname==='/v1/discord/profile')return json({profile:await profile(env,s.discord_id)});
   if(u.pathname==='/v1/discord/community/visibility'){
    if(typeof b.visible!=='boolean')return error('Invalid request.');
    const current=await profile(env,s.discord_id);
    if(b.visible&&(!current||current.memberVerifiedAt<=now-MEMBER_TTL))return error('Verify server membership first.',403);
    await sql(env,'INSERT INTO discord_community(discord_id,visible) VALUES(?,?) ON CONFLICT(discord_id) DO UPDATE SET visible=excluded.visible',s.discord_id,b.visible?1:0).run();
    return json({profile:await profile(env,s.discord_id)});
   }
   if(u.pathname==='/v1/discord/community'){
    const current=await profile(env,s.discord_id);
    if(!current?.communityVisible||current.memberVerifiedAt<=now-MEMBER_TTL)return error('Community is private until you opt in and verify membership.',403);
    const list=await sql(env,'SELECT p.hub_id AS hubId,p.name,p.avatar FROM discord_profiles p JOIN discord_community c ON c.discord_id=p.discord_id WHERE c.visible=1 AND c.verified_at>? ORDER BY p.name COLLATE NOCASE LIMIT 50',now-MEMBER_TTL).all();
    return json({members:list.results});
   }
   if(u.pathname==='/v1/discord/delete'){
    if(b.confirm!==true)return error('Explicit confirmation required.');
    await env.DB.batch([
     sql(env,'DELETE FROM login_pending WHERE discord_id=? OR client IN (SELECT client FROM discord_sessions WHERE discord_id=?)',s.discord_id,s.discord_id),
     ...socialDeletion(env,s.discord_id),
     ...careerDeletion(env,s.discord_id),
     sql(env,'DELETE FROM discord_community WHERE discord_id=?',s.discord_id),
     sql(env,'DELETE FROM discord_profiles WHERE discord_id=?',s.discord_id),
     sql(env,'DELETE FROM discord_sessions WHERE discord_id=?',s.discord_id)
    ]);
    return json({ok:true});
   }
   if(u.pathname==='/v1/discord/logout'){await sql(env,'DELETE FROM discord_sessions WHERE client=? AND token_hash=?',s.client,s.token_hash).run();return json({ok:true});}
   return error('Not found.',404);
  }catch{return error('Service unavailable.',503);}
 },
 async scheduled(_event,env){const now=Date.now();await env.DB.batch([sql(env,'DELETE FROM login_pending WHERE expires<=?',now),sql(env,'DELETE FROM discord_sessions WHERE expires<=?',now),sql(env,'DELETE FROM discord_rates WHERE expires<=?',now)]);}
};
