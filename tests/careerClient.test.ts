import {describe,it,expect,vi} from 'vitest';
import {DiscordAccountService,DISCORD_TEST_ENDPOINT} from '../src/services/DiscordAccountService';
import type {CareerData,CareerRun} from '../src/types/career';
import {careerLevel} from '../src/types/career';
const token='a'.repeat(64),steamToken='b'.repeat(64),id='11111111-2222-4333-8444-555555555555',client='33333333-2222-4333-8444-555555555555',steamClient='44444444-2222-4333-8444-555555555555';
describe('career main-process integration',()=>{
 it('starts only after opt-in, throttles observations, credits only server award, and clears on logout',async()=>{
  let now=Date.now();const records=new Map<string,string>([['discord.identity.client.v1',client],['discord.identity.session.v1','enc:'+JSON.stringify({token,expires:now+86400000})]]);
  const empty={xp:0,rides:0,duties:0,metres:0,dutySeconds:0};
  const data:CareerData={linked:false,totals:empty,active:null,history:[],award:null,achievements:[]};
  const calls:string[]=[];
  const fetcher=vi.fn(async(url:string|URL|Request,init?:RequestInit)=>{
   expect(String(url).startsWith(DISCORD_TEST_ENDPOINT)).toBe(true);
   const p=String(url).split(DISCORD_TEST_ENDPOINT)[1];if(p.endsWith('/logout'))return Response.json({ok:true});
   const b=JSON.parse(String(init?.body));calls.push(b.action);
   if(b.action==='link'){expect(b).toEqual({action:'link',consent:true,steamClient,steamToken});data.linked=true;}
   if(b.action==='start'){expect(b).toEqual({action:'start',id,kind:'ride',server:'cz1',target:'1234'});data.active={id,kind:'ride',server:'cz1',target:'1234',started:now,observedAt:now,ended:null,seconds:0,metres:0,xp:0,state:'active',verified:true};}
   if(b.action==='pulse')data.active={...data.active!,observedAt:now,seconds:120,metres:2100};
   if(b.action==='end'){const row:CareerRun={...data.active!,observedAt:now,ended:now,seconds:300,metres:4800,xp:8,state:'ended'};data.active=null;data.history=[row];data.award=row;data.totals={...empty,xp:8,rides:1,metres:4800};}
   return Response.json(data);
  });
  const s=new DiscordAccountService({getKv:k=>records.get(k)??null,setKv:(k,v)=>{records.set(k,v);}}, {encrypt:t=>'enc:'+t,decrypt:t=>t.slice(4)},fetcher as typeof fetch,async()=>{},true,()=>now,DISCORD_TEST_ENDPOINT);
  expect((await s.careerStart(id,'ride','cz1','1234')).data?.linked).toBe(false);expect(calls).toEqual(['state']);
  expect((await s.careerLink({steamClient,steamToken})).data?.linked).toBe(true);
  await s.careerStart(id,'ride','cz1','1234');
  await s.careerPulse(id);expect(calls).toEqual(['state','link','start']);
  now+=120000;await s.careerPulse(id);expect(calls.at(-1)).toBe('pulse');expect((await s.careerStatus()).data?.totals.xp).toBe(0);
  now+=120000;const end=await s.careerEnd(id);expect(end.notice?.xp).toBe(8);expect(end.data?.totals.xp).toBe(8);
  expect(JSON.stringify(end)).not.toContain(steamToken);expect([...records.values()].join('')).not.toContain(steamToken);
  s.dismissCareerNotice();await s.careerEnd(id);expect((await s.careerStatus()).notice).toBeNull();await s.logout();expect((await s.careerStatus()).data).toBeNull();
 });
 it('levels are based on earned XP only',()=>{expect(careerLevel(0).level).toBe(1);expect(careerLevel(499).progress).toBe(499);expect(careerLevel(500).level).toBe(2);expect(careerLevel(2000).rank).toBe('Železničář');});
});
