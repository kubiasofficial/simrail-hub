export interface DiscordProfile {hubId:string;name:string;avatar:string|null;memberVerifiedAt?:number;communityVisible?:boolean}
export interface DiscordAccountStatus {enabled:boolean;pending:boolean;connected:boolean;profile:DiscordProfile|null;error:string|null}
