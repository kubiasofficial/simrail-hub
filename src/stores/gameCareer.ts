import {create} from 'zustand';
import type {GameCareerStatus} from '@/types/gameStats';
import {useSteamAccount} from '@/stores/steamAccount';
type State={data:GameCareerStatus|null;identity:string|null};
export const useGameCareer=create<State>(()=>({data:null,identity:null}));
export function useDailyChallengeData(){
 const identity=useSteamAccount(s=>s.data?.connected?s.data.profile?.steamId??null:null);
 const daily=useGameCareer(s=>identity&&s.identity===identity?s.data?.daily??null:null);
 return {daily,connected:!!identity};
}
