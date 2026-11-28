import {useState} from 'react';
import {AppDialog} from './AppDialog';
import {SteamAccountPanel} from './SteamAccountPanel';
import {useNavigation} from '@/stores/navigation';
import {useSteamAccount} from '@/stores/steamAccount';
import {recordingPresentation} from '@/services/steamPresentation';
import {ShieldCheck,Clock3,WifiOff} from 'lucide-react';
export function SteamDrivingNotice({driveId,live=true,driverId,compact=false,standalone=false}:{driveId?:string;live?:boolean;driverId?:string|null;compact?:boolean;standalone?:boolean}){
 const [profileOpen,setProfileOpen]=useState(false);const {available,data}=useSteamAccount(),navigate=useNavigation(s=>s.setPage);if(!available||!data?.enabled)return null;
 const state=recordingPresentation(data,driveId??null,live,driverId),Icon=state.tone==='verified'?ShieldCheck:state.tone==='warning'?WifiOff:Clock3;
 return <><div className={'steam-recording-status '+state.tone+(compact?' compact':'')} role="status"><Icon size={18}/><div><strong>{state.label}</strong><span>{state.hint}</span></div><button type="button" onClick={()=>standalone?setProfileOpen(true):navigate('history')}>Steam profil</button></div>{profileOpen&&<AppDialog title="Profil strojvedoucího" close={()=>setProfileOpen(false)} className="steam-profile-full"><SteamAccountPanel/></AppDialog>}</>;
}
