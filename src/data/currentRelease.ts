export const CURRENT_RELEASE={
 version:'2.0.8',date:'20. 12. 2026',banner:'./assets/releases/2.0.8.png',
 title:'Uvítání po převzetí vlaku',subtitle:'Převzal jsi vlak během cesty? I tvoji cestující teď uslyší uvítání.',
 url:'https://github.com/kubiasofficial/simrail-hub/releases/tag/v2.0.8',
 features:[
  {id:'preview',tag:'NOVINKA',title:'Po první obsloužené zastávce',text:'Hub počká na potvrzený pobyt a odjezd. V uvítání zazní jen zastávky, které máš ještě před sebou.'},
  {id:'overlay',title:'Přednost má příští zastávka',text:'Když je další zastávka příliš blízko, Hub uvítání přeskočí a ponechá běžné hlášení.'}
 ],
 soundNote:'Hlasitost upravíš v Nastavení → Hlášení.'
} as const;
