import type {StationCoord} from '../types/trains';
// OSM railway=stop platform reference points, checked 2026-11-28.
// Dispatcher API coordinates are retained on the map; these points serve passenger proximity only.
export const PASSENGER_STATION_LOCATIONS=[
 {name:'Sosnowiec Główny',lat:50.2791423,lon:19.1262529,osmNode:12585026591},
 {name:'Sosnowiec Południowy',lat:50.2703012,lon:19.1248035,osmNode:10567112402}
] as const;
const key=(name:string)=>name.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// OSM relation 318953, railway=stop + public_transport=stop_position.
// Keep these independent of dispatcher and map locations.
const line7 = [
 {pointId:'1137',name:'Gołąb',lat:51.5061626,lon:21.9085245,osmNode:9333190602},
 {pointId:'1734',name:'Klementowice',lat:51.3632622,lon:22.1089711,osmNode:9244021932},
 {pointId:'3770',name:'Sadurki',lat:51.2860792,lon:22.2847673,osmNode:9244262889}
];
export function line7Stop(point:{pointId:string|null;name:string;line?:number|null}):StationCoord|null {
 const stop=line7.find(s=>s.pointId===point.pointId&&key(s.name)===key(point.name));
 return stop&&(point.line==null||point.line===7)?{...stop,line:7,prefix:null}:null;
}
export function passengerStationLocation(name:string,station:StationCoord|null):StationCoord|null {
 const platform=PASSENGER_STATION_LOCATIONS.find(s=>key(s.name)===key(name));
 return platform?{...station,name:platform.name,prefix:station?.prefix??null,lat:platform.lat,lon:platform.lon}:station;
}
