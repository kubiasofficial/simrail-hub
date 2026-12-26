export interface GameStats {
 score:number|null; distanceMetres:number|null; dispatcherMinutes:number|null; playMinutes:number|null;
 achievementCount:number|null; achievementTotal:number|null; updatedAt:number|null;
}
export interface GameSyncRow {
 id:string; kind:'ride'|'duty';server:string;target:string;started:number;ended:number|null;
 state:'active'|'pending'|'updated'; observedAt:number|null;
}
export interface GameCareerStatus {
 enabled:boolean; steamId:string|null; stats:GameStats|null; reason:string|null; history:GameSyncRow[];notice:GameSyncRow|null;
}
