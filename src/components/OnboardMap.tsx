import {normName} from '@/services/onboard';
import {locateRouteProgress,PASSED_TRACK_COLOR,REMAINING_TRACK_COLOR} from '@/services/pcRouteProgress';
import {StationBoardDialog} from './StationBoardDialog';
import {useSelection} from '@/stores/selection';
import {useCallback} from 'react';
import {useRailNetwork} from '@/hooks/useRailNetwork';
import {useSneakPeek} from '@/hooks/useSneakPeek';
import {filterTrains,EMPTY_FILTER} from '@/services/trainFilters';
import {useJourneyLibrary} from '@/stores/journeyLibrary';
import type {SneakPeekRoute} from '@/types/sneakPeek';
import {useEffect,useRef,useState} from 'react';import L from 'leaflet';import {LocateFixed,Maximize2,Layers,Search} from 'lucide-react';import {MapMarkers} from '@/components/map/MapMarkers';import {useSettings} from '@/stores/settings';import {useNavigation} from '@/stores/navigation';import {useTrafficPulse} from '@/hooks/useTrafficPulse';import type {Train,StationCoord} from '@/types/trains';import type {TrainRoute} from '@/types/route';import type {TrafficAlert} from '@/services/dispatcher';
export function OnboardMap({train,trains,stations,route,alert,active,error,fetchedAt,fresh,standalone=false,positionMode=false}:{train:Train;trains:Train[];stations:StationCoord[];route:TrainRoute|null;alert:TrafficAlert|null;active:boolean;error:string;fetchedAt:number;fresh:boolean;standalone?:boolean;positionMode?:boolean}){
 const canvas=useRef<HTMLDivElement>(null),markers=useRef<MapMarkers|null>(null),[boardStation,setBoardStation]=useState<StationCoord|null>(null),[map,setMap]=useState<L.Map|null>(null),[follow,setFollow]=useState(true),[view,setView]=useState(0);const settings=useSettings(s=>s.settings),basemap=settings.map.basemap,run=train.serverCode+':'+(train.runId??train.number),favorites=useJourneyLibrary(s=>s.data.favorites);
 const update=useSettings(s=>s.update);const [layersOpen,setLayersOpen]=useState(false),[query,setQuery]=useState('');
 const railError=useRailNetwork(map,settings.map.railwayOverlay,active);
 const openPreview=useCallback((route:SneakPeekRoute)=>{if(map){const text=document.createElement('span');text.textContent=route.name+' · Připravovaná trať · orientační OSM';L.popup().setLatLng(map.getCenter()).setContent(text).openOn(map);}},[map]);
 useSneakPeek(map,settings.map.sneakPeek,active,openPreview);
 useEffect(()=>{if(!canvas.current)return;const m=L.map(canvas.current,{center:[train.lat,train.lon],zoom:12,preferCanvas:true,zoomControl:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false});L.control.zoom({position:'bottomright'}).addTo(m);
 markers.current=new MapMarkers(m,t=>{const n=document.createElement('span');n.textContent='Vlak '+t.number+' · '+(t.speedKmh===null?'rychlost neznámá':Math.round(t.speedKmh)+' km/h');L.popup().setLatLng([t.lat,t.lon]).setContent(n).openOn(m);},s=>setBoardStation(s));
 const change=()=>setView(v=>v+1);m.on('moveend zoomend',change);m.on('dragstart',()=>setFollow(false));let mapAlive=true;const observer=new ResizeObserver(()=>{if(mapAlive)m.invalidateSize({animate:false});});observer.observe(canvas.current);setMap(m);
 return()=>{mapAlive=false;observer.disconnect();m.stop();markers.current?.clear();m.remove();};},[]);
 useEffect(()=>{if(!map)return;const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',className:'map-base map-base-'+basemap,maxZoom:18,keepBuffer:1,updateWhenIdle:true}).addTo(map);tiles.bringToBack();return()=>{tiles.remove();};},[map,basemap]);
 useEffect(()=>{setBoardStation(null);setFollow(true);if(active)map?.setView([train.lat,train.lon],12,{animate:false});},[run]);
 useEffect(()=>{if(active&&fresh&&follow)map?.panTo([train.lat,train.lon],{animate:false});},[map,active,fresh,follow,train.lat,train.lon]);
 useEffect(()=>{if(!active){markers.current?.setActive(false);return;}if(!map)return;map.invalidateSize({animate:false});const sameServer=trains.filter(t=>t.serverCode===train.serverCode);const filtered=filterTrains(sameServer,settings.map.filters,train.serverCode,favorites);const visible=[train,...filtered.filter(t=>t.number!==train.number)];markers.current?.sync(visible,stations,{pcOverlap:positionMode,inlinePeople:positionMode,vehiclePreview:positionMode,train:train.number,station:null,trains:settings.map.showTrains,stations:settings.map.showStations,markerSize:settings.map.markerSize,clustering:positionMode?settings.map.pcOverlapGrouping:settings.map.clustering,fetchedAt,fresh,animate:settings.animations,railGeometry:route?.sections.map(s=>s.coordinates),routeStops:new Set(route?.stops.filter(s=>s.passengerStop).map(s=>s.name)??[])});},[map,train,trains,stations,route,active,follow,view,settings.map,settings.animations,fetchedAt,fresh,favorites,positionMode]);
 const routePaths=useRef<{line:L.Polyline;passed:L.Polyline}[]>([]);
 useEffect(()=>{
  if(!map||!route||!active)return;
  const layers=L.layerGroup().addTo(map);
  routePaths.current=route.sections.map(()=>({
   passed:L.polyline([],{color:PASSED_TRACK_COLOR,weight:positionMode?4:3,interactive:false}).addTo(layers),
   line:L.polyline([],{color:positionMode?REMAINING_TRACK_COLOR:'#168d7d',weight:positionMode?4:3,opacity:positionMode?1:.7,interactive:false}).addTo(layers)
  }));
  return()=>{routePaths.current=[];layers.remove();};
 },[map,route,active,positionMode]);
 useEffect(()=>{
  if(!route||!active)return;
  const progress=fresh?locateRouteProgress(route,train):null;
  route.sections.forEach((section,index)=>{
   const path=routePaths.current[index];if(!path)return;
   const coords=section.coordinates;
   path.passed.setLatLngs(!progress||index>progress.section?[]:index<progress.section?coords:[...coords.slice(0,progress.vertex),progress.point]);
   path.line.setLatLngs(!progress||index>progress.section?coords:index<progress.section?[]:[progress.point,...coords.slice(progress.vertex)]);
  });
 },[map,route,train,active,fresh,positionMode]);

 useTrafficPulse(map,alert,active);
 const search=normName(query);
 const matches=search?[...trains.filter(item=>item.serverCode===train.serverCode&&item.number.includes(search)).slice(0,4)
  .map(item=>({label:'Vlak '+item.number,lat:item.lat,lon:item.lon})),...stations.filter(item=>normName(item.name).includes(search)).slice(0,5)
  .map(item=>({label:item.name,lat:item.lat,lon:item.lon}))]:[];
 return <section className={'onboard-map'+(positionMode?' v2-position-map':'')}>{boardStation&&<StationBoardDialog key={train.serverCode+':'+boardStation.name} station={boardStation} server={train.serverCode} trains={trains} demo={train.serverCode==='demo'} close={()=>setBoardStation(null)} onMap={standalone?undefined:number=>{useSelection.getState().set({mode:'live',server:train.serverCode,train:number});setBoardStation(null);useNavigation.getState().setPage('map');}} onDashboard={number=>{useSelection.getState().set({mode:'live',server:train.serverCode,train:number});setBoardStation(null);}}/>}<header>{positionMode?<div className="v2-position-search"><strong>{train.serverCode.toUpperCase()}</strong><Search size={16}/><input aria-label="Najít vlak nebo stanici v Poloze" placeholder="Vlak nebo stanice…" value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Escape')setQuery('');}}/>{matches.length>0&&<div>{matches.map(item=><button key={item.label+':'+item.lat+':'+item.lon} onClick={()=>{setFollow(false);map?.panTo([item.lat,item.lon],{animate:false});setQuery('');}}>{item.label}</button>)}</div>}</div>:<div><span className="eyebrow">PŘEHLED NA TRATI</span><h3>Okolí tvého vlaku</h3></div>}<button className="secondary-action" onClick={()=>{setFollow(true);map?.setView([train.lat,train.lon],12,{animate:false});}}><LocateFixed size={14}/>{follow?'Sleduji vlak':'Zpět na vlak'}</button><button className="secondary-action" onClick={()=>{setFollow(false);void update({map:{...(positionMode?{pcOverlapGrouping:false}:{clustering:false}),showTrains:true,filters:{...EMPTY_FILTER}}});const all=[train,...trains.filter(t=>t.serverCode===train.serverCode)];map?.fitBounds(L.latLngBounds(all.map(t=>[t.lat,t.lon] as [number,number])),{padding:[50,50],maxZoom:9});}}><Maximize2 size={14}/>Všechny vlaky</button><button className="secondary-action" aria-label="Vrstvy malé mapy" aria-expanded={layersOpen} onClick={()=>setLayersOpen(!layersOpen)}><Layers size={14}/></button>{!standalone&&<button className="secondary-action" onClick={()=>useNavigation.getState().setPage('map')}><Maximize2 size={14}/>Velká mapa</button>}</header>{layersOpen&&<div className="onboard-map-settings"><label><input type="checkbox" checked={positionMode?settings.map.pcOverlapGrouping:settings.map.clustering} onChange={e=>void update({map:positionMode?{pcOverlapGrouping:e.target.checked}:{clustering:e.target.checked}})}/>Seskupování</label><label>Velikost značek<select aria-label="Velikost značek malé mapy" value={settings.map.markerSize} onChange={e=>void update({map:{markerSize:e.target.value as typeof settings.map.markerSize}})}><option value="small">Malé</option><option value="medium">Střední</option><option value="large">Velké</option></select></label></div>}<div ref={canvas} className="onboard-map-canvas" aria-label="Malá mapa sledovaného vlaku"/>{(!fresh||error||railError)&&<p role="status" className="onboard-stale-note">{!fresh?'ZASTARALÉ ÚDAJE · pohyb vlaků pozastaven':error||railError}</p>}{alert&&<p className="map-traffic-note">{alert.text}</p>}<footer>Trasa po kolejích je orientační. Pulz označuje místo provozní informace.</footer></section>;
}
