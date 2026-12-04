
import {describe,expect,it} from 'vitest';
import {locateRouteProgress} from '../src/services/pcRouteProgress';
import {pcStationRank} from '../src/services/pcMapLayout';
import type {TrainRoute} from '../src/types/route';
import type {Train} from '../src/types/trains';

const route:TrainRoute={
 trainNumber:'5020',runId:'run',sections:[
  {fromIndex:0,toIndex:1,coordinates:[[52,21],[52,21.01],[52,21.02]]},
  {fromIndex:1,toIndex:2,coordinates:[[52,21.02],[52,21.03]]}
 ],stops:[],totalPoints:3,matchedPoints:3,missingSections:0,sourceDate:'',first:null,last:null
};
const train={number:'5020',runId:'run',timetableIndex:1,lat:52,lon:21.014} as Train;
describe('PC live map',()=>{
 it('prioritizes the main Warsaw station ahead of other Warsaw stops',()=>{
  expect(pcStationRank('Warszawa Centralna')).toBeGreaterThan(pcStationRank('Warszawa Wschodnia'));
  expect(pcStationRank('Zyrardow')).toBeGreaterThan(pcStationRank('Warszawa Wlochy'));
 });
 it('projects between vertices and moves the split with the reported position',()=>{
  expect(locateRouteProgress(route,train)).toEqual({section:0,vertex:2,point:[52,21.014]});
  expect(locateRouteProgress(route,{...train,lon:21.025})).toEqual({section:1,vertex:1,point:[52,21.025]});
 });
 it('uses the full route if the snapshot is off the route or has no reliable timetable match',()=>{
  for(const sample of [{lat:52.006},{timetableIndex:null},{timetableIndex:8},{runId:'another'},{number:'6020'}]){
   expect(locateRouteProgress(route,{...train,...sample})).toBeNull();
  }
 });
 it('rejects ambiguous out-and-back geometry within the same timetable section',()=>{
  const overlapping={...route,sections:[{fromIndex:0,toIndex:2,coordinates:[[52,21],[52,21.02],[52.00005,21.02],[52.00005,21]]} as TrainRoute['sections'][number]]};
  expect(locateRouteProgress(overlapping,train)).toBeNull();
 });
});
