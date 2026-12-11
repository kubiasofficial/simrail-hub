import '../styles/mapDisplay.css';
import '../styles/launcherV2.css';
import '../styles/sharedMapMarkers.css';
import {DetachedRadioPage} from '@/pages/DetachedRadioPage';
import '../styles/instrumentDisplay.css';
import {mountSteamAccount} from '@/stores/steamAccount';
import {SteamWelcome} from '@/components/SteamProfileButton';
import {DrivingHost} from '@/components/DrivingControls';
import {MusicRadioHost} from '@/components/MusicRadio';
import {TrainCategoryGuidePage} from '@/pages/TrainCategoryGuidePage';
import {DlcPage} from '@/pages/DlcPage';
import {ReleaseHighlights} from '@/components/ReleaseHighlights';
import {HistoryPage} from '@/pages/HistoryPage';
import {Localization} from '@/components/Localization';
import { useEffect } from 'react';
import { UpdatePanel } from '@/components/UpdatePanel';
import { useAutomaticUpdates } from '@/stores/automaticUpdates';
import { TitleBar } from '@/components/TitleBar';
import { HomePage } from '@/pages/HomePage';
import { ServersPage } from '@/pages/ServersPage';
import { MapPage } from '@/pages/MapPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ModsPage } from '@/pages/ModsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { useNavigation } from '@/stores/navigation';
import { useSettings } from '@/stores/settings';

const isStandaloneDashboard = () => location.hash.startsWith('#dashboard');

export function App(){
 if(location.hash.startsWith('#radio-panel'))return <DetachedRadioPage/>;
 if(location.hash.startsWith('#map-panel'))return <DetachedMapPage/>;
 return <MainApp/>;
}
function DetachedMapPage(){const load=useSettings(s=>s.load);useEffect(()=>{void load();},[load]);return <div className="detached-map-page"><Localization/><DashboardPage standalone presentation="map"/></div>;}
function MainApp() {
  useEffect(mountSteamAccount,[]);
  const page = useNavigation((s) => s.page);
  const animations = useSettings(s=>s.settings.animations);
  useEffect(()=>{document.documentElement.dataset.animations=animations?'on':'off';},[animations]);
  const load = useSettings((s) => s.load);
  useEffect(() => { void load(); }, [load]);

  useEffect(()=>{if(isStandaloneDashboard())return;void useAutomaticUpdates.getState().refresh();const id=setInterval(()=>void useAutomaticUpdates.getState().refresh(),2000);return()=>clearInterval(id);},[]);

  if (isStandaloneDashboard()) {
    return <div className="railway-standalone h-full overflow-y-auto"><Localization/><SteamWelcome/><DashboardPage standalone /></div>;
  }
  return (
    <div className="railway-shell launcher-v2 flex h-full flex-col">
      <Localization/><TitleBar /><SteamWelcome/><ReleaseHighlights/><MusicRadioHost/>
      <UpdatePanel compact/><DrivingHost/>
      <div className="flex min-h-0 flex-1">
        <main data-page={page} className={`min-w-0 flex-1 ${page === 'map' || page === 'dispatch' ? 'overflow-hidden' : page==='home'||page==='servers' ? 'overflow-y-auto' : 'overflow-y-auto p-8'}`}>
          {page === 'home' && <HomePage />}
          {page === 'servers' && <ServersPage />}
          {page === 'map' && <MapPage key="map" />}
          {page === 'dispatch' && <MapPage key="dispatch" dispatch />}
          <div hidden={page !== 'dashboard'} className={page==='dashboard'?'page-enter':''}><DashboardPage active={page==='dashboard'}/></div>
          {page === 'dlc' && <DlcPage />}
          {page === 'history' && <HistoryPage />}
          {page === 'mods' && <ModsPage />}
          {page === 'categories' && <TrainCategoryGuidePage />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}
