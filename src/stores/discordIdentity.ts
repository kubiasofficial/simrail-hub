import {create} from 'zustand';
import type {DiscordAccountStatus} from '@/types/discordAccount';
interface State {data:DiscordAccountStatus|null; revision:number; accept:(data:DiscordAccountStatus)=>void}
export const useDiscordIdentity=create<State>(set=>({data:null,revision:0,accept:data=>set(s=>({data,revision:s.revision+1}))}));
