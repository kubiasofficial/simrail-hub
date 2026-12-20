import {describe,it,expect} from 'vitest';
import {PassengerVoice,spokenNumber,welcome} from '../src/services/passengerVoice';
import {AnnouncementTrigger} from '../src/services/announcements';
import {LocalRecordings,decodeWav} from '../src/services/localAudio';
import type {Train,TimetablePoint} from '../src/types/trains';
import type {DriveSession} from '../src/types/driving';
import type {OnboardModel} from '../src/services/onboard';

const points=['Dęblin','Gołąb','Klementowice','Sadurki'].map((name,index)=>({
 index,name,stopType:'CommercialStop',pointId:String(index),arrival:['09:59','10:15','10:58','12:00'][index],
 departure:['10:00','10:16','11:01',null][index],displayedNumber:'52103'
} as TimetablePoint));
function fixture(){
 let at=100000;
 const voice=new PassengerVoice(()=>at);
 const trigger=new AnnouncementTrigger();
 function sample(index:number,speed:number,dist:number,advance=5000){
  at+=advance;
  const train={number:'52103',name:'MPE - IC',type:'user',serverCode:'CZ11',runId:'abc',timetableIndex:index,
   lat:51,lon:22,speedKmh:speed,steamId:'owner',vehicles:[]} as Train;
  const drive={id:'drive',number:train.number,server:train.serverCode,runId:train.runId,startedAt:1,driverSteamId:'owner'} as DriveSession;
  const model={current:speed?null:points[index].name,end:'Sadurki',connection:'live',hasTimetable:true,
   rows:points.map(p=>({index:p.index,standing:!speed&&index===p.index})),distanceToNextStopM:dist,distanceToCurrentStopM:dist} as OnboardModel;
  const {events}=trigger.update({runKey:'abc',points,index,speedKmh:speed,distToNextStopM:dist,destination:model.end,delayMin:null});
  return {model,drive,train,points,at,events,freight:false};
 }
 return {voice,sample};
}
describe('Czech onboard recordings',()=>{
 it('preserves groups and zeroes',()=>{
  for(const [n,list] of Object.entries({'52103':['50','02','100','03'],'52003':['50','02','00','00','03'],'52100':['50','02','100'],'1901':['19','00','01']}))
   expect(spokenNumber(n)).toEqual(list.map(i=>'os_cislo_'+i));
  expect(welcome({name:'MPE'} as Train,points[0],[])[0]).toBe('os_uvitani_obecne');
 });
 it('combines a confirmed PH departure with exactly one next stop, then welcomes at most once mid-route and thanks before the terminus',async()=>{
  const {voice,sample}=fixture();
  expect(voice.update(sample(0,0,20))).toBeNull();
  const s=sample(1,21,13000),a=voice.update(s)!;
  expect(a.clips).toEqual(['os_uvitani_zacatek','os_kat_ic','os_cislo_50','os_cislo_02','os_cislo_100','os_cislo_03','os_uvitani_trasa','golab','klementowice','sadurki','os_uvitani_zaver','os_pristi_zastavka','golab']);
  expect(voice.update(s)).toBeNull();
  expect(voice.update(sample(1,30,12500))).toBeNull();
  voice.update(sample(2,0,12,3600000));
  const mid=voice.update(sample(3,30,15000))!;
  expect(mid.clips).toEqual(['os_uvitani_nove_nastoupeni','os_pristi_zastavka','sadurki']);
  const end=voice.update(sample(3,50,1500,3000000))!;
  expect(end.clips).toEqual(['os_konecna_prijezd','sadurki','os_konecna_podekovani']);
  expect(voice.update(sample(3,30,1000))).toBeNull();
  expect(sample(3,0,15).events[0].kind).toBe('arrived');
  const player=new LocalRecordings('assets/recordings');
  for(const {clips} of [a,mid,end]){
   const bytes=await player.render({personal:clips,kind:'arrived',station:null,trainNumber:null,isFreight:false},false);
   expect(decodeWav(bytes!).length).toBeGreaterThan(48000);
  }
 });
 it('rejects watching, wrong driver, freight, missing position, short or unconfirmed departure',()=>{
  for(const mode of ['watch','driver','freight','missing','short','unconfirmed']){
   const {voice,sample}=fixture();
   if(mode!=='unconfirmed')voice.update(sample(0,0,10));
   const s=sample(1,30,12000);
   if(mode==='watch')expect(voice.update({...s,drive:null})).toBeNull();
   else{
    if(mode==='driver')s.train.steamId='other';
    if(mode==='freight')s.freight=true;
    if(mode==='missing')s.train.lat=NaN;
    if(mode==='short')s.points=points.slice(0,2);
    expect(voice.update(s)).toBeNull();
   }
  }
 });
 it('welcomes after a mid-route takeover only on the first served PH and uses the remaining route',async()=>{
  const {voice,sample}=fixture();
  expect(voice.update({...sample(0,0,10),drive:null})).toBeNull();
  expect(voice.update(sample(1,70,12000))).toBeNull();
  expect(voice.update(sample(1,0,900))).toBeNull();
  expect(voice.update(sample(1,20,800))).toBeNull();
  expect(voice.update(sample(1,0,10))).toBeNull();
  expect(voice.update(sample(1,10,90))).toBeNull();
  const s=sample(2,25,13000);
  const a=voice.update(s)!;
  expect(a.stationEvent).toBe(s.events[0]);
  expect(a.clips).toEqual(['os_uvitani_zacatek','os_kat_ic','os_cislo_50','os_cislo_02','os_cislo_100','os_cislo_03',
   'os_uvitani_trasa','klementowice','sadurki','os_uvitani_zaver','os_pristi_zastavka','klementowice']);
  const wav=await new LocalRecordings('assets/recordings').render({personal:a.clips,kind:'arrived',station:null,trainNumber:null,isFreight:false},false);
  expect(decodeWav(wav!).length).toBeGreaterThan(48000);
  expect(voice.update(s)).toBeNull();
  voice.resetObservation();
  voice.update(sample(2,0,20,3600000));
  expect(voice.update(sample(3,30,15000))?.clips[0]).toBe('os_uvitani_nove_nastoupeni');
 });
 it('prefers the full welcome over a simultaneous middle greeting',()=>{
  const {voice,sample}=fixture();
  voice.update(sample(2,0,20));
  expect(voice.update(sample(3,20,14000))?.clips[0]).toBe('os_uvitani_zacatek');
 });
 it('never retries a missed first welcome at a later stop',()=>{
  const {voice,sample}=fixture();
  voice.update(sample(1,0,10));
  const short=sample(2,20,2200);
  expect(voice.update(short)).toBeNull();
  expect(short.events[0].kind).toBe('next-station');
  voice.update(sample(2,0,10,3600000));
  expect(voice.update(sample(3,20,14000))?.clips[0]).toBe('os_uvitani_nove_nastoupeni');
 });

 it('plays only the greeting when the next-stop event preceded the confirmed departure',async()=>{
  const {voice,sample}=fixture();
  voice.update(sample(0,0,20));
  const early=sample(1,17,12100);
  early.model.current=points[0].name;
  expect(early.events[0].key).toBe('next:1');
  expect(voice.update(early)).toBeNull();
  const confirmed=sample(1,24,12000);
  expect(confirmed.events).toEqual([]);
  const a=voice.update(confirmed)!;
  expect(a.standaloneWelcome).toBe(true);
  expect(a.stationEvent).toBeUndefined();
  expect(a.clips[0]).toBe('os_uvitani_zacatek');
  expect(a.clips).not.toContain('os_pristi_zastavka');
  expect(voice.update(sample(1,35,11500))).toBeNull();
  expect(voice.update(sample(1,40,10800,10000))).toBeNull();
  expect(voice.update(sample(1,45,10300,10000))).toBeNull();
  expect(a.valid()).toBe(true);
  expect(voice.update(sample(1,55,1000,10000))).toBeNull();
  expect(a.valid()).toBe(false);
  const bytes=await new LocalRecordings('assets/recordings').render({personal:a.clips,kind:'delay',station:null,trainNumber:null,isFreight:false},false);
  expect(decodeWav(bytes!).length).toBeGreaterThan(48000);
 });
 it('merges a next-stop event received in the following sample without adding a separate greeting',()=>{
  const {voice,sample}=fixture();
  voice.update(sample(0,0,20));
  const s=sample(1,21,13000),event=s.events[0];
  expect(voice.update({...s,events:[]})).toBeNull();
  const later=sample(1,30,12500);
  const a=voice.update({...later,events:[event]})!;
  expect(a.stationEvent).toBe(event);
  expect(a.standaloneWelcome).toBeUndefined();
  expect(a.clips.filter(c=>c==='os_pristi_zastavka')).toHaveLength(1);
  expect(voice.update(sample(1,40,12000))).toBeNull();
 });
 it('briefly waits for the next-stop event and can greet on its own without inventing a station announcement',()=>{
  const {voice,sample}=fixture();
  voice.update(sample(0,0,20));
  expect(voice.update({...sample(1,23,13000),events:[]})).toBeNull();
  expect(voice.update(sample(1,30,12500,5000))).toBeNull();
  const a=voice.update(sample(1,37,12000,5000))!;
  expect(a.standaloneWelcome).toBe(true);
  expect(a.clips).not.toContain('os_pristi_zastavka');
 });
 it('drops the pending greeting when approaching, losing live data, or switching the next stop',()=>{
  for(const reason of ['approaching','stale','different station','expired']){
   const {voice,sample}=fixture();
   voice.update(sample(0,0,20));
   const first=sample(1,30,12500);
   if(reason==='expired')first.model.distanceToNextStopM=null;
   expect(voice.update({...first,events:[]})).toBeNull();
   const s=sample(1,40,reason==='approaching'?1850:11000,10000);
   if(reason==='stale')s.model.connection='stale';
   if(reason==='different station')s.model.next='Klementowice';
   if(reason==='expired')s.model.distanceToNextStopM=null;
   expect(voice.update(s)).toBeNull();
   const recovered=sample(1,50,10000,reason==='expired'?10000:5000);
   if(reason==='expired')recovered.model.distanceToNextStopM=null;
   expect(voice.update(recovered)).toBeNull();
   expect(voice.update(sample(1,50,9500,10000))).toBeNull();
  }
 });
 it('waits for two independent delayed observations 120 seconds apart and never repeats',()=>{
  const {voice,sample}=fixture();
  const step=(index:number,sec:number)=>{
   const s=sample(1,30,12000,10000);
   Object.assign(s.model,{delayKind:'observed',delaySec:sec,observedIndex:index});
   return voice.update(s);
  };
  expect(step(0,300)).toBeNull();
  for(let i=0;i<13;i++)expect(step(1,301)).toBeNull();
  expect(step(2,305)?.clips).toEqual(['os_omluva_zpozdeni']);
  expect(step(3,310)).toBeNull();
 });
 it('requires an actual restaurant and quiet stretch',()=>{
  const {voice,sample}=fixture();
  voice.update(sample(1,40,13000));
  for(const id of ['minibar','WRmnouz','WRmnouz']){
   const s=sample(1,50,12000,1250000);s.train.vehicles=[id];
   const event=voice.update(s);
   if(id==='minibar'||s.at>3000000)expect(event).toBeNull();
   else expect(event?.clips).toEqual(['os_jidelni_vuz']);
  }
 });
});
