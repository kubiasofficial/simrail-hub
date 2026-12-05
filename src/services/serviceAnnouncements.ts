// File identifiers shared by the bundled voice pack and optional local overrides.
export const SERVICE_ANNOUNCEMENTS = {
 welcome: {file:'vitejte.wav',label:'Uvítání'},
 delay: {file:'zpozdeni.wav',label:'Omluva za zpoždění'},
 departure_wait: {file:'cekani_na_odjezd.wav',label:'Čekání na odjezd'},
 track_wait: {file:'pobyt_na_trati.wav',label:'Pobyt na trati'},
 luggage: {file:'zavazadla.wav',label:'Zavazadla'},
 clear_aisles: {file:'volne_ulicky.wav',label:'Volné uličky'},
 exit: {file:'vystupovani.wav',label:'Vystupování / dveře'},
 terminal: {file:'konecna.wav',label:'Konečná stanice'},
 stay_onboard: {file:'nevystupujte.wav',label:'Nevystupujte'},
 consideration: {file:'ohleduplnost.wav',label:'Ohleduplnost'},
 tickets: {file:'kontrola_jizdenek.wav',label:'Kontrola jízdenek'},
 assistance: {file:'hlaseni_zavad.wav',label:'Pomoc a hlášení závad'},
 christmas_welcome: {file:'vanoce_uvitani_kratke.wav',label:'Vánoční uvítání'},
 christmas_farewell: {file:'vanoce_rozlouceni.wav',label:'Vánoční rozloučení'},
 christmas_journey: {file:'vanoce_behem_jizdy.wav',label:'Vánoční přání během jízdy'} ,
 farewell: {file:'rozlouceni.wav',label:'Rozloučení při předání vlaku'},
 moving_again: {file:'pokracujeme_v_jizde.wav',label:'Pokračujeme v jízdě'},
 exit_soon: {file:'pozor_pri_vystupu.wav',label:'Příprava na výstup'},
 new_year_welcome: {file:'silvestr_uvitani_kratke.wav',label:'Silvestrovské uvítání'},
 new_year_farewell: {file:'silvestr_rozlouceni.wav',label:'Silvestrovské rozloučení'},
 new_year_journey: {file:'silvestr_behem_jizdy.wav',label:'Silvestrovské přání během jízdy'}
} as const;
export type ServiceAnnouncementId=keyof typeof SERVICE_ANNOUNCEMENTS;
export function isServiceAnnouncementId(value:unknown):value is ServiceAnnouncementId {
 return typeof value==='string'&&Object.hasOwn(SERVICE_ANNOUNCEMENTS,value);
}
export interface ServiceRecordingStatus {id:ServiceAnnouncementId;label:string;available:boolean}
