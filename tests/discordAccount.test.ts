import {describe,it,expect,vi} from 'vitest';
import {DiscordAccountService,DISCORD_TEST_ENDPOINT,DISCORD_PUBLIC_ENDPOINT,DISCORD_CLIENT_ID} from '../src/services/DiscordAccountService';
const token='a'.repeat(64),pollSecret='b'.repeat(64),code='a23a9ef8-3d3f-4f89-9ef0-fde951b5ed9a';
const user={hubId:'SRH-1234567890ABCDEF1234',name:'Test driver',avatar:null};
function fixture(enabled=true,evil=false,endpoint=DISCORD_TEST_ENDPOINT,wrongRedirect=false){
 let now=Date.now();const records=new Map<string,string>(),vault={encrypt:(s:string)=>'encrypted:'+s,decrypt:(s:string)=>{if(!s.startsWith('encrypted:'))throw Error();return s.slice(10);}};
 const db={getKv:(key:string)=>records.get(key)??null,setKv:(key:string,value:string)=>{records.set(key,value);}};
 const open=vi.fn(async(_url:string)=>{});
 const fetcher=vi.fn(async(url:string|URL|Request,init?:RequestInit)=>{
  const path=String(url).replace(endpoint,'');
  if(path==='/v1/discord/start'){const u=new URL(evil?'https://evil.invalid/oauth2/authorize':'https://discord.com/oauth2/authorize');u.search=new URLSearchParams({client_id:DISCORD_CLIENT_ID,redirect_uri:(wrongRedirect?DISCORD_TEST_ENDPOINT:endpoint)+'/discord/callback',scope:'identify',response_type:'code',code_challenge_method:'S256',state:'c'.repeat(64),code_challenge:'d'.repeat(43)}).toString();return Response.json({code,pollSecret,expires:now+600000,url:u.href});}
  if(path==='/v1/discord/poll')return Response.json({state:'ready',token,expires:now+86400000,profile:user});
  expect((init?.headers as Record<string,string>).Authorization).toBe('Bearer '+token);
  if(path==='/v1/discord/social')return Response.json({relations:[],group:null});
  return Response.json((path.endsWith('/logout')||path.endsWith('/delete'))?{ok:true}:{profile:user});
 });
 const make=()=>new DiscordAccountService(db,vault,fetcher as typeof fetch,open,enabled,()=>now,endpoint);
 return {make,records,fetcher,open,tick:()=>{now+=6000;}};
}
describe('Discord identity service',()=>{
 it('only authorizes the authenticated TEST owner session, never public or logged out sessions',async()=>{
 const f=fixture(),s=f.make();expect(await s.testOwnerAuthorized()).toBe(false);await s.connect();expect(await s.testOwnerAuthorized()).toBe(false);f.tick();await s.status();expect(await s.testOwnerAuthorized()).toBe(true);await s.logout();expect(await s.testOwnerAuthorized()).toBe(false);
 const publicF=fixture(true,false,DISCORD_PUBLIC_ENDPOINT),publicS=publicF.make();await publicS.connect();publicF.tick();await publicS.status();expect(await publicS.testOwnerAuthorized()).toBe(false);
 });
 it('validates community mutations at the main-process boundary and exposes no session credentials',async()=>{
  const f=fixture(),s=f.make();await expect(s.socialAction({action:'state'})).rejects.toThrow();
  await s.connect();f.tick();await s.status();
  const n=f.fetcher.mock.calls.length;
  await expect(s.socialAction({action:'request',hubId:'invalid'})).rejects.toThrow();
  await expect(s.socialAction({action:'group-plan',plan:{server:'CZ1',station:'Centralna',at:Date.now(),trainNumbers:['123','123']}})).rejects.toThrow();
  expect(f.fetcher.mock.calls.length).toBe(n);
  expect(await s.socialAction({action:'state'})).toEqual({relations:[],group:null});
  const body=JSON.parse(String(f.fetcher.mock.calls.at(-1)?.[1]?.body));expect(body).toEqual({action:'state'});
 });

 it('uses the public callback only for the public endpoint and deletes on explicit action',async()=>{
  const bad=fixture(true,false,DISCORD_PUBLIC_ENDPOINT,true);expect((await bad.make().connect()).pending).toBe(false);expect(bad.open).not.toHaveBeenCalled();
  const f=fixture(true,false,DISCORD_PUBLIC_ENDPOINT),s=f.make();expect((await s.connect()).pending).toBe(true);
  expect(f.open.mock.calls[0][0]).toContain(encodeURIComponent(DISCORD_PUBLIC_ENDPOINT+'/discord/callback'));
  f.tick();expect((await s.status()).connected).toBe(true);
  expect((await s.deleteAccount()).connected).toBe(false);expect(f.records.get('discord.identity.session.v1')).toBe('');
 });

 it('never accesses remote identity when disabled (fixture builds)',async()=>{const f=fixture(false),s=f.make();expect((await s.status()).enabled).toBe(false);await s.connect();expect(f.fetcher).not.toHaveBeenCalled();expect(f.records.size).toBe(0);});
 it('requires a fixed official Discord OAuth URL',async()=>{const f=fixture(true,true),s=f.make();expect((await s.connect()).pending).toBe(false);expect(f.open).not.toHaveBeenCalled();});
 it('polls, persists only encrypted session, restores and revokes',async()=>{const f=fixture(),s=f.make();expect((await s.connect()).pending).toBe(true);expect(f.open).toHaveBeenCalledOnce();f.tick();const state=await s.status();expect(state.profile).toEqual(user);expect(JSON.stringify(state)).not.toContain(token);expect(f.records.get('discord.identity.session.v1')).toMatch(/^encrypted:/);const restarted=f.make();expect((await restarted.status()).profile).toEqual(user);expect((await restarted.logout()).connected).toBe(false);expect(f.records.get('discord.identity.session.v1')).toBe('');});
});
