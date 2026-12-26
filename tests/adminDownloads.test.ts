import {describe,it,expect,vi} from 'vitest';
import {AdminDownloadsService,parseRelease} from '../src/services/AdminDownloadsService';
const asset=(name:string,download_count:number)=>({name,download_count});
const release=(tag_name='v2.3.0')=>({tag_name,published_at:'2026-12-25T18:00:00Z',draft:false,prerelease:false,assets:[asset('SimRail-Hub-Setup-2.3.0.exe',3),asset('SimRail-Hub-Portable-2.3.0.exe',2),asset('latest.yml',900),asset('SHA256SUMS.txt',10),asset('SimRail-Hub-Setup-2.3.0.exe.blockmap',800)]});
describe('Admin release download metrics',()=>{
 it('counts only published setup and portable EXE, ignoring metadata, blockmap and drafts',()=>{expect(parseRelease(release())).toMatchObject({setup:3,portable:2});expect(parseRelease({...release(),draft:true})).toBeNull();});
 it('caches successful real totals, retains last values on rate limit, and avoids retries until allowed',async()=>{
  let now=1000000;const api=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([release()])).mockResolvedValueOnce(new Response('',{status:403,headers:{'x-ratelimit-reset':String((now+3600000)/1000)}}));
  const service=new AdminDownloadsService(api,()=>now);
  expect((await service.get()).data).toMatchObject({setup:3,portable:2,complete:true,updatedAt:now});await service.get();expect(api).toHaveBeenCalledTimes(1);now+=600001;
  const r=await service.get();expect(r.data?.setup).toBe(3);expect(r.error).toBe('GitHub rate limit');await service.get();expect(api).toHaveBeenCalledTimes(2);
 });
 it('follows bounded pagination and deduplicates release tags',async()=>{
  const first=Array.from({length:100},(_,i)=>release('v2.3.'+i));const api=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(first,{headers:{link:'<https://api.github.com/page=2>; rel="next"'}})).mockResolvedValueOnce(Response.json([release('v2.3.5'),release('v2.4.0')]));
  const r=await new AdminDownloadsService(api).get();expect(r.data?.releases.length).toBe(101);expect(r.data?.setup).toBe(303);expect(r.data?.complete).toBe(true);
 });
 it('never fabricates zero counts after network failure',async()=>{const api=vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));expect(await new AdminDownloadsService(api).get()).toMatchObject({data:null,error:'GitHub unavailable'});});
});
