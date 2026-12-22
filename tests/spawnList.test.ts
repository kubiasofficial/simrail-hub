import {describe,it,expect} from 'vitest';
import {timetableVehicleImage} from '../src/data/wikiMedia';
import {mapPopulation,scheduledEpoch,serverEpoch,upcomingSpawns} from '../src/services/spawnList';
import {parseTimetables,parseStations,parseTrains} from '../src/adapters/trainsApi';
const base=Date.UTC(2026,11,22,23,58);
const schedule=(no:string,points:{name:string;time:string}[],runId=no)=>({trainNoLocal:no,runId,locoType:'EU07',startStation:points[0].name,endStation:'C',timetable:points.map(p=>({nameForPerson:p.name,departureTime:p.time,arrivalTime:p.time,trainType:'MPE'}))});
describe('planned spawn list',()=>{
 it('uses only matching local vehicle family photographs',()=>{expect(timetableVehicleImage('EU07 (4E)')).toContain('eu07');expect(timetableVehicleImage('EP08 (102E)')).toContain('ep08');expect(timetableVehicleImage('36WEd')).toContain('36wed');expect(timetableVehicleImage('EN98A (37WEa)')).toBeNull();});
 it('uses the actual game date across midnight, excludes wrong network and duplicates',()=>{
  const a=schedule('1',[{name:'Known',time:'2026-12-23 00:01:00'}]);
  const b=schedule('2',[{name:'Outside',time:'2026-12-22 23:50:00'},{name:'Known',time:'2026-12-23 00:04:00'}]);
  const c=schedule('3',[{name:'Other',time:'2026-12-23 00:05:00'}]);
  const d=schedule('4',[{name:'Known',time:'2026-12-22 00:05:00'}]);
  const rows=upcomingSpawns(parseTimetables([b,a,a,c,d]),['Known'],base);
  expect(rows.map(r=>[r.number,r.estimated,r.plannedAt-base])).toEqual([['1',false,180000],['2',true,360000]]);
 });
 it('does not fabricate a timestamp from a clock alone',()=>{expect(serverEpoch('23:58:00')).toBeNull();expect(serverEpoch(base)).toBe(base);expect(scheduledEpoch('00:01:00')).toBeNull();});
 it('counts drivers and dispatcher stations without including unknown stations as AI',()=>{
  const trains=parseTrains([{TrainNoLocal:'1',Type:'user',TrainData:{Latitude:50,Longitude:19,ControlledBySteamID:'76561198000000000'}},{TrainNoLocal:'2',Type:'bot',TrainData:{Latitude:51,Longitude:19}}],'cz1').trains;
  const stations=parseStations([{Name:'A',Latitude:50,Longitude:19,DispatchedBy:[{SteamId:'76561198000000001'}]},{Name:'B',Latitude:51,Longitude:19,DispatchedBy:[]},{Name:'C',Latitude:52,Longitude:19}]);
  expect(mapPopulation(trains,stations)).toEqual({players:2,drivers:1,ai:1,unknownTrains:0,staffed:1,free:1,unknownStations:1});
 });
});

it('keeps missing timetable metrics unknown',()=>{const row={trainNoLocal:'4421',timetable:[{nameOfPoint:'Test'}]};const tables=parseTimetables([{...row,trainLength:'252',TrainWeight:489},{...row,trainWeight:-1,trainLength:'NaN'},row]);expect(tables.map(t=>[t.lengthM,t.weightT])).toEqual([[252,489],[null,null],[null,null]]);});
