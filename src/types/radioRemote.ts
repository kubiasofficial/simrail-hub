import type {RadioNowPlaying} from '../services/RadioMetadataService';
export type RadioCommand={kind:'toggle'|'stop'}|{kind:'volume';value:number}|{kind:'muted';value:boolean}|{kind:'station';value:string}|{kind:'step';value:-1|1}|{kind:'duck';value:'lower'|'mute'|'off'};
export interface RadioRemoteState {wanted:boolean;status:'off'|'loading'|'playing'|'buffering'|'error';error:string;track:RadioNowPlaying|null}
export const EMPTY_RADIO_STATE:RadioRemoteState={wanted:false,status:'off',error:'',track:null};
export function validRadioCommand(raw:unknown):raw is RadioCommand {
 if(!raw||typeof raw!=='object')return false;const q=raw as Record<string,unknown>;
 return q.kind==='toggle'||q.kind==='stop'||q.kind==='volume'&&typeof q.value==='number'&&Number.isFinite(q.value)&&q.value>=0&&q.value<=1||q.kind==='muted'&&typeof q.value==='boolean'||q.kind==='station'&&typeof q.value==='string'&&q.value.length>0&&q.value.length<=80||q.kind==='step'&&(q.value===-1||q.value===1)||q.kind==='duck'&&['lower','mute','off'].includes(String(q.value));
}
export function radioSnapshot(raw:unknown):RadioRemoteState|null {
 if(!raw||typeof raw!=='object')return null;const q=raw as Record<string,unknown>;
 if(typeof q.wanted!=='boolean'||!['off','loading','playing','buffering','error'].includes(String(q.status))||typeof q.error!=='string'||q.error.length>1000)return null;
 let track:RadioNowPlaying|null=null;if(q.track&&typeof q.track==='object'){const t=q.track as Record<string,unknown>;if(typeof t.artist==='string'&&t.artist.length<=240&&typeof t.title==='string'&&t.title.length<=240&&typeof t.fetchedAt==='number'&&Number.isFinite(t.fetchedAt)&&typeof t.validUntil==='number'&&Number.isFinite(t.validUntil))track={artist:t.artist,title:t.title,fetchedAt:t.fetchedAt,validUntil:t.validUntil};}
 return {wanted:q.wanted,status:q.status as RadioRemoteState['status'],error:q.error,track};
}
