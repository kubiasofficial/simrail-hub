import {create} from 'zustand';
import type {CareerStatus} from '@/types/career';
import {useDiscordIdentity} from './discordIdentity';
interface State {data:CareerStatus|null;busy:boolean;error:string;refresh:()=>Promise<void>;accept:(data:CareerStatus)=>void;reset:()=>void;}
let flight:Promise<void>|null=null,revision=0;
export const useCareer=create<State>((set,get)=>({data:null,busy:false,error:'',accept:data=>{revision++;set({data,error:''});},reset:()=>{revision++;set({data:null,busy:false,error:''});},
 refresh:async()=>{if(flight)return flight;const id=useDiscordIdentity.getState().data?.profile?.hubId;if(!id)return;const at=revision;
  flight=(async()=>{try{const r=await window.simrailHub!.call('career:status');if(at!==revision||id!==useDiscordIdentity.getState().data?.profile?.hubId)return;if(r.ok)get().accept(r.data);else set({error:r.error});}catch{} })().finally(()=>{flight=null;});return flight;
 }
}));
