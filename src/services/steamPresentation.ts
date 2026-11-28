import type {SteamAccountStatus} from '../types/steamAccount';
export function recordingPresentation(account:SteamAccountStatus|null,driveId:string|null,live=true,driverId?:string|null){
 if(!account?.connected)return {tone:'neutral',label:'Steam není přihlášený',hint:'Pro ověřené statistiky otevři svůj profil.'};
 if(!driveId)return {tone:'neutral',label:'Pouze sleduješ vlak',hint:'Evidence začne až potvrzením „Převzít vlak“.'};
 const v=account.verification;
 if(live&&driverId&&account.profile?.steamId&&account.profile.steamId!==driverId)return {tone:'warning',label:'Vlak řídí jiný účet',hint:'Tato jízda se nezapočítává do tvých statistik.'};
 if(!live||v?.state==='unavailable')return {tone:'warning',label:'Ověřování pozastaveno',hint:account.error??'Čekám na čerstvá data API. Nepotvrzený čas nepřičítáme.'};
 if(v?.tripId===driveId&&v.state==='other-driver')return {tone:'warning',label:'Řidič nebo spoj se změnil',hint:'Server nepotvrdil pokračování tvého řízení.'};
 if(v?.tripId===driveId&&v.state==='verified'&&v.verifiedAt&&Date.now()-v.verifiedAt<=90000)return {tone:'verified',label:'Řízení ověřeno',hint:'Server potvrzuje tvůj Steam účet jako strojvedoucího.'};
 return {tone:'waiting',label:'Čekám na potvrzení API',hint:'Započítáváme pouze serverem potvrzené intervaly.'};
}
