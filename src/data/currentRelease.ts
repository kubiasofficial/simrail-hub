export const CURRENT_RELEASE={
 version:'2.0.9',date:'20. 12. 2026',banner:'./assets/releases/2.0.9.png',
 title:'Oprava automatického uvítání',subtitle:'Hub už nezmešká uvítání, když potvrzení odjezdu a hlášení příští zastávky dorazí v různých okamžicích.',
 url:'https://github.com/kubiasofficial/simrail-hub/releases/tag/v2.0.9',
 features:[
  {id:'preview',tag:'OPRAVA',title:'Uvítání po potvrzeném odjezdu',text:'Po první obsloužené zastávce může uvítání zaznít i samostatně, bez opakování názvu příští zastávky.'},
  {id:'overlay',title:'Přednost má příští zastávka',text:'Když je další zastávka příliš blízko, běžné hlášení má přednost.'}
 ],
 soundNote:'Hlasitost upravíš v Nastavení → Hlášení.'
} as const;
