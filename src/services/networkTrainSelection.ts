export interface NetworkTrainPoint {id:string;x:number;y:number}

// Coordinates are map pixels from a fixed world origin, independent of panning.
export class NetworkTrainSelection {
 private readonly selections=new Map<number,Set<string>>();

 select(points:NetworkTrainPoint[],zoom:number){
  const spacing=zoom<7?64:zoom<8?50:34;
  const incumbent=this.selections.get(zoom);
  const lower=[...this.selections.keys()].filter(level=>level<zoom).sort((a,b)=>b-a)[0];
  const preferred=incumbent??this.selections.get(lower);
  const ordered=[...points].sort((a,b)=>
   Number(!!preferred?.has(b.id))-Number(!!preferred?.has(a.id))||a.id.localeCompare(b.id));
  const selected:NetworkTrainPoint[]=[];
  for(const point of ordered){
   // Keep previously visible trains through small movements and API reordering.
   const minimum=incumbent?.has(point.id)?spacing*.76:spacing;
   if(selected.every(other=>(point.x-other.x)**2+(point.y-other.y)**2>=minimum**2))selected.push(point);
  }
  const ids=new Set(selected.map(point=>point.id));
  this.selections.set(zoom,ids);
  return ids;
 }

 clear(){this.selections.clear();}
}
