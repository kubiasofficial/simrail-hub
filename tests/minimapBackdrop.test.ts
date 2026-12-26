import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {MinimapRailNetwork,type MinimapSupplement} from '../src/services/MinimapRailNetwork';
import {minimapFrame} from '../src/main/MinimapFeed';
import type {RailNetwork,TrainRoute} from '../src/types/route';
import type {Train,Timetable} from '../src/types/trains';

const data=(name:string)=>JSON.parse(readFileSync(new URL('../public/data/'+name,import.meta.url),'utf8'));
const graph=data('rail-network-lublin.json') as RailNetwork;
const supplement=data('minimap-supplement.json') as MinimapSupplement;
const background=new MinimapRailNetwork(graph,supplement);
const own=(lat:number,lon:number,serverCode='cz1'):Train=>({id:'own',runId:'run',number:'35112',name:null,serverCode,type:'bot',lat,lon,timetableIndex:8,speedKmh:0, startStation:null,endStation:null,distanceToSignalM:null,inBorderArea:null});

it.each([
 ['CZ1 Krakow',50.06998062133789,19.947351455688477,'cz1'],
 ['CZ1 Sieradz west',51.62828826904297,18.57185173034668,'cz1'],
 ['CZ11 Deblin',51.55055618286133,21.828033447265625,'cz11'],
 ['XB X Katowice',50.25686264038086,19.01921844482422,'xbx2'],
 ['Lublin',51.23248,22.57228,'pl11']
] as const)('shows verified background tracks without any route or timetable at %s',(_label,lat,lon,server)=>{
 const t=own(lat,lon,server);const frame=minimapFrame(t,[t],[],null,[],10000,0,null,background);
 expect(frame.network).toMatch(/^M.*L/);expect(frame.networkStatus).toBe('ready');expect(frame.passed).toBe('');expect(frame.ahead).toBe('');
});
it('shows a real Krakow station marker even when route loading fails',()=>{
 const t=own(50.06998062133789,19.947351455688477);const station=background.station('Krak\u00f3w G\u0142\u00f3wny');expect(station?.lat).toBeCloseTo(50.0684238);
 const timetable={runId:'run',trainNumber:t.number,startStation:null,endStation:null,points:[{index:8,name:'Krak\u00f3w G\u0142\u00f3wny',pointId:'test',line:8,arrival:'12:00',departure:'12:03',isStop:true,stopType:'CommercialStop',km:null,maxSpeed:null,platform:null,track:null}]} as Timetable;
 const frame=minimapFrame(t,[t],[],null,[],10000,0,timetable,background);
 expect(frame.stations.some(p=>p.text==='Krak\u00f3w G\u0142\u00f3wny')).toBe(true);expect(frame.network).toBeTruthy();
});
it('does not make up a route or line when outside coverage',()=>{
 const t=own(53,25);const wrong={trainNumber:t.number,runId:'other',sections:[{fromIndex:0,toIndex:9,coordinates:[[53,25],[53.001,25.002]]}],stops:[],totalPoints:2,matchedPoints:2,missingSections:0,sourceDate:'test',first:null,last:null} satisfies TrainRoute;
 const frame=minimapFrame(t,[t],[],wrong,[],10000,0,null,background);
 expect(frame.networkStatus).toBe('missing');expect(frame.network).toBe('');expect(frame.ahead).toBe('');expect(frame.passed).toBe('');
});
it('indexes the midpoint of every known OSM line, including additional corridors',()=>{
 const lines=[...graph.edges.map(e=>e[2]),...supplement.lines];let missing=0;for(const line of lines){const a=line[0],b=line[1];const lat=(a[0]+b[0])/2,lon=(a[1]+b[1])/2;if(!background.nearby(lat-.0001,lon-.0001,lat+.0001,lon+.0001).includes(line))missing++;}expect(missing).toBe(0);
});

import {findStation,normName} from '../src/services/onboard';

it('renders every new OSM reference as a named minimap marker without admitting it to game station logic',()=>{
 const entries=supplement.stations as (typeof supplement.stations[number]&{source?:string;osmNode?:number;railMetres?:number})[];
 const added=entries.filter(s=>s.source==='OSM station catalog 2026-12-26');
 expect(added.length).toBeGreaterThanOrEqual(290);
 expect(new Set(added.map(s=>normName(s.name))).size).toBe(added.length);
 for(const station of added){
  expect(station.osmNode).toBeGreaterThan(0);expect(station.railMetres).toBeLessThanOrEqual(120);
  expect(background.station(station.name)).toMatchObject({lat:station.lat,lon:station.lon});
  const point={index:8,name:station.name,pointId:'map-only',line:1,arrival:'12:00',departure:'12:02',isStop:true,stopType:'CommercialStop',km:null,maxSpeed:null,platform:null,track:null};
  const t=own(station.lat,station.lon);
  const timetable={runId:'run',trainNumber:t.number,startStation:null,endStation:null,points:[point]} as Timetable;
  const frame=minimapFrame(t,[t],[],null,[],10000,0,timetable,background);
  expect(frame.stations.some(p=>normName(p.text)===normName(station.name)&&Math.abs(p.x-124)<1&&Math.abs(p.y-83)<1)).toBe(true);
  // Existing deliberately verified overrides are separate, not sourced from the map catalog.
  const actual=findStation(point,[]);
  if(actual)expect(['sosnowiec glowny','sosnowiec poludniowy']).toContain(normName(actual.name));
 }
});
