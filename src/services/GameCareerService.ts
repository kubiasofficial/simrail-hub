import type {GameCareerStatus,GameStats,GameSyncRow} from '../types/gameStats';
type Stored=GameSyncRow&{account:string;endStats:GameStats|null;dismissed:boolean};
type Db={getKv(key:string):string|null;setKv(key:string,value:string):void};
const KEY='steam.game-stats-test.v1';
export class GameCareerService{
 private rows:Stored[]=[];
 constructor(private db:Db,private read:(id:string)=>Promise<{stats:GameStats|null;reason:string|null}>,private now=Date.now,private key=KEY){
  try{const rows=JSON.parse(db.getKv(this.key)??'[]');if(Array.isArray(rows))this.rows=rows.filter(r=>r&&typeof r.id==='string'&&typeof r.account==='string').slice(0,100);}catch{}
 }
 private save(){this.db.setKv(this.key,JSON.stringify(this.rows.slice(0,100)));}
 private publicRow(r:Stored):GameSyncRow{const {account,endStats,dismissed,...row}=r;return row;}
 start(account:string,id:string,kind:'ride'|'duty',server:string,target:string){
  if(this.rows.some(r=>r.id===id))return;
  this.rows.unshift({account,id,kind,server,target,started:this.now(),ended:null,state:'active',observedAt:null,endStats:null,dismissed:false});this.rows=this.rows.slice(0,100);this.save();
 }
 async end(account:string,id:string){
  const row=this.rows.find(r=>r.account===account&&r.id===id&&r.ended===null);if(!row)return;
  row.ended=this.now();row.state='pending';this.save();
  // Only a new post-end cache update can settle the synchronization indication.
  const snapshot=(await this.read(account)).stats;
  row.endStats=snapshot&&snapshot.updatedAt!==null&&snapshot.updatedAt<=row.ended?snapshot:null;
  this.save();
 }
 async status(account:string|null):Promise<GameCareerStatus>{
  if(!account)return {enabled:true,steamId:null,stats:null,reason:'Přihlas se přes Steam v profilu Hubu.',history:[],notice:null};
  const {stats,reason}=await this.read(account);let changed=false;
  for(const row of this.rows){
   if(row.account!==account||row.state!=='pending'||row.ended===null||!row.endStats||!stats||stats.updatedAt===null||stats.updatedAt<=row.ended)continue;
   // These are cumulative Steam stats, not independently attributable rewards.
   // Observe a changed relevant cumulative metric only; never calculate or claim this trip's gain.
   const before=row.endStats;
   const rises=(a:number|null,b:number|null)=>a!==null&&b!==null&&b>a;
   if(rises(before.score,stats.score)||(row.kind==='ride'?rises(before.distanceMetres,stats.distanceMetres):rises(before.dispatcherMinutes,stats.dispatcherMinutes))){
    row.state='updated';row.observedAt=stats.updatedAt;changed=true;
   }
  }
  if(changed)this.save();
  const own=this.rows.filter(r=>r.account===account&&r.ended!==null);
  const notice=own.find(r=>!r.dismissed&&this.now()-r.ended!<3600000);
  return {enabled:true,steamId:account,stats,reason,history:own.map(r=>this.publicRow(r)),notice:notice?this.publicRow(notice):null};
 }
 dismiss(account:string,id:string){const row=this.rows.find(r=>r.account===account&&r.id===id);if(row){row.dismissed=true;this.save();}}
}
