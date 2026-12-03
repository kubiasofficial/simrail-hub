import {parseSod} from '../adapters/trainsApi';
import {diffSod,type OnboardModel} from './onboard';
import type {TrainDetailPayload} from '../types/trains';

type TimeKind='arrival'|'departure';
type Severity='unknown'|'ontime'|'early'|'late'|'critical';
type Estimate={key:string;at:number;seconds:number};
const maxSampleGap=15_000;

export function instrumentTimeFocus(model:OnboardModel):TimeKind|null {
 if(model.connection!=='live'&&model.connection!=='demo')return null;
 if(model.phase==='standing'&&model.rows.some(row=>row.standing&&row.passengerStop&&row.name===model.current))return 'departure';
 return model.phase==='moving'?'arrival':null;
}

export function formatDelayDuration(seconds:number):string {
 const absolute=Math.abs(Math.round(seconds));
 const minutes=Math.floor(absolute/60);
 const rest=absolute%60;
 return [minutes?minutes+' min':'',rest||!minutes?rest+' s':''].filter(Boolean).join(' ');
}

export function instrumentDelayLabel(seconds:number|null,confirmed:boolean):{label:string;severity:Severity}{
 if(seconds===null||!Number.isFinite(seconds))return {label:'Zpoždění neznámé',severity:'unknown'};
 const rounded=Math.round(seconds);
 if(rounded===0)return {label:'Včas',severity:'ontime'};
 return {
  label:(rounded>0?'+':'−')+formatDelayDuration(rounded),
  severity:rounded<0?'early':confirmed&&rounded>=900?'critical':'late'
 };
}

/** A trend requires two agreeing changes across distinct, recent source samples. */
export class InstrumentDelayTrend {
 private last:Estimate|null=null;
 private direction=0;
 private changes=0;
 private total=0;

 update(sample:Estimate|null):string|null {
  if(!sample||!Number.isFinite(sample.seconds)){
   this.last=null;
   this.clearChanges();
   return null;
  }
  const last=this.last;
  if(!last||last.key!==sample.key||sample.at<last.at||sample.at-last.at>=maxSampleGap){
   this.last=sample;
   this.clearChanges();
   return null;
  }
  if(sample.at!==last.at){
   const delta=sample.seconds-last.seconds;
   this.last=sample;
   const direction=Math.sign(delta);
   if(!direction){
    this.clearChanges();
    return null;
   }
   if(direction!==this.direction)this.clearChanges();
   this.direction=direction;
   this.changes++;
   this.total+=delta;
  }
  return this.changes>=2?(this.direction<0?'stahuješ ':'nabíráš ')+formatDelayDuration(this.total):null;
 }

 private clearChanges(){
  this.direction=0;
  this.changes=0;
  this.total=0;
 }
}

export function instrumentDelayEstimate(model:OnboardModel,detail:TrainDetailPayload|null,focus:TimeKind|null){
 const train=detail?.train;
 if(!focus||!train||model.connection!=='live'||model.delayKind!=='observed'||!Number.isFinite(model.delaySec))return null;
 const row=focus==='departure'?model.rows.find(row=>row.standing&&row.passengerStop&&row.name===model.current):
  model.rows.find(row=>row.status!=='passed'&&row.passengerStop&&row.name===model.next);
 const point=detail.timetable?.points.find(point=>point.index===row?.index);
 if(!row||!point||parseSod(point[focus])===null)return null;
 return {
  key:JSON.stringify([train.serverCode,train.number,train.runId??train.id,point.index,point.pointId,point.name,focus,point[focus]]),
  at:detail.fetchedAt,
  seconds:focus==='departure'?Math.max(0,model.delaySec!):model.delaySec!
 };
}

export function instrumentArrivalSample(model:OnboardModel,detail:TrainDetailPayload|null,focus:TimeKind|null) {
 const train=detail?.train;
 if(!focus||!train||model.connection!=='live'||detail.serverSod===null)return null;
 const row=focus==='departure'?model.rows.find(row=>row.standing&&row.passengerStop&&row.name===model.current):
  model.rows.find(row=>row.status!=='passed'&&row.passengerStop&&row.name===model.next);
 const point=detail.timetable?.points.find(point=>point.index===row?.index);
 const plan=parseSod(point?.arrival??null);
 const distance=focus==='departure'?model.distanceToCurrentStopM:model.distanceToNextStopM;
 if(!point||plan===null||distance==null||distance>(focus==='departure'?150:600))return null;
 return {
  key:JSON.stringify([train.serverCode,train.number,train.runId??train.id,point.index,point.pointId,point.name,point.arrival]),
  at:detail.fetchedAt,
  clock:detail.serverSod,
  standing:focus==='departure',
  seconds:diffSod(detail.serverSod,plan)
 };
}

type ArrivalSample=NonNullable<ReturnType<typeof instrumentArrivalSample>>;
export class InstrumentArrivalObservation {
 private last:ArrivalSample|null=null;
 private firstStationary:ArrivalSample|null=null;
 private confirmed:number|null=null;

 update(sample:ArrivalSample|null):number|null {
  const previous=this.last;
  if(!sample||!previous||sample.key!==previous.key||sample.at<previous.at||sample.at-previous.at>=maxSampleGap||
   sample.clock!==undefined&&previous.clock!==undefined&&Math.abs(diffSod(sample.clock,previous.clock))>15){
   this.firstStationary=null;
   this.confirmed=null;
  }else if(sample.at!==previous.at){
   if(!sample.standing){
    this.firstStationary=null;
    this.confirmed=null;
   }else if(!previous.standing){
    this.firstStationary=sample;
   }else if(this.firstStationary){
    // Retain the time of the first standstill only after a second fixes the same PH stop.
    this.confirmed=this.firstStationary.seconds;
   }
  }
  this.last=sample;
  return this.confirmed;
 }
}
