import type {DriveSession} from '../types/driving';
export type CabSelection={mode:'live'|'demo';server:string|null;train:string|null};
export type TrackedTrain={server:string;number:string;runId:string|null};
export const sameServer=(a:string|null|undefined,b:string|null|undefined)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase();
export function pinnedCab(current:CabSelection,patch:Partial<CabSelection>,drive:Pick<DriveSession,'server'|'number'>|null|undefined):CabSelection{
 return drive?{mode:'live',server:drive.server,train:drive.number}:{...current,...patch};
}
export function canAnnounceDrive(drive:Pick<DriveSession,'server'|'number'|'runId'>|null|undefined,mode:'live'|'demo',train:{serverCode:string;number:string;runId:string|null}|null|undefined):boolean{
 return !drive||mode==='live'&&!!train&&sameServer(drive.server,train.serverCode)&&drive.number===train.number&&(!drive.runId||drive.runId===train.runId);
}
export function mapCabAction(current:CabSelection,target:CabSelection,drive:Pick<DriveSession,'server'|'number'>|null|undefined):'own'|'confirm'|'open'{
 if(drive)return 'own';
 if(current.train&&current.mode==='live'&&(target.mode!=='live'||!sameServer(current.server,target.server)||current.train!==target.train))return 'confirm';
 return 'open';
}
