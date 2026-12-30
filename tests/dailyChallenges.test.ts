import {describe,it,expect} from 'vitest';
import {DailyChallengeService,challengeDay,dailyTargets} from '../src/services/DailyChallengeService';
import type {GameStats} from '../src/types/gameStats';
const id='76561197960265729',other='76561197960265730';
const first=Date.parse('2026-12-30T06:00:00Z');
const values=(stamp:number|null,extra:Partial<GameStats>={}):GameStats=>({score:100_000,distanceMetres:1_000_000,dispatcherMinutes:300,playMinutes:900,achievementCount:17,achievementTotal:57,updatedAt:stamp,...extra});
function fixture(){let now=first;const kv=new Map<string,string>();let writes=0;const db={getKv:(key:string)=>kv.get(key)??null,setKv:(key:string,value:string)=>{writes++;kv.set(key,value);}};return {db,kv,service:new DailyChallengeService(db,()=>now),get now(){return now},set now(v:number){now=v},get writes(){return writes}};}
describe('daily challenges from observed Steam counters',()=>{
 it('uses Prague dates at midnight and DST, with deterministic alternating targets',()=>{
  expect(challengeDay(Date.parse('2026-12-30T22:59:59Z'))).toBe('2026-12-30');expect(challengeDay(Date.parse('2026-12-30T23:00:00Z'))).toBe('2026-12-31');
  expect(challengeDay(Date.parse('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  expect(new Set(['2026-12-30','2026-12-31'].map(d=>dailyTargets(d).distance))).toEqual(new Set([50_000,100_000]));
 });
 it('requires an authenticated account and a same-day non-future cache snapshot, never awards historical totals',()=>{
  const f=fixture();expect(f.service.observe(null,values(first))).toBeNull();expect(f.writes).toBe(0);
  expect(f.service.observe(id,values(first-86400000))?.goals.every(g=>g.state==='waiting')).toBe(true);
  expect(f.service.observe(id,values(first+100))?.goals.every(g=>g.state==='waiting')).toBe(true);
  const start=f.service.observe(id,values(first-.25))!;expect(start.goals.map(g=>g.progress)).toEqual([0,0,0]);expect(start.badges.every(b=>b.count===0)).toBe(true);
 });
 it('awards each badge exactly once on a later synchronized snapshot and survives reopening',()=>{
  const f=fixture(),targets=dailyTargets(challengeDay(first));f.service.observe(id,values(first));f.now+=600_000;
  const later=values(f.now,{score:100000+targets.score,distanceMetres:1000000+targets.distance,dispatcherMinutes:300+targets.dispatcher});
  const r=f.service.observe(id,later)!;expect(r.goals.every(g=>g.state==='completed')).toBe(true);expect(r.badges.map(b=>b.count)).toEqual([1,1,1]);
  const count=f.writes;const b=new DailyChallengeService(f.db,()=>f.now);expect(b.observe(id,later)?.badges.map(x=>x.count)).toEqual([1,1,1]);expect(f.writes).toBe(count);
  f.now+=60_000;expect(b.observe(id,{...later,updatedAt:f.now,score:999999})?.badges.map(x=>x.count)).toEqual([1,1,1]);
 });
 it('does not count missing metrics, stale/same timestamp or future snapshots',()=>{
  const f=fixture();f.service.observe(id,values(first,{score:null}));f.now+=60_000;
  const same=f.service.observe(id,values(first,{distanceMetres:9_000_000,score:null}))!;expect(same.goals[0].progress).toBe(0);expect(same.goals[1].state).toBe('waiting');
  const future=f.service.observe(id,values(f.now+1,{distanceMetres:9_000_000}))!;expect(future.goals[0].progress).toBe(0);
  const next=f.service.observe(id,values(f.now,{score:500000,distanceMetres:1010000}))!;expect(next.goals[1].progress).toBe(0);expect(next.goals[0].progress).toBe(10000);
 });
 it('blocks a reset counter without treating recovered old totals as new gains',()=>{
  const f=fixture();f.service.observe(id,values(first));f.now+=60000;f.service.observe(id,values(f.now,{score:99000}));f.now+=60000;
  const r=f.service.observe(id,values(f.now,{score:999999}))!;expect(r.goals[1].state).toBe('unavailable');expect(r.badges[1].count).toBe(0);
 });
 it('keeps badge history, resets daily progress, never backfills across midnight or clock rollback',()=>{
  const f=fixture();f.service.observe(id,values(first));f.now=Date.parse('2026-12-30T22:50:00Z');const firstAward=values(f.now,{score:102000});f.service.observe(id,firstAward);
  f.now=Date.parse('2026-12-30T23:05:00Z');let r=f.service.observe(id,firstAward)!;expect(r.day).toBe('2026-12-31');expect(r.goals.every(x=>x.state==='waiting')).toBe(true);expect(r.badges[1].count).toBe(1);
  r=f.service.observe(id,values(f.now,{score:110000}))!;expect(r.goals[1].progress).toBe(0);f.now+=60000;r=f.service.observe(id,values(f.now,{score:112000}))!;expect(r.badges[1].count).toBe(2);
  f.now=first;expect(f.service.observe(id,values(first,{score:999999}))?.issue).toBe('clock');
 });
 it('separates accounts and TEST keys; does not award on another account or installation context',()=>{
  const f=fixture();f.service.observe(id,values(first));f.now+=60000;f.service.observe(id,values(f.now,{score:102000}));
  const b=f.service.observe(other,values(f.now,{score:102000}))!;expect(b.badges[1].count).toBe(0);expect(b.goals[1].progress).toBe(0);
  const test=new DailyChallengeService(f.db,()=>f.now,'steam.daily-challenges-test.v1');expect(test.observe(id,values(f.now,{score:102000}))?.badges[1].count).toBe(0);
 });
 it('does not report an award when saving fails or overwrite invalid stored history',()=>{
  const f=fixture();f.service.observe(id,values(first));f.now+=60000;
  const failed=new DailyChallengeService({getKv:f.db.getKv,setKv:()=>{throw Error('disk')}},()=>f.now);const denied=failed.observe(id,values(f.now,{score:102000}))!;expect(denied.issue).toBe('storage');expect(denied.badges[1].count).toBe(0);
  const key='steam.daily-challenges.v1:'+id;f.kv.set(key,'invalid');expect(f.service.observe(id,values(f.now))?.issue).toBe('storage');expect(f.kv.get(key)).toBe('invalid');
 });
});
