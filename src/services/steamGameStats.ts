import {readFile,stat} from 'node:fs/promises';
import {join,win32} from 'node:path';
import {windowsSteamPath} from './SteamService';
import type {GameStats} from '../types/gameStats';
type Vdf={ [key:string]:unknown };
function obj(v:unknown):Vdf{return v&&typeof v==='object'&&!Array.isArray(v)?v as Vdf:Object.create(null);}
export function readBinaryVdf(buf:Buffer):Vdf {
 if(buf.length>2_000_000)throw Error('Oversize cache');
 let pos=0,entries=0;
 function str(){const i=buf.indexOf(0,pos);if(i<0||i-pos>100_000)throw Error('VDF string');const s=buf.toString('utf8',pos,i);pos=i+1;return s;}
 function read(depth:number):Vdf{
  if(depth>32)throw Error('VDF depth');const result:Vdf=Object.create(null);
  while(pos<buf.length){const t=buf[pos++];if(t===8||t===11)return result;if(++entries>40_000)throw Error('VDF entries');
   const key=str();if(Object.hasOwn(result,key))throw Error('VDF duplicate');let val:unknown;
   switch(t){case 0:val=read(depth+1);break;case 1:val=str();break;case 2:val=buf.readInt32LE(pos);pos+=4;break;case 3:val=buf.readFloatLE(pos);pos+=4;break;case 7:val=buf.readBigUInt64LE(pos);pos+=8;break;default:throw Error('VDF type');}result[key]=val;
  }if(depth!==0)throw Error('VDF truncated');return result;
 }return read(0);
}
export function readTextVdf(value:string):Vdf {
 const tokens=value.match(/"(?:\\.|[^"\\])*"|[{}]/g)??[];let at=0;
 if(tokens.length>100_000)throw Error('VDF entries');
 const decode=(x:string)=>{if(!x.startsWith('"'))throw Error('VDF token');return x.slice(1,-1).replace(/\\(["\\])/g,'$1');};
 function parse(depth:number):Vdf{if(depth>32)throw Error('VDF depth');const result:Vdf=Object.create(null);while(at<tokens.length){const key=tokens[at++];if(key==='}')return result;const k=decode(key),v=tokens[at++];if(!v||Object.hasOwn(result,k))throw Error('VDF invalid');result[k]=v==='{'?parse(depth+1):decode(v);}if(depth)throw Error('VDF truncated');return result;}
 return parse(0);
}
const appId='1422130';
export function steamAccountId(steamId:string):string|null {
 if(!/^7656\d{13}$/.test(steamId))return null;
 const n=BigInt(steamId)-76561197960265728n;return n>0n&&n<=4294967295n?n.toString():null;
}
const number=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
function textNumber(v:unknown){return typeof v==='string'&&/^\d{1,12}$/.test(v)?number(Number(v)):null;}
export function decodeGameStats(schema:Vdf,cache:Vdf,playMinutes:number|null,updatedAt:number):GameStats {
 const defs=obj(obj(schema[appId]).stats),data=obj(cache.cache);
 if(!Object.keys(defs).length||!Object.keys(data).length)throw Error('VDF schema');
 const values:Record<string,number|null>=Object.create(null);let count=0,total=0;
 for(const [id,raw] of Object.entries(defs)){
  const def=obj(raw),record=obj(data[id]);
  if(def.type==='ACHIEVEMENTS'){
   const bits=Object.keys(obj(def.bits)).filter(k=>/^\d{1,2}$/.test(k)&&Number(k)<32);
   total+=bits.length;const mask=record.data;
   if(typeof mask==='number'&&Number.isInteger(mask))for(const bit of bits)if(((mask>>>0)>>>Number(bit))&1)count++;
  }else if(typeof def.name==='string'&&def.type==='INT')values[def.name]=number(record.data);
 }
 return {score:values.SCORE??null,distanceMetres:values.DISTANCE_M??null,dispatcherMinutes:values.DISPATCHER_TIME??null,playMinutes,achievementCount:total?count:null,achievementTotal:total||null,updatedAt};
}
function entry(v:Vdf,k:string){return v[Object.keys(v).find(x=>x.toLowerCase()===k.toLowerCase())??''];}
export function playMinutesFromConfig(v:Vdf):number|null{
 const system=obj(entry(obj(entry(v,'UserLocalConfigStore')),'Software')),valve=obj(entry(system,'Valve')),steam=obj(entry(valve,'Steam')),apps=obj(entry(steam,'Apps'));
 return textNumber(entry(obj(apps[appId]),'Playtime'));
}
export function mostRecentSteamUser(v:Vdf):string|null{
 const users=obj(entry(v,'users'));const accounts=Object.entries(users).filter(([id])=>steamAccountId(id));
 const selected=accounts.filter(([,val])=>entry(obj(val),'MostRecent')==='1');
 return selected.length===1?selected[0][0]:selected.length===0&&accounts.length===1?accounts[0][0]:null;
}
async function bounded(path:string,max:number){const before=await stat(path);if(!before.isFile()||before.size>max)throw Error('Cache unavailable');const bytes=await readFile(path);const after=await stat(path);if(bytes.length!==before.size||before.size!==after.size||before.mtimeMs!==after.mtimeMs)throw Error('Cache changed');return {bytes,mtime:after.mtimeMs};}
export async function readLocalGameStats(steamId:string,roots?:string[]):Promise<{stats:GameStats|null;reason:string|null}> {
 const account=steamAccountId(steamId);if(!account)return {stats:null,reason:'Přihlas se přes Steam v profilu Hubu.'};
 if(!roots&&process.platform!=='win32')return {stats:null,reason:'Místní statistiky Steamu jsou dostupné v systému Windows.'};
 const places=roots??[await windowsSteamPath(),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Steam'),process.env.ProgramFiles&&join(process.env.ProgramFiles,'Steam')].filter((x):x is string=>!!x&&win32.isAbsolute(x));
 let wrong=false;
 for(const root of new Set(places)){
  try{
   const users=readTextVdf((await bounded(join(root,'config','loginusers.vdf'),2_000_000)).bytes.toString('utf8'));
   if(mostRecentSteamUser(users)!==steamId){wrong=true;continue;}
   const dir=join(root,'appcache','stats');
   const schema=await bounded(join(dir,'UserGameStatsSchema_'+appId+'.bin'),2_000_000);
   const cache=await bounded(join(dir,'UserGameStats_'+account+'_'+appId+'.bin'),2_000_000);
   let minutes:number|null=null;
   try{minutes=playMinutesFromConfig(readTextVdf((await bounded(join(root,'userdata',account,'config','localconfig.vdf'),20_000_000)).bytes.toString('utf8')));}catch{}
   const stats=decodeGameStats(readBinaryVdf(schema.bytes),readBinaryVdf(cache.bytes),minutes,cache.mtime);
   if(stats.score===null&&stats.distanceMetres===null&&stats.dispatcherMinutes===null&&stats.achievementCount===null)continue;
   return {stats,reason:null};
  }catch{/* absence, parsing errors, partial Steam writes: no fabricated totals */}
 }
 return {stats:null,reason:wrong?'Aktivní místní účet Steamu se neshoduje s propojeným účtem.':'Steam zatím nemá dostupné místní statistiky SimRailu. Spusť hru a nech Steam synchronizovat.'};
}
