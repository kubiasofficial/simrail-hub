import {readFile} from 'node:fs/promises';
import type {RailCoord,RailNetwork} from '../types/route';
import type {StationCoord} from '../types/trains';
import {normName} from './onboard';

export interface MinimapSupplement {version:1;source:{name:string;license:string;url:string};lines:RailCoord[][];stations:StationCoord[]}
interface Edge {points:RailCoord[];south:number;west:number;north:number;east:number}
const CELL=.05;
const valid=([lat,lon]:RailCoord)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;

/** Read-only OSM background, independent of the selected train, timetable and route snap. */
export class MinimapRailNetwork {
 private cells=new Map<string,Edge[]>();
 private names=new Map<string,StationCoord[]>();
 constructor(network:RailNetwork,supplement?:MinimapSupplement){
  if(network.version!==1||!Array.isArray(network.edges))throw Error('Invalid rail backdrop');
  for(const points of [...network.edges.map(edge=>edge[2]),...(supplement?.lines??[])]){
   if(points.length<2||!points.every(valid))continue;
   const edge={points,south:Infinity,west:Infinity,north:-Infinity,east:-Infinity};
   for(const [lat,lon] of points){edge.south=Math.min(edge.south,lat);edge.west=Math.min(edge.west,lon);edge.north=Math.max(edge.north,lat);edge.east=Math.max(edge.east,lon);}
   for(let i=Math.floor(edge.south/CELL);i<=Math.floor(edge.north/CELL);i++)for(let j=Math.floor(edge.west/CELL);j<=Math.floor(edge.east/CELL);j++){
    const key=`${i}:${j}`,items=this.cells.get(key);if(items)items.push(edge);else this.cells.set(key,[edge]);
   }
  }
  for(const station of supplement?.stations??[]){
   if(!station.name||!valid([station.lat,station.lon]))continue;
   const key=normName(station.name),items=this.names.get(key);if(items)items.push(station);else this.names.set(key,[station]);
  }
 }
 static async load(networkFile:string,supplementFile:string){
  const [network,supplement]=await Promise.all([readFile(networkFile,'utf8'),readFile(supplementFile,'utf8').then(v=>JSON.parse(v) as MinimapSupplement).catch(()=>undefined)]);
  return new MinimapRailNetwork(JSON.parse(network) as RailNetwork,supplement);
 }
 nearby(south:number,west:number,north:number,east:number):RailCoord[][] {
  const found=new Set<Edge>();
  for(let i=Math.floor(south/CELL);i<=Math.floor(north/CELL);i++)for(let j=Math.floor(west/CELL);j<=Math.floor(east/CELL);j++){
   for(const edge of this.cells.get(`${i}:${j}`)??[])if(edge.south<=north&&edge.north>=south&&edge.west<=east&&edge.east>=west)found.add(edge);
  }
  return Array.from(found,e=>e.points);
 }
 /** Only unique, matching named OSM stations; no guessed coordinates or automation inputs. */
 station(name:string):StationCoord|null {
  const list=this.names.get(normName(name))??[];if(!list.length)return null;
  const first=list[0];return list.every(s=>Math.hypot((s.lat-first.lat)*111320,(s.lon-first.lon)*111320*Math.cos(first.lat*Math.PI/180))<180)?first:null;
 }
}
