import {describe,it,expect} from 'vitest';
import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {readBinaryVdf,decodeGameStats,readTextVdf,mostRecentSteamUser,steamAccountId,playMinutesFromConfig,readLocalGameStats} from '../src/services/steamGameStats';
import {GameCareerService} from '../src/services/GameCareerService';
import type {GameStats} from '../src/types/gameStats';
const id='76561197960265729',other='76561197960265730';
const stats=(score=100,updatedAt=100):GameStats=>({score,distanceMetres:123000,dispatcherMinutes:30,playMinutes:200,achievementCount:1,achievementTotal:2,updatedAt});
const z=(s:string)=>Buffer.from(s+'\0');
function binary(o:Record<string,unknown>):Buffer{const chunks:Buffer[]=[];for(const [k,v] of Object.entries(o)){if(typeof v==='number'){const b=Buffer.alloc(4);b.writeInt32LE(v);chunks.push(Buffer.from([2]),z(k),b);}else if(typeof v==='string')chunks.push(Buffer.from([1]),z(k),z(v));else chunks.push(Buffer.from([0]),z(k),binary(v as Record<string,unknown>));}return Buffer.concat([...chunks,Buffer.from([8])]);}
const schema={'1422130':{stats:{'1':{type:'INT',name:'SCORE'},'2':{type:'INT',name:'DISTANCE_M'},'3':{type:'INT',name:'DISPATCHER_TIME'},'4':{type:'ACHIEVEMENTS',bits:{'0':{name:'One'},'31':{name:'Two'}}}}}};
const cache={cache:{'1':{data:100},'2':{data:123000},'3':{data:30},'4':{data:-2147483648}}};
describe('Steam SimRail local cache (read only)',()=>{
 it('decodes correct typed metrics from schema incl signed bitmask',()=>{expect(decodeGameStats(readBinaryVdf(binary(schema)),readBinaryVdf(binary(cache)),200,100)).toEqual(stats());});
 it('never invents zero for missing counters or uses deprecated distance',()=>{const r=decodeGameStats(schema as any,{cache:{'1':{data:5}}},null,1);expect(r.distanceMetres).toBeNull();expect(r.dispatcherMinutes).toBeNull();expect(r.playMinutes).toBeNull();});
 it('rejects duplicate, unknown and truncated VDF',()=>{expect(()=>readBinaryVdf(Buffer.from([0,65,0,9,65,0,8]))).toThrow();expect(()=>readBinaryVdf(Buffer.from([0,65,0]))).toThrow();expect(()=>readTextVdf('"A" { "b" "c" "b" "d" }')).toThrow();expect(steamAccountId('x')).toBeNull();expect(steamAccountId(id)).toBe('1');});
 it('isolates local Steam user and app playtime',()=>{expect(mostRecentSteamUser(readTextVdf('"users" { "'+id+'" {"MostRecent" "1"} "'+other+'" {"MostRecent" "0"} }'))).toBe(id);expect(playMinutesFromConfig(readTextVdf('"UserLocalConfigStore" { "Software" {"Valve" {"Steam" {"Apps" {"1422130" {"Playtime" "200"} "1" {"Playtime" "99"}}}}}}'))).toBe(200);});
 it('reads only exact account cache and returns unavailable for a different account',async()=>{
  const root=await mkdtemp(join(tmpdir(),'srh-game-stats-'));
  try{for(const path of ['config','appcache/stats','userdata/1/config'])await mkdir(join(root,path),{recursive:true});
   await writeFile(join(root,'config/loginusers.vdf'),'"users" {"'+id+'" {"MostRecent" "1"}}');
   await writeFile(join(root,'appcache/stats/UserGameStatsSchema_1422130.bin'),binary(schema));
   await writeFile(join(root,'appcache/stats/UserGameStats_1_1422130.bin'),binary(cache));
   await writeFile(join(root,'userdata/1/config/localconfig.vdf'),'"UserLocalConfigStore" {"Software" {"Valve" {"Steam" {"Apps" {"1422130" {"Playtime" "200"}}}}}}');
   expect((await readLocalGameStats(id,[root])).stats?.score).toBe(100);expect((await readLocalGameStats(other,[root])).stats).toBeNull();
  }finally{await rm(root,{recursive:true,force:true});}
 });
});
describe('local sync state',()=>{
 it('ends a session, stays pending beyond 60 min unless new cumulative update is observed, does not claim per-trip gains',async()=>{
  let t=1000,s=stats(100,999),saved='';const svc=new GameCareerService({getKv:()=>saved,setKv:(_k,v)=>saved=v},async()=>({stats:s,reason:null}),()=>t);
  svc.start(id,'run','ride','cz1','123');t+=100;await svc.end(id,'run');expect((await svc.status(id)).notice?.state).toBe('pending');
  t+=3600001;s=stats(100,t);expect((await svc.status(id)).history[0].state).toBe('pending');
  s=stats(101,t);expect((await svc.status(id)).history[0]).toMatchObject({state:'updated',observedAt:t});
  expect((await svc.status(other)).history).toHaveLength(0);expect((await svc.status(null)).stats).toBeNull();
  expect((await svc.status(id)).history[0]).not.toHaveProperty('endStats');
 });
 it('cannot dismiss or end another user’s record; deduplicates and persists',async()=>{
  let saved='';const db={getKv:()=>saved,setKv:(_k:string,v:string)=>saved=v},read=async()=>({stats:stats(),reason:null});
  const a=new GameCareerService(db,read,()=>200);a.start(id,'run','duty','cz1','Station');a.start(id,'run','duty','cz1','Station');
  await a.end(other,'run');expect((await a.status(id)).history).toHaveLength(0);await a.end(id,'run');a.dismiss(other,'run');
  const b=new GameCareerService(db,read,()=>300);expect((await b.status(id)).notice).not.toBeNull();b.dismiss(id,'run');expect((await b.status(id)).notice).toBeNull();expect((await b.status(id)).history).toHaveLength(1);
 });
});
if(process.env.SRH_VERIFY_LOCAL_STEAM==='1')it('reads actual local Steam file (diagnostic only)',async()=>{
 const root=process.env['ProgramFiles(x86)']+'\\Steam';const login=mostRecentSteamUser(readTextVdf(await readFile(join(root,'config/loginusers.vdf'),'utf8')));expect(login).not.toBeNull();
 const r=await readLocalGameStats(login!,[root]);console.log('Verified local totals',r.stats??r.reason);expect(r.stats,r.reason??'cache').not.toBeNull();expect(r.stats!.score).toBeTypeOf('number');expect(r.stats!.playMinutes).toBeTypeOf('number');
});
