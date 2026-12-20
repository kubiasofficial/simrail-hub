import type {TimetablePoint,Train} from '../types/trains';
import type {DriveSession} from '../types/driving';
import type {OnboardModel} from './onboard';
import type {AnnouncementEvent} from './announcements';
import {parseSod} from '../adapters/trainsApi';
import {isPassengerStop} from './passengerStops';
import {welcomeHospitality} from './automaticServices';
import {STATION_RECORDINGS} from './stationRecordings';

const numberClip=(n:number)=>'os_cislo_'+String(n).padStart(2,'0');
function pair(n:number):string[]{
 if(n<20||n%10===0)return [numberClip(n)];
 return [numberClip(n-n%10),numberClip(n%10)];
}
export function spokenNumber(number:string){
 if(!/^[1-9]\d{3,4}$/.test(number))return [];
 const rest=number.slice(2),hundred=rest.length===3&&rest[0]!=='0';
 const parts=pair(+number.slice(0,2));
 if(hundred)parts.push(numberClip(+rest[0]*100));
 else if(rest.length===3)parts.push(numberClip(0));
 const tail=+rest.slice(-2);
 if(!hundred&&tail<10)parts.push(numberClip(0));
 if(tail||!hundred)parts.push(...pair(tail));
 return parts;
}
const normalize=(s:string)=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const stationNames=new Map(Object.entries(STATION_RECORDINGS).map(([name,file])=>[normalize(name),file]));
function clip(p:TimetablePoint){
 const name=normalize(p.name);
 if(name==='grudze'&&p.pointId==='1263')return 'stare_grudze';
 if(name==='lublin'&&p.pointId==='2310')return 'lublin_glowny';
 return stationNames.get(name);
}
export function welcome(train:Train,origin:TimetablePoint,remaining:TimetablePoint[]){
 const brand=train.name?.split(/[„"“]/)[0].trim().toUpperCase().match(/(?:^|\s|-)(EIP|EIC|EC|IC|TLK|R|REGIO|REG)$/)?.[1];
 const number=spokenNumber(origin.displayedNumber??train.number);
 const parts=brand&&number.length?['os_uvitani_zacatek','os_kat_'+(brand.startsWith('R')?'r':brand.toLowerCase()),...number]:['os_uvitani_obecne'];
 const via=remaining.filter(isPassengerStop).map(clip);
 if(via.length>1&&via.length<=7&&via.every((v):v is string=>!!v))parts.push('os_uvitani_trasa',...via);
 return [...parts,'os_uvitani_zaver'];
}

type Sample={drive?:DriveSession|null;steamId?:string|null;train:Train;model:OnboardModel;points:TimetablePoint[];at:number;freight:boolean;events:AnnouncementEvent[]};
export type Personal={clips:string[];key:string;valid:()=>boolean;stationEvent?:AnnouncementEvent;standaloneWelcome?:boolean};
const elapsed=(from:string|null,to:string|null)=>{
 const a=parseSod(from),b=parseSod(to);
 return a==null||b==null?0:(b-a+86400)%86400;
};
const roomToSpeak=(m:OnboardModel,t:Train)=>(m.distanceToNextStopM??0)>Math.max(2500,(t.speedKmh??0)*90/3.6+2000);
export class PassengerVoice {
 private run='';
 private last=0;
 private latest:Sample|null=null;
 private standing:number|null=null;
 private welcomeAttempted=false;
 private pendingWelcome:{departure:TimetablePoint;next:TimetablePoint;at:number}|null=null;
 private nextSeen=new Set<string>();
 private since:number|null=null;
 private observation:number|null=null;
 private played=new Set<string>();
 private quietUntil=0;
 private stationUntil=0;
 constructor(private now=Date.now){}
 resetObservation(){
  this.latest=null;this.last=0;this.standing=null;this.pendingWelcome=null;this.nextSeen.clear();this.since=null;this.observation=null;
 }
 update(s:Sample):Personal|null{
  const {train:t,model:m,drive:d,at,events}=s;
  const ph=s.points.filter(isPassengerStop),first=ph[0],last=ph.at(-1);
  if(!d||(!s.steamId&&!d.driverSteamId)||s.freight||t.type!=='user'||d.number!==t.number||d.server!==t.serverCode||
     (d.runId&&d.runId!==t.runId)||[s.steamId,d.driverSteamId].some(id=>id&&id!==t.steamId)||
     m.connection!=='live'||at<d.startedAt||this.now()-at>15000||at>this.now()||
     !m.hasTimetable||!last||!Number.isFinite(t.lat)||!Number.isFinite(t.lon)||(!t.lat&&!t.lon)){
   this.resetObservation();return null;
  }
  if(d.id!==this.run){
   this.resetObservation();this.run=d.id;this.welcomeAttempted=false;this.quietUntil=0;this.stationUntil=0;
  }
  if(this.last&&at<=this.last)return null;
  if(at-this.last>15000)this.resetObservation();
  this.latest=s;this.last=at;
  const duration=elapsed(first.departure,last.arrival);
  const event=events.find(e=>e.kind!=='delay');
  for(const e of events)if(e.kind==='next-station')this.nextSeen.add(e.key);
  if(event)this.stationUntil=at+90000;
  const keyFor=(kind:string)=>d.id+':personal:'+kind;
  const offer=(kind:string,clips:string[],stationEvent?:AnnouncementEvent,standalone?:{departure:TimetablePoint;next:TimetablePoint;at:number}):Personal|null=>{
   const key=keyFor(kind);
   if(this.played.has(key))return null;
   this.played.add(key);
   if(kind!=='terminal'&&at<this.quietUntil)return null;
   this.quietUntil=at+900000;
   return {key,clips,stationEvent,...(standalone?{standaloneWelcome:true}:{}),valid:()=>{
    const live=this.latest,now=this.now();
    if(!live||this.run!==d.id||now-at>= (standalone?80000:30000)||now-this.last>15000)return false;
    if(!standalone)return true;
    return now-standalone.at<80000&&!live.model.current&&(live.train.speedKmh??0)>=5&&
     (live.train.timetableIndex??-1)<=standalone.next.index&&
     (!live.model.next||normalize(live.model.next)===normalize(standalone.next.name))&&
     roomToSpeak(live.model,live.train);
   }};
  };
  if(event?.kind==='terminal'&&event.key==='terminal:'+last.index&&m.end&&normalize(m.end)===normalize(last.name)){
   const station=clip(last);
   if(station)return offer('terminal',['os_konecna_prijezd',station,'os_konecna_podekovani'],event);
  }
  const idx=m.rows.find(r=>r.standing)?.index;
  const current=ph.find(p=>p.index===idx);
  if(current&&m.current===current.name&&(m.distanceToCurrentStopM??Infinity)<=60&&(t.speedKmh??Infinity)<=1)this.standing=current.index;
  const departure=ph.find(p=>p.index===this.standing);
  const moving=(t.speedKmh??0)>=5&&!m.current;
  const open=moving&&roomToSpeak(m,t);
  const observed=m.observedIndex;
  if(m.delayKind!=='observed'||(m.delaySec??0)<=300||observed==null){this.since=null;this.observation=null;}
  const measured=observed!=null&&observed!==this.observation&&m.delayKind==='observed'&&(m.delaySec??0)>300;
  if(measured){this.since??=at;this.observation=observed;}
  if(departure&&moving&&(t.timetableIndex??-1)>departure.index){
   this.standing=null;
   const remaining=ph.filter(p=>p.index>departure.index);
   const next=remaining[0],name=next&&clip(next);
   // Track the first confirmed passenger departure independently of the ordinary announcement.
   const firstDeparture=!this.welcomeAttempted;
   this.welcomeAttempted=true;
   if(firstDeparture&&duration>=1800&&next&&name&&(m.distanceToNextStopM===null||open))
    this.pendingWelcome={departure,next,at};
   if(!this.pendingWelcome&&open&&name&&event?.key==='next:'+next.index){
    const middle=elapsed(first.departure,departure.departure)/duration;
    if(duration>=3600&&middle>=.4&&middle<=.65&&elapsed(departure.arrival,departure.departure)>=120)
     return offer('middle',['os_uvitani_nove_nastoupeni','os_pristi_zastavka',name],event);
   }
  }
  const pending=this.pendingWelcome;
  if(pending){
   const k='next:'+pending.next.index;
   const approaching=events.some(e=>e.key==='approach:'+pending.next.index||e.key==='terminal:'+pending.next.index);
   if(at-pending.at>25000||m.current||(t.timetableIndex??-1)>pending.next.index||approaching||
      (m.next&&normalize(m.next)!==normalize(pending.next.name))||
      (moving&&m.distanceToNextStopM!==null&&!open))this.pendingWelcome=null;
   else if(open){
    const remaining=ph.filter(p=>p.index>pending.departure.index);
    const parts=welcome(t,pending.departure,remaining);
    if(event?.key===k){
     const name=clip(pending.next);
     this.pendingWelcome=null;
     if(name)return offer('welcome',[...parts,'os_pristi_zastavka',name],event);
    }else if(this.nextSeen.has(k)||at-pending.at>=8000){
     // A regular next-stop message was already sent, or can still occur later.
     // Do not synthesize a second next stop or hold up its normal delivery.
     this.pendingWelcome=null;
     return offer('welcome',parts,undefined,pending);
    }
   }
  }
  if(!open||at<this.stationUntil||at<this.quietUntil)return null;
  if(measured&&this.since!==null&&at-this.since>=120000&&!this.played.has(d.id+':personal:delay'))
   return offer('delay',['os_omluva_zpozdeni']);
  if(duration>=3600&&at-d.startedAt>=1200000&&welcomeHospitality(t.vehicles??[])==='restaurant')
   return offer('restaurant',['os_jidelni_vuz']);
  return null;
 }
}
export const passengerVoice=new PassengerVoice();
