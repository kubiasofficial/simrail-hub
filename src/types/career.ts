import type {CareerAchievement} from './careerAchievements';
export type CareerKind='ride'|'duty';
export interface CareerRun {id:string;kind:CareerKind;server:string;target:string;started:number;observedAt:number;ended:number|null;seconds:number;metres:number;xp:number;state:'active'|'ended'|'interrupted';verified:boolean}
export interface CareerTotals {xp:number;rides:number;duties:number;metres:number;dutySeconds:number}
export interface CareerData {linked:boolean;totals:CareerTotals;active:CareerRun|null;history:CareerRun[];award:CareerRun|null;achievements:CareerAchievement[]}
export interface CareerStatus {data:CareerData|null;notice:CareerRun|null;error:string|null}
export function careerLevel(xp:number){const step=500,level=1+Math.floor(Math.max(0,xp)/step);return {level,progress:Math.max(0,xp)%step,next:step,rank:level>=20?'Mistr provozu':level>=10?'Zkušený železničář':level>=5?'Železničář':'Nováček'};}
