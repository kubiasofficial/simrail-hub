import type {PageId} from '../stores/navigation';

// One card for every existing primary and More destination. Keep the approved order.
export const menuItems = [
  {id:'home',label:'Domů',description:'Úvodní obrazovka, spuštění hry a aktualizace',icon:'House'},
  {id:'servers',label:'Servery',description:'Přehled multiplayerových serverů',icon:'Server'},
  {id:'map',label:'Mapa',description:'Živá poloha vlaků a obsazenost stanic',icon:'Map'},
  {id:'dashboard',label:'Palubní PC',description:'Jízdní řád, rychlost a hlášení',icon:'Monitor'},
  {id:'dispatch',label:'Výpravní pult',description:'Stanice, směna a dopravní tabule',icon:'RadioTower'},
  {id:'history',label:'Historie a oblíbené',description:'Tvoje jízdy a uložené vlaky',icon:'History'},
  {id:'categories',label:'Kategorie vlaků',description:'Přehled typů vlaků a jejich priorit',icon:'TrainFront'},
  {id:'dlc',label:'Dostupná DLC',description:'Rozšíření hry SimRail',icon:'Package'},
  {id:'mods',label:'Rozšíření launcheru',description:'Doplňky pro SimRail Hub',icon:'Blocks'},
] as const satisfies readonly {id:Exclude<PageId,'menu'|'settings'|'career'>;label:string;description:string;icon:string}[];
