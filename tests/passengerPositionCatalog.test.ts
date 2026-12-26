import {expect,it} from 'vitest';
import game from '../src/data/game-passenger-anchors.json';
import map from '../src/data/passenger-map-references.json';
import {computeOnboard,DelayTracker,findStation} from '../src/services/onboard';
import {mapPassengerReference,verifiedGamePassengerPosition} from '../src/services/passengerPositionCatalog';
import {AnnouncementTrigger} from '../src/services/announcements';
import type {Train,TimetablePoint,StationCoord} from '../src/types/trains';

const base:Train={id:'qa',runId:'qa',serverCode:'cz1',number:'12345',type:'bot',name:'R',startStation:null,endStation:null,lat:50,lon:19,speedKmh:40,timetableIndex:1,inBorderArea:false};
const point=(p:{name:string;pointId:string;line:number;km:number}):TimetablePoint=>({...p,index:1,arrival:'12:00',departure:'12:02',stopType:'PH',isStop:true,maxSpeed:null,platform:null,track:null});
const origin:TimetablePoint={...point({name:'Other',pointId:'987',line:1,km:0}),index:0,stopType:'NoStopOver',isStop:false};
const future:TimetablePoint={...point({name:'Future',pointId:'986',line:1,km:100}),index:2};
const model=(train:Train,target:TimetablePoint,stations:StationCoord[]=[],connection:'live'|'stale'='live')=>computeOnboard({train,timetable:{runId:'qa',trainNumber:train.number,startStation:null,endStation:null,points:[origin,target,future]},stations,nowSod:43200,tracker:new DelayTracker(),connection});

it('accepts only six corroborated game anchors with exact point, name, line and kilometer',()=>{
 expect(game.points.length).toBe(6);
 for(const s of game.points){
  expect(s.servers).toBeGreaterThanOrEqual(2);expect(s.maxSpreadM).toBeLessThanOrEqual(160);
  const p=point(s);expect(findStation(p,[])).toMatchObject({lat:s.lat,lon:s.lon});
  for(const bad of [{...p,pointId:'98765'},{...p,line:p.line!+1000},{...p,km:p.km!+.1},{...p,name:'Other'},{...p,km:null},{...p,km:NaN}]){
   expect(verifiedGamePassengerPosition(bad)).toBeNull();
  }
  expect(findStation(p.name,[])).toBeNull();
  const live={name:p.name,pointId:p.pointId,line:p.line,prefix:'LIVE',lat:s.lat+.002,lon:s.lon};
  expect(findStation(p,[live])).toEqual(live);
  expect(findStation(p,[{...live,pointId:'999'}])).toBeNull();
  const train={...base,lat:s.lat+.012,lon:s.lon,speedKmh:60},trigger=new AnnouncementTrigger();
  const update=()=>{const m=model(train,p);return trigger.update({runKey:'qa',index:m.rows.find(r=>r.standing)?.index??train.timetableIndex,speedKmh:train.speedKmh,distToNextStopM:m.current?(m.distanceToCurrentStopM??m.distanceToNextStopM):m.distanceToNextStopM,points:[origin,p,future],delayMin:null}).events.map(e=>e.kind);};
  expect(update()).toContain('approaching');
  train.lat=s.lat;train.speedKmh=0;train.timetableIndex=1;
  expect(model(train,p).current).toBe(p.name);expect(update()).toContain('arrived');expect(update()).not.toContain('arrived');
 }
});
it('shows approximate OSM distance for an exact PH only and does not trigger a station arrival',()=>{
 const s=map.points.find(p=>p.name==='Olkusz'&&p.line===62)!;expect(s).toBeTruthy();
 const p=point({name:s.name,pointId:s.id,line:s.line,km:45.021}),train={...base,lat:s.lat+.012,lon:s.lon};
 expect(mapPassengerReference(p,[])).toMatchObject({lat:s.lat,lon:s.lon});
 expect(mapPassengerReference({...p,pointId:'99996'},[])).toBeNull();
 expect(mapPassengerReference({...p,line:0},[])).toBeNull();
 expect(mapPassengerReference({...p,stopType:'NoncommercialStop'},[])).toBeNull();
 const m=model(train,p);expect(m.mapDistanceToFollowingStopM).toBeGreaterThan(0);expect(m.distanceToFollowingStopM).toBeNull();expect(m.distanceToNextStopM).toBeNull();
 expect(model(train,p,[],'stale').mapDistanceToFollowingStopM).toBeUndefined();
 train.lat=s.lat;train.speedKmh=0;
 const stopped=model(train,p);expect(stopped.current).toBeNull();expect(stopped.phase).toBe('standing-unknown');expect(stopped.distanceToCurrentStopM).toBeNull();expect(stopped.mapDistanceToFollowingStopM).toBeCloseTo(0);
 const trigger=new AnnouncementTrigger();const result=trigger.update({runKey:'qa',index:1,speedKmh:0,distToNextStopM:stopped.distanceToNextStopM,points:[origin,p,future],delayMin:null});
 expect(result.events.map(e=>e.kind)).not.toContain('arrived');
});
