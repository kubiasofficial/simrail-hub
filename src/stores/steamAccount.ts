import {create} from 'zustand';
import type {SteamAccountStatus} from '@/types/steamAccount';
interface State {test:boolean;available:boolean;data:SteamAccountStatus|null;error:string;welcome:string|null;accept:(d:SteamAccountStatus)=>void;refresh:(force?:boolean)=>Promise<void>;dismiss:()=>void}
let flight:Promise<void>|null=null,revision=0;
export const useSteamAccount=create<State>((set,get)=>({test:false,available:false,data:null,error:'',welcome:null,
 accept:data=>{revision++;const previous=get().data;set({data,error:'',...(previous?.pending&&data.connected&&data.profile?{welcome:data.profile.name}:{})});},
 refresh:async(force=false)=>{if(flight)return flight;const ticket=revision;flight=(async()=>{try{const r=force?await window.simrailHub!.call('account:refresh'):await window.simrailHub!.call('account:status');if(ticket!==revision)return;if(r.ok)get().accept(r.data);else set({error:r.error});}catch(e){set({error:(e as Error).message});}})().finally(()=>{flight=null;});return flight;},dismiss:()=>set({welcome:null})
}));
let users=0,timer:ReturnType<typeof setInterval>|null=null,generation=0;
export function mountSteamAccount(){users++;if(users===1){const current=++generation;void window.simrailHub!.getAppInfo().then(info=>{if(current!==generation||!users)return;useSteamAccount.setState({test:info.channel==='test',available:true});void useSteamAccount.getState().refresh();timer=setInterval(()=>void useSteamAccount.getState().refresh(),5000);}).catch(()=>undefined);}return()=>{users--;if(!users){generation++;if(timer)clearInterval(timer);timer=null;}};}
