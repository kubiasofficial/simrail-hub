/** Bounded screen-space callouts. Geographic positions are never changed. */
export interface MapLabelPoint {id:string;x:number;y:number;selected?:boolean}
export interface MapLabelPlacement {dx:number;dy:number;crowded:boolean}
export function layoutMapLabels(points:MapLabelPoint[],size:'small'|'medium'|'large'='medium'):Map<string,MapLabelPlacement>{
 const scale=size==='small'?.82:size==='large'?1.2:1,w=56*scale,h=52*scale,cell=Math.max(w,h),grid=new Map<string,{x:number;y:number}[]>(),out=new Map<string,MapLabelPlacement>();
 const occupied=(x:number,y:number)=>{const gx=Math.floor(x/cell),gy=Math.floor(y/cell);let n=0;for(let a=gx-1;a<=gx+1;a++)for(let b=gy-1;b<=gy+1;b++)for(const p of grid.get(a+':'+b)??[])if(Math.abs(p.x-x)<w&&Math.abs(p.y-y)<h)n++;return n;};
 const candidates:[[number,number],...Array<[number,number]>]=[[0,0]];for(const radius of [36,64,88])for(let i=0;i<12;i++)candidates.push([Math.round(Math.cos(i*Math.PI/6)*radius),Math.round(Math.sin(i*Math.PI/6)*radius)]);
 for(const p of [...points].sort((a,b)=>Number(!!b.selected)-Number(!!a.selected)||a.id.localeCompare(b.id))){let best={dx:0,dy:0,crowded:false},cost=Infinity;
  for(const [dx,dy] of p.selected?[[0,0]]:candidates){const overlaps=occupied(p.x+dx,p.y+dy),value=overlaps*10000+Math.hypot(dx,dy);if(value<cost){cost=value;best={dx,dy,crowded:overlaps>0};}if(value===0)break;}
  const pos={x:p.x+best.dx,y:p.y+best.dy},key=Math.floor(pos.x/cell)+':'+Math.floor(pos.y/cell);const bucket=grid.get(key);if(bucket)bucket.push(pos);else grid.set(key,[pos]);out.set(p.id,best);
 }return out;
}
