
import {normName} from './onboard';

export const PC_REGIONAL_ZOOM=9;

const stationTiers=[
 ['Warszawa Centralna','Kraków Główny','Łódź Fabryczna','Katowice','Poznań Główny','Wrocław Główny','Lublin Główny','Kielce Główne'],
 ['Skierniewice','Żyrardów','Grodzisk Mazowiecki','Pruszków','Łowicz Główny','Koluszki','Częstochowa','Zawiercie','Kraków Płaszów','Sosnowiec Główny','Opoczno Południe','Włoszczowa Północ','Piotrków Trybunalski','Kutno','Sieradz'],
 ['Warszawa Wschodnia','Warszawa Zachodnia','Łódź Widzew','Łódź Kaliska']
].map(names=>new Set(names.map(normName)));

export function pcStationRank(name:string):number {
 const tier=stationTiers.findIndex(names=>names.has(normName(name)));
 return tier===-1?0:stationTiers.length-tier;
}

export interface MapLabelRect {x:number;y:number;w:number;h:number}
export function mapLabelOverlaps(a:MapLabelRect,b:MapLabelRect):boolean {
 return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
}
