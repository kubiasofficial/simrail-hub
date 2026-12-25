import {create} from 'zustand';
import type {DiscordAccountStatus} from '@/types/discordAccount';
export type DiscordSocialTab='members'|'friends'|'group'|'rides';
interface State {data:DiscordAccountStatus|null; revision:number; socialRequest:{tab:DiscordSocialTab;revision:number}|null;openSocial:(tab:DiscordSocialTab)=>void; accept:(data:DiscordAccountStatus)=>void}
export const useDiscordIdentity=create<State>(set=>({data:null,revision:0,socialRequest:null,openSocial:tab=>set(s=>({socialRequest:{tab,revision:(s.socialRequest?.revision??0)+1}})),accept:data=>set(s=>({data,revision:s.revision+1}))}));
