export const DISPATCH_TRAIN_DIAMETER=18;

interface TrainPoint {id:string;x:number;y:number;priority?:number}

export function dispatchTrainOffsets(points:TrainPoint[],scale:number){
 const anchors:TrainPoint[]=[],overlapping:TrainPoint[]=[];
 const offsets=new Map<string,{dx:number;dy:number}>();
 const diameter=DISPATCH_TRAIN_DIAMETER*scale;
 const clickSpacing=diameter/2+5;
 const fits=(x:number,y:number,spacing:number)=>anchors.every(p=>(p.x-x)**2+(p.y-y)**2>=spacing**2);

 // Keep a 10 px target at each original centre even when the edges overlap.
 for(const p of [...points].sort((a,b)=>(b.priority??0)-(a.priority??0)||a.id.localeCompare(b.id))){
  if(fits(p.x,p.y,clickSpacing))anchors.push(p);
  else overlapping.push(p);
 }

 // Displaced markers leave a small gap for the connector to remain visible.
 const step=2;
 for(const p of overlapping){
  search:for(let radius=step;;radius+=step){
   const count=Math.ceil(2*Math.PI*radius/step);
   for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count;
    const dx=Math.round(radius*Math.cos(angle)),dy=Math.round(radius*Math.sin(angle));
    if(!fits(p.x+dx,p.y+dy,diameter+2))continue;
    offsets.set(p.id,{dx,dy});
    anchors.push({id:p.id,x:p.x+dx,y:p.y+dy});
    break search;
   }
  }
 }

 return offsets;
}
