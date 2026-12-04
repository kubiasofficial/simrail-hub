export const CURRENT_RELEASE={
 version:'0.8.9',date:'4. 12. 2026',banner:'./assets/releases/0.8.9.png',
 title:'Přehlednější živá mapa',subtitle:'Vlaky a hlavní stanice čitelné už v regionálním pohledu.',
 url:'https://github.com/kubiasofficial/simrail-hub/releases/tag/v0.8.9',
 features:[
  {id:'preview',tag:'NOVÉ',title:'Regionální přehled',text:'Hlavní stanice mají přednost mezi popisky. Když se značky nevejdou, kliknutím na číslo skupiny otevřeš seznam vlaků bez změny přiblížení.'},
  {id:'display',title:'Směr jízdy na značce',text:'Šipku ukazujeme u jedoucího vlaku, jehož směr potvrzují údaje o poloze.'},
  {id:'dispatcher',title:'Projetý a zbývající úsek',text:'Šedá vyznačuje projetou část, tyrkysová zbývající. Při nejisté poloze se dostupná trasa zobrazí vcelku.'}
 ],
 soundNote:'Mapa zobrazuje stav podle dostupných dat SimRailu a podkladu OpenStreetMap.'
} as const;
