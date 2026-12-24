import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Globe2,Map,TrainFront,Volume2} from 'lucide-react';
import {AppDialog} from './AppDialog';
import {useSettings} from '@/stores/settings';
import {useServers} from '@/stores/servers';
import {APP_LOCALES,LANGUAGE_NAMES,type AppLocale} from '@/types/locale';
import {releaseSeenKey} from '@/services/releaseHighlights';

const copy={
 cs:{title:'Vítej v SimRail Hubu!',kicker:'PRVNÍ SPUŠTĚNÍ',intro:'Připrav si Hub na svou první jízdu.',language:'Jazyk aplikace',server:'Výchozí server',auto:'Automatický výběr',help:'Nastavení můžeš kdykoliv změnit. Účet není pro základní funkce potřeba.',start:'Vstoupit do Hubu',skip:'Přeskočit',map:'Živá mapa',cab:'Palubní PC',voice:'Hlasová hlášení',error:'Nastavení se nepodařilo uložit. Zkus to znovu.'},
 en:{title:'Welcome to SimRail Hub!',kicker:'FIRST LAUNCH',intro:'Get Hub ready for your first journey.',language:'App language',server:'Default server',auto:'Automatic selection',help:'You can change these settings anytime. Basic features do not require an account.',start:'Enter Hub',skip:'Skip',map:'Live map',cab:'Onboard computer',voice:'Voice announcements',error:'Settings could not be saved. Please try again.'},
 de:{title:'Willkommen im SimRail Hub!',kicker:'ERSTER START',intro:'Bereite Hub für deine erste Fahrt vor.',language:'App-Sprache',server:'Standardserver',auto:'Automatische Auswahl',help:'Du kannst diese Einstellungen jederzeit ändern. Grundfunktionen benötigen kein Konto.',start:'Hub öffnen',skip:'Überspringen',map:'Live-Karte',cab:'Bordcomputer',voice:'Durchsagen',error:'Einstellungen konnten nicht gespeichert werden. Bitte erneut versuchen.'},
 pl:{title:'Witaj w SimRail Hub!',kicker:'PIERWSZE URUCHOMIENIE',intro:'Przygotuj Hub do swojej pierwszej jazdy.',language:'Język aplikacji',server:'Domyślny serwer',auto:'Wybór automatyczny',help:'Ustawienia możesz zmienić w dowolnym momencie. Podstawowe funkcje nie wymagają konta.',start:'Otwórz Hub',skip:'Pomiń',map:'Mapa na żywo',cab:'Komputer pokładowy',voice:'Zapowiedzi głosowe',error:'Nie udało się zapisać ustawień. Spróbuj ponownie.'},
 sk:{title:'Vitaj v SimRail Hube!',kicker:'PRVÉ SPUSTENIE',intro:'Priprav si Hub na svoju prvú jazdu.',language:'Jazyk aplikácie',server:'Predvolený server',auto:'Automatický výber',help:'Nastavenia môžeš kedykoľvek zmeniť. Základné funkcie nevyžadujú účet.',start:'Otvoriť Hub',skip:'Preskočiť',map:'Živá mapa',cab:'Palubný počítač',voice:'Hlasové hlásenia',error:'Nastavenia sa nepodarilo uložiť. Skús to znova.'},
 fr:{title:'Bienvenue dans SimRail Hub !',kicker:'PREMIER DÉMARRAGE',intro:'Prépare Hub pour ton premier trajet.',language:'Langue de l’application',server:'Serveur par défaut',auto:'Sélection automatique',help:'Ces réglages peuvent être modifiés à tout moment. Les fonctions de base ne nécessitent pas de compte.',start:'Ouvrir Hub',skip:'Passer',map:'Carte en direct',cab:'Ordinateur de bord',voice:'Annonces vocales',error:'Impossible d’enregistrer les réglages. Réessaie.'}
} as const;
const localized=(locale:AppLocale)=>copy[locale as keyof typeof copy]??copy.en;

export function FirstLaunchGuide(){
 const pending=useSettings(s=>s.loaded&&s.settings.onboarding.welcomePending);
 return pending?<Guide/>:null;
}
function Guide(){
 const initial=useSettings(s=>s.settings);
 const update=useSettings(s=>s.update);
 const snapshot=useServers(s=>s.snapshot);
 const refresh=useServers(s=>s.refresh);
 const [locale,setLocale]=useState(initial.appLanguage);
 const [server,setServer]=useState(initial.selectedServer??'');
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const locked=useRef(false);
 const t=localized(locale);
 useEffect(()=>{void refresh();},[refresh]);
 const finish=async(save:boolean)=>{
  if(locked.current)return;locked.current=true;setBusy(true);setError(false);
  try{
   const info=await window.simrailHub!.getAppInfo().catch(()=>null);
   if(info?.channel==='stable'){try{localStorage.setItem(releaseSeenKey(info.version),'1');}catch{}}
   await update(save?{appLanguage:locale,selectedServer:server||null,onboarding:{welcomePending:false}}:{onboarding:{welcomePending:false}});
   if(useSettings.getState().settings.onboarding.welcomePending)setError(true);
  }finally{locked.current=false;setBusy(false);}
 };
 return <AppDialog title={t.title} close={()=>void finish(false)} className="first-launch-dialog">
  <div className="first-launch-content" data-no-translate>
   <div className="first-launch-hero"><svg viewBox="0 0 270 57" fill="none" aria-hidden="true"><path d="M4 28h152c29 0 47-23 74-23h36M4 40h152m0-12c29 0 47 23 74 23h36" stroke="currentColor" strokeWidth="5"/><circle cx="156" cy="28" r="7" fill="currentColor" stroke="#14241e" strokeWidth="2"/></svg><span>{t.kicker}</span><p>{t.intro}</p></div>
   <div className="first-launch-features"><span><Map size={19}/>{t.map}</span><span><TrainFront size={19}/>{t.cab}</span><span><Volume2 size={19}/>{t.voice}</span></div>
   <div className="first-launch-fields">
    <label><span><Globe2 size={16}/>{t.language}</span><select data-testid="first-language" value={locale} onChange={e=>setLocale(e.target.value as AppLocale)} disabled={busy}>{APP_LOCALES.map(l=><option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}</select></label>
    <label><span><TrainFront size={16}/>{t.server}</span><select data-testid="first-server" value={server} onChange={e=>setServer(e.target.value)} disabled={busy}><option value="">{t.auto}</option>{(snapshot?.servers??[]).filter(s=>s.active).map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
   </div>
   <p className="first-launch-help">{t.help}</p>
   {error&&<p role="alert" className="first-launch-error">{t.error}</p>}
   <footer><button disabled={busy} onClick={()=>void finish(false)}>{t.skip}</button><button className="first-launch-primary" disabled={busy} onClick={()=>void finish(true)}>{t.start}<ArrowRight size={17}/></button></footer>
  </div>
 </AppDialog>;
}

