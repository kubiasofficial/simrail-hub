export type RankingPeriod='week'|'month'|'all';
export interface SteamProfile {steamId:string;name:string;avatar:string|null;public:boolean}
export interface VerifiedTrip {local?:boolean|number;id:string;server:string;number:string;origin:string;destination:string;started:number;ended:number|null;seconds:number;metres:number;state:string}
export interface SteamVerification {tripId:string;server:string;number:string;state:'waiting'|'verified'|'unavailable'|'other-driver'|'ended';verifiedAt:number|null}
export interface SteamAccountStatus {verification?:SteamVerification|null;retryAt?:number|null;enabled:boolean;connected:boolean;pending:boolean;error:string|null;profile:SteamProfile|null;totals:{seconds:number;metres:number};history:VerifiedTrip[];activeTripId:string|null}
export interface SteamRanking {period:RankingPeriod;rows:{steamId:string;name:string;avatar:string|null;seconds:number}[]}
