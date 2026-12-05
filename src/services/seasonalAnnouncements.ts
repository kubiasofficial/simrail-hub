import type {TimetablePoint} from '../types/trains';
import {isPassengerStop} from './passengerStops';
const pragueDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Prague',month:'2-digit',day:'2-digit'});
export type Holiday = 'christmas' | 'new-year';
export function announcementHoliday(now:number):Holiday|null {
 const parts=pragueDate.formatToParts(new Date(now));
 if(parts.find(p=>p.type==='month')?.value!=='12')return null;
 const day=parts.find(p=>p.type==='day')?.value;
 return day==='24'?'christmas':day==='31'?'new-year':null;
}
export function isChristmasEve(now:number):boolean {return announcementHoliday(now)==='christmas';}
/** Same conservative criterion as recording preparation: PH, real line, non-placeholder point. */
export function playablePassengerStops(points:TimetablePoint[]):TimetablePoint[]{
 return points.filter(p=>isPassengerStop(p)&&Number(p.line)>0&&!!p.pointId&&!p.pointId.startsWith('999'));
}
