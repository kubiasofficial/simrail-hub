import type {PageId} from '@/stores/navigation';
export const tutorialSections = [
  {
    "id": "home",
    "label": "Domů",
    "description": "Spusť hru, zkontroluj aktualizace nebo otevři svůj profil."
  },
  {
    "id": "menu",
    "label": "Menu",
    "description": "Vyber kartu a přejdi přímo do požadované sekce."
  },
  {
    "id": "servers",
    "label": "Servery",
    "description": "Vyber server a otevři jeho živou mapu."
  },
  {
    "id": "map",
    "label": "Mapa",
    "description": "Klikni na vlak nebo stanici pro podrobnosti. Mapa nezmění aktivní jízdu."
  },
  {
    "id": "dashboard",
    "label": "Palubní PC",
    "description": "Vyber svůj vlak, sleduj jízdní řád a zapni hlášení."
  },
  {
    "id": "dispatch",
    "label": "Výpravní pult",
    "description": "Vyber stanici, zobraz tabuli a zahaj nebo ukonči směnu."
  },
  {
    "id": "history",
    "label": "Historie a oblíbené",
    "description": "Najdi předchozí jízdy a uložené vlaky."
  },
  {
    "id": "categories",
    "label": "Kategorie vlaků",
    "description": "Zjisti význam zkratek a orientační priority vlaků."
  },
  {
    "id": "dlc",
    "label": "Dostupná DLC",
    "description": "Prohlédni si rozšíření hry."
  },
  {
    "id": "mods",
    "label": "Rozšíření launcheru",
    "description": "Spravuj doplňky launcheru."
  },
  {
    "id": "settings",
    "label": "Nastavení",
    "description": "Uprav jazyk, mapu, zvuk a automatická hlášení."
  },
  {
    "id": "career",
    "label": "Moje kariéra v SimRailu",
    "description": "Přihlas se přes Steam a sleduj vlastní herní statistiky."
  }
,
  {id:"admin",label:"Správce",description:"Prohlédni si skutečné počty stažení souborů z GitHubu, nikoli počty unikátních hráčů."}
] as const satisfies readonly {id:PageId;label:string;description:string}[];
export function tutorialSection(page:PageId){return tutorialSections.find(item=>item.id===page)??tutorialSections[0];}
