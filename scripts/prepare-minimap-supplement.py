"""Prepare display-only OSM rail refinements; never used for train routing/announcements."""
import json, math, sys
from pathlib import Path
root=Path(sys.argv[1]);out=Path(sys.argv[2]);raw=json.loads((root/'osm-rail-gaps.json').read_bytes())
def simplify(points,tol=7):
 if len(points)<=2:return points
 selected={0,len(points)-1};todo=[(0,len(points)-1)]
 while todo:
  lo,hi=todo.pop();a,b=points[lo],points[hi];c=math.cos(math.radians((a[0]+b[0])/2));bx=(b[1]-a[1])*c*111320;by=(b[0]-a[0])*111320;den=bx*bx+by*by;best=None;maximum=tol*tol
  for k in range(lo+1,hi):
   p=points[k];x=(p[1]-a[1])*c*111320;y=(p[0]-a[0])*111320;t=max(0,min(1,(x*bx+y*by)/den)) if den else 0;d=(x-t*bx)**2+(y-t*by)**2
   if d>maximum:maximum=d;best=k
  if best is not None:selected.add(best);todo.extend([(lo,best),(best,hi)])
 return [points[k] for k in sorted(selected)]
lines=[];ids=[]
for w in raw['elements']:
 if w.get('type')!='way' or w.get('tags',{}).get('railway')!='rail':continue
 geometry=w.get('geometry',[])
 if len(geometry)<2 or any('lat' not in p or 'lon' not in p for p in geometry):continue
 points=[[round(p['lat'],6),round(p['lon'],6)] for p in geometry];lines.append(simplify(points));ids.append(w['id'])
assert len(lines)>500
stations=[];seen=set()
for file in sorted([*root.glob('osm-stations-*.json'),*root.glob('osm-tile-*.json'),root/'osm-verified-stations.json']):
 if not file.exists():continue
 data=json.loads(file.read_bytes())
 for n in data.get('elements',[]):
  tags=n.get('tags',{})
  if n.get('type')!='node' or tags.get('railway') not in ('station','halt','stop') or not tags.get('name') or n['id'] in seen or tags.get('station') in ('subway','light_rail') or 'lat' not in n:continue
  seen.add(n['id']);stations.append({'name':tags['name'],'lat':round(n['lat'],7),'lon':round(n['lon'],7),'prefix':None,'osmNode':n['id']})
source={'name':'OpenStreetMap contributors','license':'ODbL-1.0','url':'https://www.openstreetmap.org/copyright','osmTimestamp':raw.get('osm3s',{}).get('timestamp_osm_base'),'railWayIds':ids,'stationSource':'OpenStreetMap API 0.6 named railway nodes, 2026-12-23','regions':['Sieradz / Zduńska Wola','Dęblin','Sosnowiec','Kutno','Warszawa']}
out.write_text(json.dumps({'version':1,'source':source,'lines':lines,'stations':stations},ensure_ascii=False,separators=(',',':')),encoding='utf-8');print('lines',len(lines),'stations',len(stations),'bytes',out.stat().st_size);print([(s['name'],s['osmNode']) for s in stations])
