// Czech winter dates use CET. No DST change falls within this season.
const date = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Prague', year:'numeric', month:'numeric', day:'numeric'});
export function winter(now: number) {
  const {year,month,day} = Object.fromEntries(date.formatToParts(now).map(p=>[p.type, Number(p.value)]));
  const targetYear=month===12?year+1:year;
  const celebrate=month===1&&day===1&&now>=Date.UTC(year-1,11,31,23)&&now<Date.UTC(year-1,11,31,23)+12000;
  if(month===1 && day<=2) return {phase:day===1?'newYear':'winter', target:null,targetYear,celebrate} as const;
  if(month!==12) return null;
  if(day<24) return {phase:'advent', target:Date.UTC(year,11,23,23),targetYear,celebrate:false} as const;
  if(day<=26) return {phase:'christmas', target:null,targetYear,celebrate:false} as const;
  return {phase:day===31?'eve':'december', target:Date.UTC(year,11,31,23),targetYear,celebrate:false} as const;
}
export type Winter = NonNullable<ReturnType<typeof winter>>;
export const isChristmasPhase=(season:Winter|null|undefined)=>season?.phase==='advent'||season?.phase==='christmas';
export const isNewYearPhase=(season:Winter|null|undefined)=>!!season&&!isChristmasPhase(season);
export const seasonalIcon=(enabled:boolean,now:number)=>{const season=enabled?winter(now):null;return isChristmasPhase(season)?'icon-christmas.png':isNewYearPhase(season)?'icon-new-year.png':'icon.png';};
