export type GameNotice={kind:'next-station';station:string}|{kind:'delay';delayMin:number}|{kind:'career-ride-ended'|'career-duty-ended'};

export function gameNotice(kind:unknown,station:unknown,delayMin:unknown):GameNotice|null{
 if(kind==='next-station'&&typeof station==='string'){
  const name=station.trim();
  if(name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f]/.test(name))return {kind,station:name};
 }
 if(kind==='career-ride-ended'||kind==='career-duty-ended')return {kind};
 if(kind==='delay'&&typeof delayMin==='number'&&Number.isSafeInteger(delayMin)&&delayMin>=5&&delayMin<1440)return {kind,delayMin};
 return null;
}

export class GameNoticeHistory {
 private readonly seen=new Set<string>();

 accept(key:unknown):boolean {
  if(typeof key!=='string'||key.length===0||key.length>256||/[\x00-\x1f\x7f]/.test(key)||this.seen.has(key))return false;
  this.seen.add(key);
  if(this.seen.size>512)this.seen.delete(this.seen.values().next().value!);
  return true;
 }

 clear(){this.seen.clear();}
}
