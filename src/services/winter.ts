// Czech winter dates use CET. No DST change falls within this season.
const date = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Prague', year:'numeric', month:'numeric', day:'numeric'});
export function winter(now: number) {
  const {year,month,day} = Object.fromEntries(date.formatToParts(now).map(p=>[p.type, Number(p.value)]));
  if(month===1 && day<=6) return {phase:day===1?'newYear':'winter', target:null} as const;
  if(month!==12) return null;
  if(day<24) return {phase:'advent', target:Date.UTC(year,11,23,23)} as const;
  if(day<=26) return {phase:'christmas', target:null} as const;
  return {phase:day===31?'eve':'december', target:Date.UTC(year,11,31,23)} as const;
}
export type Winter = NonNullable<ReturnType<typeof winter>>;
