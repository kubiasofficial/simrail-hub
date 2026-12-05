import {announcementHoliday,playablePassengerStops,type Holiday} from './seasonalAnnouncements';
import type {WelcomeRoute} from './localAudio';
import type {AnnKind} from './announcements';
import {normName} from './onboard';
import type {Train,TimetablePoint} from '../types/trains';
import type {OnboardModel} from './onboard';
import {diffSod} from './onboard';
import {parseSod} from '../adapters/trainsApi';
import {isPassengerStop} from './passengerStops';
import type {ServiceAnnouncementId} from './serviceAnnouncements';
export interface ServiceOptions {welcome:boolean;luggage:boolean;waiting:boolean;journeyInfo?:boolean;exit?:boolean;seasonal?:boolean}
export interface ServiceEvent {key:string;ids:ServiceAnnouncementId[];valid:()=>boolean;complete:()=>void;welcome?:WelcomeRoute;holiday?:Holiday|null;priority?:AnnKind}
export interface ServiceInput {run:string;train:Train;points:TimetablePoint[];model:OnboardModel;serverSod:number|null;fetchedAt:number;enabled:boolean;freight:boolean;options:ServiceOptions;availableServices?:ServiceAnnouncementId[];driver?:boolean;destination?:string|null;announcementEnd?:string}
/** Train branding alone does not establish onboard service. */
export function welcomeHospitality(vehicles:string[]):WelcomeRoute['hospitality'] {
 if(vehicles.some(name=>/(?:^|[^a-z])(?:wrmnouz|restauracyjny|restaurant)(?:$|[^a-z])/i.test(name)))return 'restaurant';
 if(vehicles.some(name=>/(?:^|[^a-z])minibar(?:$|[^a-z])/i.test(name)))return 'minibar';
 return null;
}
/** Only observed departure from the initial monitored PH can welcome; no catch-up on joining mid-run. */
export class AutomaticServices {
 private run='';private fired=new Set<string>();private originStanding=false;private initialized=false;private originIndex:number|null=null;private welcomeAt:number|null=null;
 private infoAt:number|null=null;private startedAt:number|null=null;private infoSequence=0;private pendingInfo:{key:string;until:number;valid:()=>boolean}|null=null;
 private departureAt:number|null=null;private waitingPlayed=false;
 private waitingAt:number|null=null;private lastSample:number|null=null;private lastTime=0;private episode=0;private waitingFired=false;private latest:ServiceInput|null=null;
 constructor(private now:()=>number=Date.now){}
 reset(){this.run='';this.fired.clear();this.originStanding=false;this.initialized=false;this.originIndex=null;this.welcomeAt=null;this.infoAt=null;this.startedAt=null;this.pendingInfo=null;this.infoSequence=0;this.departureAt=null;this.waitingPlayed=false;this.waitingAt=null;this.lastSample=null;this.waitingFired=false;this.latest=null;this.lastTime=0;this.episode++;}
 private usable(i:ServiceInput){return i.enabled&&!i.freight&&(i.model.connection==='live'||i.model.connection==='demo')&&this.now()-i.fetchedAt>=0&&this.now()-i.fetchedAt<=15000;}
 private redWait(i:ServiceInput){
  if(!this.usable(i)||i.train.speedKmh===null||i.train.speedKmh>1||i.train.signalSpeedKmh!==0||i.train.distanceToSignalM===null||i.train.distanceToSignalM<0||i.train.distanceToSignalM>250)return false;
  // Never call planned commercial/technical dwell a red-signal delay.
  const p=i.model.current?i.points.find(p=>p.name===i.model.current&&isPassengerStop(p)):i.points[i.train.timetableIndex??-1],departure=p?parseSod(p.departure):null;
  if(p?.isStop&&(i.model.current===p.name||!isPassengerStop(p))&&departure!==null&&(i.serverSod===null||diffSod(i.serverSod,departure)<=0))return false;
  return true;
 }
 update(i:ServiceInput):ServiceEvent[]{
  if(i.run!==this.run){this.reset();this.run=i.run;}
  this.latest=i;const now=this.now(),events:ServiceEvent[]=[];
  if(!this.usable(i)){this.pendingInfo=null;this.departureAt=null;this.waitingPlayed=false;this.waitingAt=null;this.waitingFired=false;this.lastSample=null;this.originStanding=false;this.episode++;return events;}
  this.startedAt??=now;
  if(this.pendingInfo&&(now>this.pendingInfo.until||!this.pendingInfo.valid()))this.pendingInfo=null;
  if(this.lastSample===i.fetchedAt)return events;
  const gap=this.lastTime>0&&now-this.lastTime>20000;this.lastTime=now;this.lastSample=i.fetchedAt;
  if(gap){this.departureAt=null;this.waitingPlayed=false;this.waitingAt=null;this.originStanding=false;this.waitingFired=false;this.episode++;}
  const capturedRun=this.run;
  const valid=()=>this.latest!==null&&this.run===capturedRun&&this.usable(this.latest);
  const idx=i.train.timetableIndex;
  const playable=playablePassengerStops(i.points),first=playable[0],last=i.announcementEnd?playable.find(p=>p.name===i.announcementEnd):playable.at(-1);
  const holiday=()=>this.latest?.options.seasonal?announcementHoliday(this.now()):null;
  const available=(id:ServiceAnnouncementId)=>this.latest?.availableServices?.includes(id)??false;
  if(!this.initialized||this.originIndex===null&&i.driver===true){
   this.initialized=true;
   const origin=i.points.find(p=>p.name===i.model.current&&isPassengerStop(p));
   if(origin&&i.train.speedKmh!==null&&i.train.speedKmh<=1){this.originStanding=true;this.originIndex=origin.index;}
  }
  const moving=i.train.speedKmh!==null&&i.train.speedKmh>=5;
  if(this.originIndex!==null&&this.originStanding&&moving&&idx!==null&&idx>=this.originIndex){
   this.originStanding=false;
   this.departureAt=now;
  }
  if(this.departureAt!==null&&i.driver===true&&(i.model.current&&idx!==this.originIndex||now-this.departureAt>120000)){this.departureAt=null;this.fired.add('welcome');}
  if(this.departureAt!==null&&moving&&now-this.departureAt>=(i.driver===true?20000:0)&&!this.fired.has('welcome')){
   this.departureAt=null;this.fired.add('welcome');
   const season=holiday();
   const seasonalWelcome=season==='christmas'?'christmas_welcome':season==='new-year'?'new_year_welcome':null;
   const id=seasonalWelcome&&(i.driver===true||first?.index===this.originIndex)&&available(seasonalWelcome)?seasonalWelcome:'welcome';
   const destination=i.destination??i.train.endStation;
   const welcome:WelcomeRoute={
    via:i.points.find(p=>p.index>this.originIndex!&&isPassengerStop(p)&&normName(p.name)!==normName(destination??''))?.name??null,
    destination,
    hospitality:welcomeHospitality(i.train.vehicles??[])
   };
   const awayFromNext=(x:ServiceInput)=>!x.model.current&&(x.model.distanceToNextStopM===null||x.model.distanceToNextStopM>2000);
   if(i.options.welcome&&(i.driver!==true||awayFromNext(i)))events.push({
    key:'welcome',ids:[id],welcome,holiday:id==='welcome'?null:season,
    valid:()=>valid()&&!!this.latest?.options.welcome&&(id==='welcome'||holiday()===season)&&(i.driver!==true||awayFromNext(this.latest!)),
    complete:()=>{if(this.run===capturedRun){this.welcomeAt=this.now();this.infoAt=this.now();}}
   });
   else this.welcomeAt=now;
  }
  const season=holiday();
  const farewell=season==='christmas'&&available('christmas_farewell')?'christmas_farewell':
   season==='new-year'&&available('new_year_farewell')?'new_year_farewell':'farewell';
  const realTerminus=normName(i.destination??i.train.endStation??'');
  const atLast=(x:ServiceInput)=>x.model.current===last?.name;
  if(i.driver===true&&last&&realTerminus&&normName(last.name)!==realTerminus&&this.originIndex!==null&&this.originIndex<last.index&&atLast(i)&&!this.fired.has('farewell')&&available(farewell)){
   this.fired.add('farewell');
   events.push({key:'farewell',ids:[farewell],priority:'arrived',valid:()=>valid()&&holiday()===season&&atLast(this.latest!),complete:()=>{}});
  }
  // One supplementary clip at a time, separated by ten minutes from the previous completed one.
  // A moving join starts its own quiet timer; it never catches up missed welcome messages.
  const openTrack=(x:ServiceInput)=>!x.model.current&&x.train.speedKmh!==null&&x.train.speedKmh>=5&&x.model.distanceToNextStopM!==null&&x.model.distanceToNextStopM>4000;
  const gapReady=()=>this.infoAt===null?this.now()-(this.startedAt??this.now())>=10*60000:this.now()-this.infoAt>=10*60000;
  if(!events.length&&!this.pendingInfo&&gapReady()){
   const elapsed=now-(this.welcomeAt??this.startedAt??now);
   const exitPoint=i.points.find(p=>isPassengerStop(p)&&(p.name===i.model.current||p.name===i.model.next));
   const exitAllowed=(x:ServiceInput)=>!!x.options.exit&&!!exitPoint&&(this.originIndex===null||exitPoint.index>this.originIndex)&&
    (x.model.current===exitPoint.name||!x.model.current&&x.model.next===exitPoint.name&&x.train.speedKmh!==null&&x.train.speedKmh>=5&&x.model.distanceToNextStopM!==null&&x.model.distanceToNextStopM<=800);
   const candidates:{id:ServiceAnnouncementId;key:string;allowed:(x:ServiceInput)=>boolean}[]=[];
   const exitId=available('exit_soon')?'exit_soon':'exit';
   if(exitPoint&&available(exitId))candidates.push({id:exitId,key:'exit:'+exitPoint.index,allowed:exitAllowed});
   for(const entry of [{id:'luggage',after:10,group:'luggage'},{id:'clear_aisles',after:20,group:'luggage'},{id:'consideration',after:10,group:'journeyInfo'},{id:'christmas_journey',after:20,group:'journeyInfo'},{id:'new_year_journey',after:20,group:'journeyInfo'},{id:'assistance',after:25,group:'journeyInfo'}] as const){
    if(elapsed>=entry.after*60000&&available(entry.id))candidates.push({id:entry.id,key:entry.id,allowed:x=>!!x.options[entry.group]&&openTrack(x)&&(entry.id!=='christmas_journey'||holiday()==='christmas')&&(entry.id!=='new_year_journey'||holiday()==='new-year')});
   }
   const candidate=candidates.find(c=>!this.fired.has(c.key)&&c.allowed(i));
   if(candidate){
    const key=candidate.key+':'+this.infoSequence++;
    const stillAllowed=()=>valid()&&gapReady()&&candidate.allowed(this.latest!)&&available(candidate.id);
    this.pendingInfo={key,until:now+120000,valid:stillAllowed};
    events.push({key,ids:[candidate.id],valid:()=>this.pendingInfo?.key===key&&this.now()<=this.pendingInfo.until&&stillAllowed(),complete:()=>{if(this.run===capturedRun&&this.pendingInfo?.key===key){this.fired.add(candidate.key);this.infoAt=this.now();this.pendingInfo=null;}}});
   }
  }
  if(i.options.waiting&&this.redWait(i)){
   this.waitingAt??=now;
   if(now-this.waitingAt>=300000&&!this.waitingFired){
    this.waitingFired=true;const episode=this.episode;
    // Outside a confirmed PH platform only: do not tell boarding passengers not to alight.
    const outside=!i.model.current;
    events.push({key:'wait:'+episode,ids:outside?['departure_wait','stay_onboard']:['departure_wait'],valid:()=>valid()&&this.episode===episode&&!!this.latest?.options.waiting&&this.redWait(this.latest!)&&(!outside||!this.latest?.model.current),complete:()=>{if(this.run===capturedRun&&this.episode===episode)this.waitingPlayed=true;}});
   }
  }else{
   this.waitingAt=null;if(this.waitingFired)this.episode++;this.waitingFired=false;
   if(this.waitingPlayed&&moving){
    this.waitingPlayed=false;
    const episode=this.episode;
    if(available('moving_again'))events.push({key:'moving:'+episode,ids:['moving_again'],
     valid:()=>valid()&&this.episode===episode&&(this.latest?.train.speedKmh??0)>=5&&!this.latest?.model.current,complete:()=>{}});
   }
  }
  return events;
 }
}
