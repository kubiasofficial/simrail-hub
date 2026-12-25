// Private, opt-in career. All credits come from independently observed official SimRail data.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i, token=/^[a-f0-9]{64}$/, steam=/^7656\d{13}$/;
const DAY=86400000, BASE='https://panel.simrail.eu:8084';
const sql=(env,q,...args)=>env.DB.prepare(q).bind(...args);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(message,status=400)=>json({error:message},status);
const publicRun=r=>({id:r.id,kind:r.kind,server:r.server,target:r.target,started:r.started,observedAt:r.last_at,ended:r.ended??null,seconds:r.seconds,metres:r.metres,xp:r.xp,state:r.state,verified:!!r.verified});
const empty={xp:0,rides:0,duties:0,metres:0,dutySeconds:0};
// One bulk statement, inside the same atomic batch as the verified XP award.
const unlockAchievements="WITH goals(achievement) AS (VALUES ('first-ride'),('100-km'),('1000-km'),('first-duty'),('signal-master'),('guardian'),('universal'),('master'),('legend'))\n INSERT OR IGNORE INTO career_achievements(discord_id,achievement,unlocked,run_id)\n SELECT p.discord_id,g.achievement,r.ended,r.id\n FROM career_profiles p JOIN career_runs r ON r.id=? AND r.discord_id=p.discord_id\n CROSS JOIN goals g\n WHERE p.discord_id=? AND r.state='ended' AND r.ended=? AND r.xp>0 AND CASE g.achievement\n WHEN 'first-ride' THEN p.rides>=1\n WHEN '100-km' THEN p.metres>=100000\n WHEN '1000-km' THEN p.metres>=1000000\n WHEN 'first-duty' THEN p.duties>=1\n WHEN 'signal-master' THEN p.duty_seconds>=36000\n WHEN 'guardian' THEN p.duty_seconds>=360000\n WHEN 'universal' THEN p.rides>=1 AND p.duties>=1\n WHEN 'master' THEN p.xp>=4500\n WHEN 'legend' THEN p.xp>=24500\n ELSE 0 END";
async function state(env,id,award=null){
 const p=await sql(env,'SELECT xp,rides,duties,metres,duty_seconds AS dutySeconds FROM career_profiles WHERE discord_id=?',id).first();
 if(!p)return {linked:false,totals:empty,active:null,history:[],award:null,achievements:[]};
 const a=await sql(env,"SELECT * FROM career_runs WHERE discord_id=? AND state='active'",id).first();
 const h=await sql(env,"SELECT * FROM career_runs WHERE discord_id=? AND state<>'active' ORDER BY ended DESC LIMIT 25",id).all();
 const achievements=await sql(env,'SELECT achievement AS id,unlocked AS unlockedAt,run_id AS runId FROM career_achievements WHERE discord_id=? ORDER BY unlocked,achievement LIMIT 9',id).all();
 return {linked:true,totals:p,active:a?publicRun(a):null,history:h.results.map(publicRun),award:award?publicRun(award):null,achievements:achievements.results};
}
export function careerDeletion(env,id){return [sql(env,'DELETE FROM career_achievements WHERE discord_id=?',id),sql(env,'DELETE FROM career_runs WHERE discord_id=?',id),sql(env,'DELETE FROM career_profiles WHERE discord_id=?',id)];}
async function bounded(response,limit){
 if(!response.ok||Number(response.headers.get('Content-Length')||0)>limit)throw Error('unavailable');
 const reader=response.body?.getReader();if(!reader)throw Error('empty');
 const decoder=new TextDecoder(),parts=[];let size=0;
 try{for(;;){const r=await reader.read();if(r.done)break;if((size+=r.value.length)>limit){await reader.cancel();throw Error('large');}parts.push(decoder.decode(r.value,{stream:true}));}parts.push(decoder.decode());return JSON.parse(parts.join(''));}finally{reader.releaseLock();}
}
const pick=(r,a,b)=>r?.[a]??r?.[b];
export function careerSample(raw,kind,target,steamId){
 const rows=Array.isArray(raw)?raw:raw?.data??raw?.Data;
 if(raw?.result===false||raw?.Result===false||!Array.isArray(rows))throw Error('unavailable');
 if(kind==='duty'){
  const found=rows.filter(s=>pick(s,'Name','name')===target);
  if(found.length!==1)return null;
  const dispatchers=pick(found[0],'DispatchedBy','dispatchedBy');
  if(!Array.isArray(dispatchers)||!dispatchers.some(d=>d?.SteamId===steamId))return null;
  return {run:null,lat:null,lon:null};
 }
 const found=rows.filter(t=>pick(t,'TrainNoLocal','trainNoLocal')===target);
 if(found.length!==1)return null;
 const t=found[0],d=pick(t,'TrainData','trainData'),run=pick(t,'RunId','runId');
 if(pick(d,'ControlledBySteamID','controlledBySteamID')!==steamId||String(pick(t,'Type','type')).toLowerCase()!=='user'||typeof run!=='string'||!run||run.length>160)return null;
 const get=prefix=>Object.entries(d??{}).find(([k,v])=>k.toLowerCase().startsWith(prefix)&&Number.isFinite(v))?.[1];
 const lat=get('lat'),lon=get('lon');if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(!lat&&!lon))return null;
 return {run,lat,lon};
}
async function sample(env,kind,server,target,steamId,fetcher){
 const url=BASE+'/'+(kind==='ride'?'trains-open':'stations-open')+'?serverCode='+encodeURIComponent(server);
 const response=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(Number(response.headers.get('Age')||0)>30)throw Error('stale');
 return careerSample(await bounded(response,8000000),kind,target,steamId);
}
export function careerGain(prev,current,now,end=false){
 const elapsed=now-prev.last_at;
 if(!current||!prev.verified||elapsed<(end?30000:90000)||elapsed>180000||prev.run!==current.run)return {seconds:0,metres:0};
 const seconds=Math.floor(elapsed/1000);if(prev.kind==='duty')return {seconds,metres:0};
 if(![prev.lat,prev.lon,current.lat,current.lon].every(Number.isFinite))return {seconds:0,metres:0};
 const rad=Math.PI/180,a=Math.sin((current.lat-prev.lat)*rad/2)**2+Math.cos(prev.lat*rad)*Math.cos(current.lat*rad)*Math.sin((current.lon-prev.lon)*rad/2)**2;
 const metres=Math.round(6371000*2*Math.asin(Math.sqrt(Math.min(1,a))));
 // GPS jitter, impossible movement or stopped trains earn no distance.
 if(metres>seconds*100+100)return {seconds:0,metres:0};
 return {seconds,metres:metres<25?0:metres};
}
export function careerPoints(kind,seconds,metres){return kind==='ride'?(seconds>=240&&metres>=2000?Math.floor(metres/1000)*2:0):(seconds>=300?Math.floor(seconds/60):0);}
export async function career(req,env,session,now,b,cap,fetcher=globalThis.fetch){
 const id=session.discord_id,client=session.client,action=b?.action,day=Math.floor(now/DAY),until=(day+1)*DAY;
 if(!['state','link','start','pulse','end','delete'].includes(action))return error('Invalid career action.');
 // Keep a small separate budget for finalizing already verified work, even after the sample budget is exhausted.
 const final=action==='end'||action==='delete';
 if(!await cap(env,(final?'career-final:':'career-all:')+day,final?(env.ENABLED==='public'?200:60):(env.ENABLED==='public'?1800:450),until)||!await cap(env,(final?'career-final-user:':'career-user:')+day+':'+id,final?25:160,until))return error('Bezplatný denní limit kariéry. Zkus to později.',429);
 if(action==='state')return json(await state(env,id));
 if(action==='delete'){
  if(b.confirm!==true)return error('Vyžadováno potvrzení.');
  await env.DB.batch(careerDeletion(env,id));return json(await state(env,id));
 }
 if(action==='link'){
  if(b.consent!==true||!uuid.test(b.steamClient??'')||!token.test(b.steamToken??''))return error('Ověř přihlášení přes Steam.',401);
  if(!await cap(env,'career-link:'+day+':'+id,6,until))return error('Limit ověření.',429);
  // Fixed channel-specific Hub Steam backend; never send credentials to a caller-supplied URL.
  const endpoint=env.ENABLED==='public'?'https://simrail-hub-accounts.suslik-kuba.workers.dev':'https://simrail-hub-accounts-test.suslik-kuba.workers.dev';
  let steamId;try{
   const r=await fetcher(endpoint+'/v1/profile',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+b.steamToken,'X-SimRail-Client':b.steamClient},body:'{}',redirect:'manual',signal:AbortSignal.timeout(10000)});
   steamId=(await bounded(r,100000))?.profile?.steamId;
  }catch{return error('Přihlášení přes Steam není aktuálně ověřené.',403);}
  if(!steam.test(steamId??''))return error('Steam není ověřen.',403);
  await sql(env,'INSERT OR IGNORE INTO career_profiles(discord_id,steam_id,created) VALUES(?,?,?)',id,steamId,now).run();
  const link=await sql(env,'SELECT steam_id FROM career_profiles WHERE discord_id=?',id).first();
  if(!link||link.steam_id!==steamId)return error('Tento Steam nebo Hub ID je již spojen s jinou kariérou.',409);
  return json(await state(env,id));
 }
 const p=await sql(env,'SELECT steam_id FROM career_profiles WHERE discord_id=?',id).first();
 if(!p)return error('Nejdřív aktivuj kariéru.',403);
 if(!uuid.test(b.id??''))return error('Neplatné ID záznamu.');
 const existing=await sql(env,'SELECT * FROM career_runs WHERE id=?',b.id).first();
 if(existing&&(existing.discord_id!==id||existing.client!==client))return error('Záznam není dostupný.',404);
 if(action==='start'){
  if(existing)return json(await state(env,id));
  const {kind,server,target}=b;
  if(!['ride','duty'].includes(kind)||typeof server!=='string'||!/^[\w-]{1,40}$/.test(server)||typeof target!=='string'||!target.trim()||target.length>150||/[\u0000-\u001f]/.test(target)||kind==='ride'&&!/^\d{1,12}$/.test(target))return error('Neplatný vlak nebo stanice.');
  if(!await cap(env,'career-start:'+day+':'+id,20,until))return error('Denní limit nástupů.',429);
  // An old abandoned recording cannot earn points by leaving a PC running.
  const active=await sql(env,"SELECT * FROM career_runs WHERE discord_id=? AND state='active'",id).first();
  if(active&&now-active.last_at<1200000)return error('Nejdřív ukonči předchozí evidenci kariéry.',409);
  if(active)await sql(env,"UPDATE career_runs SET state='interrupted',ended=last_at,verified=0,lat=NULL,lon=NULL WHERE id=? AND state='active' AND last_at=?",active.id,active.last_at).run();
  let s;try{s=await sample(env,kind,server.toLowerCase(),target,p.steam_id,fetcher);}catch{return error('SimRail API nyní nelze ověřit.',503);}
  if(!s)return error(kind==='ride'?'API nepotvrzuje, že vlak řídí tvůj Steam.':'API nepotvrzuje, že tvůj Steam obsadil tuto stanici.',409);
  const a=await sql(env,'INSERT OR IGNORE INTO career_runs(id,discord_id,client,kind,server,target,run,started,last_at,lat,lon) VALUES(?,?,?,?,?,?,?,?,?,?,?)',b.id,id,client,kind,server.toLowerCase(),target,s.run,now,now,s.lat,s.lon).run();
  if(a.meta.changes!==1)return error('Jiná evidence je již aktivní.',409);
  return json(await state(env,id));
 }
 if(!existing)return error('Záznam nebyl ověřen.',404);
 if(existing.state!=='active')return json(await state(env,id,action==='end'&&existing.state==='ended'?existing:null));
 const end=action==='end';
 if(!end&&now-existing.last_at<90000)return json(await state(env,id));
 let current=null;try{current=await sample(env,existing.kind,existing.server,existing.target,p.steam_id,fetcher);}catch{if(!end)return error('SimRail API není dostupné.',503);}
 // A changed run cannot accrue to the old session.
 if(current?.run!==existing.run)current=null;
 const gain=careerGain(existing,current,now,end),seconds=existing.seconds+gain.seconds,metres=existing.metres+gain.metres;
 if(!end){
  await sql(env,"UPDATE career_runs SET last_at=?,verified=?,lat=?,lon=?,seconds=?,metres=? WHERE id=? AND state='active' AND last_at=?",now,current?1:0,current?.lat??null,current?.lon??null,seconds,metres,b.id,existing.last_at).run();
  return json(await state(env,id));
 }
 const xp=careerPoints(existing.kind,seconds,metres);
 // One compare-and-swap and one aggregate change in the same D1 transaction. Replays return existing result.
 const changes=await env.DB.batch([
  sql(env,"UPDATE career_runs SET state='ended',ended=?,last_at=?,verified=?,lat=NULL,lon=NULL,seconds=?,metres=?,xp=? WHERE id=? AND state='active' AND last_at=?",now,now,current?1:0,seconds,metres,xp,b.id,existing.last_at),
  sql(env,'UPDATE career_profiles SET xp=xp+?,rides=rides+?,duties=duties+?,metres=metres+?,duty_seconds=duty_seconds+? WHERE discord_id=? AND changes()=1',xp,xp&&existing.kind==='ride'?1:0,xp&&existing.kind==='duty'?1:0,xp&&existing.kind==='ride'?metres:0,xp&&existing.kind==='duty'?seconds:0,id),
  sql(env,unlockAchievements,b.id,id,now)
 ]);
 const finished=await sql(env,'SELECT * FROM career_runs WHERE id=? AND discord_id=?',b.id,id).first();
 if(finished?.state!=='ended')return error('Záznam se právě aktualizuje. Zkus ukončení znovu.',409);
 return json(await state(env,id,finished));
}
