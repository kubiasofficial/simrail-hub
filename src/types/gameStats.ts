export interface GameStats {
 score:number|null; distanceMetres:number|null; dispatcherMinutes:number|null; playMinutes:number|null;
 achievementCount:number|null; achievementTotal:number|null; updatedAt:number|null;
}
export interface GameSyncRow {
 id:string; kind:'ride'|'duty';server:string;target:string;started:number;ended:number|null;
 state:'active'|'pending'|'updated'; observedAt:number|null;
}
export interface GameCareerStatus {
 enabled:boolean; steamId:string|null; stats:GameStats|null; reason:string|null; history:GameSyncRow[];notice:GameSyncRow|null;daily?:DailyChallengeStatus|null;
}

export type DailyChallengeId='distance'|'score'|'dispatcher';
export interface DailyGoal {id:DailyChallengeId;target:number;progress:number|null;state:'waiting'|'active'|'completed'|'unavailable'}
export interface DailyBadge {id:DailyChallengeId;count:number;lastDay:string|null}
export interface DailyChallengeStatus {day:string;goals:DailyGoal[];badges:DailyBadge[];issue:'clock'|'storage'|null}
