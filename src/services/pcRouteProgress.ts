
import type {RailCoord,TrainRoute} from '../types/route';
import type {Train} from '../types/trains';

export const PASSED_TRACK_COLOR='#87949d';
export const REMAINING_TRACK_COLOR='#39c4bb';

const maxCrossTrackM=35;
const ambiguityMarginM=10;
const maxEquivalentProgressM=75;

/** Split only at a unique match on the selected run's mapped timetable section. */
export function locateRouteProgress(route:TrainRoute,train:Train):{section:number;vertex:number;point:RailCoord}|null {
 const index=train.timetableIndex;
 if(index===null||route.trainNumber!==train.number||route.runId!==train.runId||
    !Number.isFinite(train.lat)||!Number.isFinite(train.lon))return null;
 const lonScale=Math.cos(train.lat*Math.PI/180)*111320;
 const candidates:{section:number;vertex:number;point:RailCoord;distance:number;along:number}[]=[];
 let along=0;
 for(const [section,{coordinates,fromIndex,toIndex}] of route.sections.entries()){
  for(let vertex=1;vertex<coordinates.length;vertex++){
   const [aLat,aLon]=coordinates[vertex-1],[bLat,bLon]=coordinates[vertex];
   const dx=(bLon-aLon)*lonScale,dy=(bLat-aLat)*111320;
   const length=Math.hypot(dx,dy);
   if(length>0&&index>=fromIndex&&index<=toIndex){
    const x=(train.lon-aLon)*lonScale,y=(train.lat-aLat)*111320;
    const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(length*length)));
    const distance=Math.hypot(x-t*dx,y-t*dy);
    if(distance<=maxCrossTrackM)candidates.push({
     section,vertex,point:[aLat+t*(bLat-aLat),aLon+t*(bLon-aLon)],distance,along:along+t*length
    });
   }
   along+=length;
  }
 }
 const best=candidates.reduce<(typeof candidates)[number]|null>((a,b)=>a&&a.distance<=b.distance?a:b,null);
 if(!best||candidates.some(c=>c.distance<=best.distance+ambiguityMarginM&&Math.abs(c.along-best.along)>maxEquivalentProgressM))return null;
 return {section:best.section,vertex:best.vertex,point:best.point};
}
