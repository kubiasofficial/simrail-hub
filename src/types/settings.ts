import type {TrainFilter} from '../services/trainFilters';
import {DEFAULT_RADIO,type RadioPreferences} from '../services/radioPreferences';
import type {AppLocale} from './locale';
export type AnnouncementLang = 'cs' | 'pl' | 'cs-pl';
export type TtsEngine = 'piper' | 'system';

export interface Settings {
  autoDetectGame: boolean;
  manualGamePath: string | null;
  recordingsPath: string | null;
  /** Spouštění je vždy přes Steam URI (jiná cesta není podporována). */
  launchViaSteam: true;
  appLanguage: AppLocale;
  appCountry:string;
  animations:boolean;
  winter:{enabled:boolean; snow:boolean; trains:boolean};
  sidebarCollapsed:boolean;
  onboardDisplay:'dark'|'light';
  ownedDlc:number[];
  radio:RadioPreferences;
  theme: 'blue' | 'graphite';
  dataRefreshSeconds: number;
  shareLauncherPresence: boolean;
  selectedServer: string | null;
  map: { overviewVersion:1; basemap: 'osm' | 'osm-dark' | 'light'; railwayOverlay: boolean; followSelected: boolean; sneakPeek:boolean; markerSize: 'small'|'medium'|'large'; clustering:boolean; pcOverlapGrouping:boolean; showTrains:boolean; showStations:boolean; filters:TrainFilter };
  announcements: {
    auto: boolean;
    gameOverlay: boolean;
    welcome:boolean; luggage:boolean; waiting:boolean; journeyInfo:boolean; exit:boolean; seasonal:boolean;
    gapSeconds:number;
    gong: boolean;
    gongEnd:boolean;
    gongVolume:number;
    recorded: boolean;
    language: AnnouncementLang;
    engine: TtsEngine;
    voiceId: string;
    volume: number;
    rate: number;
  };
  dispatcher:{enabled:boolean;audio:boolean;rangeKm:number;verbosity:'brief'|'normal'|'detailed';volume:number;radioVolume:number};
  updates: { repo: string | null };
  /** Průvodce prvním spuštěním (nastavení hlášení) byl odložen/dokončen. */
  onboarding: { dismissed: boolean; welcomePending: boolean };
}

export const DEFAULT_SETTINGS: Settings = {
  autoDetectGame: true,
  manualGamePath: null,
  recordingsPath: null,
  launchViaSteam: true,
  appLanguage: 'cs',appCountry:'cz',
  animations:true,
  winter:{enabled:true,snow:true,trains:true},
  sidebarCollapsed:true,
  onboardDisplay:'dark',
  ownedDlc:[],
  radio:structuredClone(DEFAULT_RADIO),
  theme: 'blue',
  dataRefreshSeconds: 30,
  shareLauncherPresence: false,
  selectedServer: null,
  map: { overviewVersion:1,basemap: 'osm-dark', railwayOverlay: true, followSelected: false, sneakPeek:false, markerSize:'medium', clustering:false, pcOverlapGrouping:true, showTrains:true, showStations:true, filters:{category:'all',driver:'all',origin:'',destination:'',favoritesOnly:false} },
  announcements: { auto: true, gameOverlay:false, welcome:true, luggage:true, waiting:true, journeyInfo:true, exit:true, seasonal:true, gapSeconds:30, gong:true, gongEnd:true, gongVolume:0.8, recorded:true, language: 'cs', engine: 'piper', voiceId: 'cs_CZ-jirka-medium', volume: 0.8, rate: 1 },
  dispatcher:{enabled:true,audio:false,rangeKm:5,verbosity:'normal',volume:0.8,radioVolume:0.65},
  updates: { repo: 'kubiasofficial/simrail-hub' },
  onboarding: { dismissed: false, welcomePending: false }
};

export type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends object ? Partial<Settings[K]> : Settings[K] };
