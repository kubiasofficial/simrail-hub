import type {AdminDownloadStatus,DownloadStats,ReleaseDownload} from '../types/adminDownloads';
const base='https://api.github.com/repos/kubiasofficial/simrail-hub/releases';
const pages=5, perPage=100, ttl=600000;
export function parseRelease(raw:unknown):ReleaseDownload|null {
 const r=raw as Record<string,unknown>;
 if(!r||r.draft!==false||typeof r.tag_name!=='string'||!/^v?\d+\.\d+\.\d+(?:[-.][\w.-]+)?$/.test(r.tag_name)||typeof r.published_at!=='string'||!Number.isFinite(Date.parse(r.published_at))||!Array.isArray(r.assets))return null;
 let setup=0,portable=0;
 for(const a of r.assets){if(!a||typeof a.name!=='string'||!Number.isSafeInteger(a.download_count)||a.download_count<0)continue;const match=/^SimRail[- ]Hub[- ](Setup|Portable)[- ].+\.exe$/i.exec(a.name);if(!match)continue;if(match[1].toLowerCase()==='setup')setup+=a.download_count;else portable+=a.download_count;}
 return {tag:r.tag_name,publishedAt:r.published_at,prerelease:r.prerelease===true,setup,portable};
}
export class AdminDownloadsService {
 private data:DownloadStats|null=null;private error:string|null=null;private next=0;private flight:Promise<void>|null=null;
 constructor(private fetcher:typeof fetch,private now=Date.now){}
 private async update(){
  const rows:ReleaseDownload[]=[];let complete=false;const seen=new Set<string>();
  try{
   for(let p=1;p<=pages;p++){
    const r=await this.fetcher(`${base}?per_page=${perPage}&page=${p}`,{headers:{'Accept':'application/vnd.github+json','User-Agent':'SimRail-Hub','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(r.status===429||r.status===403){const reset=Number(r.headers.get('x-ratelimit-reset'))*1000;this.next=Math.max(this.now()+ttl,Number.isFinite(reset)?reset:0);throw Error('rate-limit');}
    if(!r.ok)throw Error('unavailable');
    const list:unknown=await r.json();if(!Array.isArray(list)||list.length>perPage)throw Error('invalid');
    for(const v of list){const item=parseRelease(v);if(item&&!seen.has(item.tag)){seen.add(item.tag);rows.push(item);}}
    if(list.length<perPage||!r.headers.get('link')?.includes('rel="next"')){complete=true;break;}
   }
   rows.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
   this.data={releases:rows,setup:rows.reduce((n,r)=>n+r.setup,0),portable:rows.reduce((n,r)=>n+r.portable,0),updatedAt:this.now(),complete};this.error=null;this.next=this.now()+ttl;
  }catch(e){this.error=(e as Error).message==='rate-limit'?'GitHub rate limit':'GitHub unavailable';this.next=Math.max(this.next,this.now()+120000);}
 }
 async get():Promise<AdminDownloadStatus>{if(this.now()>=this.next){this.flight??=this.update().finally(()=>{this.flight=null;});await this.flight;}return {data:this.data,error:this.error,retryAt:this.next||null};}
}
