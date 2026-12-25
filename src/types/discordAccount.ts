export interface DiscordProfile {hubId:string;name:string;avatar:string|null;memberVerifiedAt?:number;communityVisible?:boolean}
export interface DiscordAccountStatus {enabled:boolean;pending:boolean;connected:boolean;profile:DiscordProfile|null;error:string|null}

export type DiscordRelation = DiscordProfile & {status:'friend'|'incoming'|'outgoing'};
export type DiscordRideMember=DiscordProfile & {accepted:boolean};
export interface DiscordRideProposal {server:string;station:string;at:number;trainNumbers:string[]}
export interface DiscordGroup {id:string;owner:DiscordProfile|null;own:boolean;accepted:boolean;members:DiscordRideMember[];proposal:(DiscordRideProposal & {createdAt:number})|null}
export interface DiscordSocialState {relations:DiscordRelation[];group:DiscordGroup|null}
export type DiscordSocialAction=
 | {action:'state'|'group-create'|'group-accept'|'group-leave'|'group-plan-clear'}
 | {action:'group-plan';plan:DiscordRideProposal}
 | {action:'request'|'accept'|'remove'|'group-invite'|'group-kick';hubId:string};
