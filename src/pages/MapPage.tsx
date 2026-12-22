import '../styles/liveMapV2.css';
import '../styles/dispatchBoardV2.css';
import {DispatchBoard} from '@/components/DispatchBoard';
import {DispatchStationDuty} from '@/components/DispatchStationDuty';
import {DispatchRadio} from '@/components/DispatchRadio';
import {useRailNetwork} from '@/hooks/useRailNetwork';
import {dispatcherStatus} from '@/services/mapPresentation';
import {useSneakPeek} from '@/hooks/useSneakPeek';
import {SneakPeekDetail} from '@/components/SneakPeekDetail';
import type {SneakPeekRoute} from '@/types/sneakPeek';
import {useDispatcherState} from '@/stores/dispatcher';
import {useTrafficPulse} from '@/hooks/useTrafficPulse';
import {BookOpen,Star,UserRound} from 'lucide-react';
import {TrainFilters} from '@/components/TrainFilters';
import {useJourneyLibrary} from '@/stores/journeyLibrary';
import {EMPTY_FILTER,filterTrains,type TrainFilter} from '@/services/trainFilters';
import {REMAINING_TRACK_COLOR} from '@/services/pcRouteProgress';
import {useRailRoute} from '@/hooks/useRailRoute';
import {trainCategory,CATEGORIES} from '@/services/trainCategory';
import {useVisualActivity} from '@/hooks/useVisualActivity';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {Search,X,Gauge,LocateFixed,Layers,TrainFront,MapPin,ArrowUpRight,List,SlidersHorizontal,Maximize2,Map as MapIcon} from 'lucide-react';
import {MapMarkers} from '@/components/map/MapMarkers';
import {useServers} from '@/stores/servers';
import {useSettings} from '@/stores/settings';
import {useSelection} from '@/stores/selection';
import {useDriving} from '@/stores/driving';
import {AppDialog} from '@/components/AppDialog';
import {SpawnListDialog} from '@/components/SpawnListDialog';
import {mapPopulation} from '@/services/spawnList';
import {Clock3} from 'lucide-react';
import {mapCabAction,sameServer,type CabSelection} from '@/services/mapCabGuard';
import {useNavigation} from '@/stores/navigation';
import {pickDefaultServer} from '@/services/serverPrefs';
import {normName} from '@/services/onboard';
import {useDemo} from '@/stores/demo';
import type {Train,StationCoord} from '@/types/trains';
const OSM_ATTRIBUTION='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';
const BASES={osm:['https://tile.openstreetmap.org/{z}/{x}/{y}.png',OSM_ATTRIBUTION],'osm-dark':['https://tile.openstreetmap.org/{z}/{x}/{y}.png',OSM_ATTRIBUTION],light:['https://tile.openstreetmap.org/{z}/{x}/{y}.png',OSM_ATTRIBUTION]} as const;
export function MapPage({dispatch=false}:{dispatch?:boolean}){
 const dispatchContext=useNavigation(s=>s.dispatchContext),mapReturn=useNavigation(s=>s.mapReturn),mapServer=useNavigation(s=>s.mapServer),setMapServer=useNavigation(s=>s.setMapServer);
 const mapFocus=useNavigation(s=>s.mapFocus);
 const drive=useDriving(s=>s.data?.interrupted?null:s.data?.drive);
 const [spawnOpen,setSpawnOpen]=useState(false);
 const [cabConfirm,setCabConfirm]=useState<CabSelection|null>(null),ownPending=useRef<string|null>(null);
 const restored=useRef(dispatch?null:mapReturn).current;
 const [dispatchServer,setDispatchServer]=useState(dispatch?dispatchContext?.server:null);
 const [listOpen,setListOpen]=useState(false),[expanded,setExpanded]=useState(restored?.expanded??false);const library=useJourneyLibrary();const [filtersOpen,setFiltersOpen]=useState(false);
 const visual=useVisualActivity(),pageActive=useNavigation(s=>s.page===(dispatch?'dispatch':'map')),mapActive=visual&&pageActive;
 const {snapshot,refresh}=useServers(),settings=useSettings(s=>s.settings),update=useSettings(s=>s.update),selection=useSelection(),demo=useDemo();
 const filter=settings.map.filters,setFilter=(value:TrainFilter)=>void update({map:{filters:value}}),showTrains=settings.map.showTrains,showStations=settings.map.showStations;
 const server=(dispatch?dispatchServer??selection.server:restored?.server&&mapServer==null?restored.server:mapServer??selection.server)??pickDefaultServer((snapshot?.servers??[]).filter(s=>s.active),settings.selectedServer);
 const [trains,setTrains]=useState<Train[]>([]),[stations,setStations]=useState<StationCoord[]>([]),[error,setError]=useState(''),[updated,setUpdated]=useState(0),[feedServer,setFeedServer]=useState<string|null>(null);
 const ownNumber=drive?.number??(selection.mode==='live'?selection.train:null),ownServer=drive?.server??selection.server;
 const [selectedTrain,setSelectedTrain]=useState<string|null>(dispatch||!sameServer(server,ownServer)?null:ownNumber),[selectedStation,setSelectedStation]=useState<StationCoord|null>(dispatch?dispatchContext?.station??null:null);
 const [query,setQuery]=useState(''),[layers,setLayers]=useState(false),[demoOn,setDemoOn]=useState(restored?.demo??false),[view,setView]=useState(0),[now,setNow]=useState(Date.now());
 const [selectedPreview,setSelectedPreview]=useState<SneakPeekRoute|null>(null);
 const ownOnMap=!demoOn&&sameServer(server,ownServer)?ownNumber:null;
 const canvas=useRef<HTMLDivElement>(null),map=useRef<L.Map|null>(null),markers=useRef<MapMarkers|null>(null),fitted=useRef(false),mapLoad=useRef<{server:string|null;demo:boolean;initial:boolean}|null>(null),previewFitTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [trainToReveal,setTrainToReveal]=useState<Train|null>(null),trainDetail=useRef<HTMLElement>(null);
 const openPreview=useCallback((route:SneakPeekRoute)=>{fitted.current=true;setSelectedPreview(route);setSelectedTrain(null);setSelectedStation(null);},[]);
 useEffect(()=>{void refresh(false);const id=setInterval(()=>{if(visual)setNow(Date.now());},1000);return()=>clearInterval(id);},[refresh,visual]);
 useEffect(()=>{
  if(!canvas.current)return;
  const m=L.map(canvas.current,{center:restored?.center??[51.2,19.6],zoom:restored?.zoom??7,preferCanvas:true,zoomControl:false,zoomAnimation:false,...(!dispatch?{zoomSnap:0}:{})});map.current=m;L.control.zoom({position:'bottomleft'}).addTo(m);
  markers.current=new MapMarkers(m,t=>{if(dispatch)setListOpen(false);if(!dispatch){setTrainToReveal(t);void update({map:{followSelected:false}});setSelectedStation(null);}setSelectedTrain(t.number);setSelectedPreview(null);},s=>{setSelectedStation(s);setSelectedTrain(null);setSelectedPreview(null);if(dispatch){fitted.current=true;m.setView([s.lat,s.lon],Math.max(10,m.getZoom()),{animate:false});}});
  let timer:ReturnType<typeof setTimeout>;const change=()=>{clearTimeout(timer);timer=setTimeout(()=>setView(v=>v+1),80);};m.on('zoomend moveend',change);
  let mapAlive=true;const observer=new ResizeObserver(()=>{if(mapAlive)m.invalidateSize({animate:false});});observer.observe(canvas.current);
  return()=>{mapAlive=false;clearTimeout(timer);if(previewFitTimer.current)clearTimeout(previewFitTimer.current);observer.disconnect();m.stop();markers.current?.clear();m.remove();map.current=null;};
 },[]);
 useEffect(()=>{const m=map.current;if(!m)return;const source=BASES[settings.map.basemap];const layer=L.tileLayer(source[0],{attribution:source[1],className:'map-base map-base-'+settings.map.basemap,maxZoom:19,keepBuffer:1,updateWhenIdle:true}).addTo(m);layer.bringToBack();return()=>{layer.remove();};},[settings.map.basemap]);
 const railNetworkError=useRailNetwork(map.current,settings.map.railwayOverlay,mapActive);
 const peek=useSneakPeek(map.current,settings.map.sneakPeek,mapActive,openPreview);
 useEffect(()=>{if(!settings.map.sneakPeek)setSelectedPreview(null);},[settings.map.sneakPeek]);
 const showPreview=(route:SneakPeekRoute)=>{setLayers(false);openPreview(route);if(previewFitTimer.current)clearTimeout(previewFitTimer.current);previewFitTimer.current=setTimeout(()=>{peek.fit(route);previewFitTimer.current=null;},0);};
 const wasMapActive=useRef(mapActive);
 useEffect(()=>{const resumed=mapActive&&!wasMapActive.current;wasMapActive.current=mapActive;if(!resumed||!selectedPreview)return;const timer=setTimeout(()=>peek.fit(selectedPreview),0);return()=>clearTimeout(timer);},[mapActive,selectedPreview,peek.fit]);
 const traffic=useDispatcherState();
 useTrafficPulse(map.current,traffic.server===server?traffic.alert:null,mapActive);
 const detailZoom=map.current?.getZoom()??7;
 useEffect(()=>{const m=map.current;if(!m||!settings.map.railwayOverlay||detailZoom<11)return;const layer=L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png',{subdomains:'abc',attribution:'© OpenRailwayMap (CC-BY-SA)',opacity:.25,className:'railway-detail-gray',maxZoom:19}).addTo(m);return()=>{layer.remove();};},[settings.map.railwayOverlay,detailZoom]);
 useEffect(()=>{
  const previous=mapLoad.current;
  const initial=!previous||previous.initial&&previous.server===server&&previous.demo===demoOn;
  mapLoad.current={server,demo:demoOn,initial};
  const entry=initial&&dispatch&&dispatchContext?.server===server?dispatchContext:null;
  fitted.current=!!entry||initial&&restored?.server===server;
  if(entry)map.current?.setView([entry.station.lat,entry.station.lon],11,{animate:false});
  markers.current?.clear();setTrains([]);setStations([]);setSelectedStation(entry?.station??null);setSelectedPreview(null);setError('');setUpdated(0);setFeedServer(null);if(demoOn||!server)return;
  let alive=true,busy=false;const run=async()=>{if(busy)return;busy=true;try{const [t,s]=await Promise.all([window.simrailHub!.call('trains:list',server),window.simrailHub!.call('stations:list',server)]);if(!alive)return;setFeedServer(server);if(t.ok){setTrains(t.data.trains);setUpdated(t.data.fetchedAt);setError('');}else setError(t.error);if(s.ok){setStations(s.data);if(!s.data.length)setError('API nevrátilo souřadnice stanic.');}else setError(s.error);}catch(e){if(alive)setError((e as Error).message);}finally{busy=false;}};
  void run();const id=setInterval(run,5000);return()=>{alive=false;clearInterval(id);};
 },[server,demoOn]);
 useEffect(()=>{if(!demoOn||selection.mode==='demo')return;const id=setInterval(()=>useDemo.getState().tick(.25),250);return()=>clearInterval(id);},[demoOn,selection.mode]);
 const simulated=useMemo(()=>demoOn?demo.sim.snapshot(demo.t):null,[demoOn,demo.sim,demo.t]);
 const allTrains=simulated?[simulated.train]:trains;
 const visible=useMemo(()=>filterTrains(allTrains,filter,server,library.data.favorites),[allTrains,filter,server,library.data.favorites]),points=simulated?simulated.stations:stations;
 const protectedVisible=useMemo(()=>{
  const shown=new Set(visible.map(t=>t.number));
  return [...visible,...allTrains.filter(t=>!shown.has(t.number)&&(t.number===ownOnMap||t.number===selectedTrain))];
 },[visible,allTrains,ownOnMap,selectedTrain]);
 const fitNetwork=(items:readonly {lat:number;lon:number}[], maxZoom=11)=>{
  const coordinates=items.filter(p=>Number.isFinite(p.lat)&&Math.abs(p.lat)<=85&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&(p.lat!==0||p.lon!==0)).map(p=>L.latLng(p.lat,p.lon));
  if(!coordinates.length||!map.current)return false;
  map.current.fitBounds(L.latLngBounds(coordinates),{paddingTopLeft:[40,64],paddingBottomRight:[40,30],maxZoom,animate:false});return true;
 };
 const fitCurrentNetwork=()=>{const liveStations=points.filter(p=>p.dispatchStatus!=='unknown');return fitNetwork(demoOn?allTrains:liveStations.length>1?liveStations:allTrains.length?allTrains:points);};
 const selected=protectedVisible.find(t=>t.number===selectedTrain)??null;
 const rail=useRailRoute(map.current,server,dispatch?null:selected,demoOn,mapActive,!error&&!!updated&&now-updated<15000);
 const routeStops=useMemo(()=>new Set(rail.show?rail.route?.stops.filter(s=>s.passengerStop).map(s=>s.name)??[]:[]),[rail.route,rail.show]);
 useEffect(()=>{if(dispatch||!ownPending.current||!sameServer(server,ownServer))return;const t=allTrains.find(t=>t.number===ownPending.current);if(t){ownPending.current=null;setSelectedTrain(t.number);setTrainToReveal(t);setSelectedStation(null);}},[dispatch,allTrains,server,ownServer]);
 useEffect(()=>{const m=map.current;if(!m)return;if(!fitted.current&&!selectedPreview&&(demoOn||!!server&&feedServer===server&&allTrains.every(t=>t.serverCode.toLowerCase()===server.toLowerCase()))){if(dispatch&&visible.length){m.fitBounds(L.latLngBounds(visible.map(t=>[t.lat,t.lon] as [number,number])),{padding:[55,55],maxZoom:9});fitted.current=true;}else if(!dispatch){fitted.current=fitCurrentNetwork();}}if(!mapActive){markers.current?.setActive(false);return;}markers.current?.sync(protectedVisible,points,{pcOverlap:true,dispatch,pcNetwork:!dispatch,inlinePeople:true,vehiclePreview:true,ownTrain:ownOnMap,train:selectedTrain,station:selectedStation?.name??null,trains:showTrains,stations:showStations,railGeometry:rail.route?.sections.map(s=>s.coordinates),routeStops,markerSize:!dispatch&&settings.map.markerSize==='medium'&&m.getZoom()>=9?'large':settings.map.markerSize,clustering:settings.map.pcOverlapGrouping,fetchedAt:demoOn?Date.now():updated,fresh:demoOn||(!error&&!!updated&&now-updated<15000),animate:settings.animations});},[dispatch,server,feedServer,visible,protectedVisible,ownOnMap,points,selectedTrain,selectedStation,showTrains,showStations,view,mapActive,routeStops,selectedPreview,settings.map.markerSize,settings.map.pcOverlapGrouping,settings.animations,updated,error,demoOn,!!updated&&now-updated<15000]);
 useEffect(()=>{if(!dispatch&&mapActive&&selected&&settings.map.followSelected)map.current?.panTo([selected.lat,selected.lon],{animate:true,duration:.7});},[selected?.lat,selected?.lon,settings.map.followSelected,mapActive,dispatch]);
 useEffect(()=>{
  const m=map.current,detail=trainDetail.current;
  if(dispatch||!mapActive||!m||!trainToReveal||!detail)return;
  setTrainToReveal(null);
  const target=L.latLng(trainToReveal.lat,trainToReveal.lon);
  const point=m.latLngToContainerPoint(target),canvas=m.getContainer().getBoundingClientRect();
  // The detail covers the right edge of the otherwise unchanged Leaflet viewport.
  const visibleWidth=detail.getBoundingClientRect().left-canvas.left;
  if(!m.getBounds().contains(target)||point.x>=visibleWidth)m.panTo(target,{animate:false});
 },[dispatch,mapActive,trainToReveal]);
 const q=normName(query),matches=q?[...visible.filter(t=>normName(t.number+' '+t.name).includes(q)).slice(0,5).map(t=>({name:'Vlak '+t.number,lat:t.lat,lon:t.lon,train:t,station:null})),...points.filter(s=>normName(s.name).includes(q)).slice(0,5).map(s=>({name:s.name,lat:s.lat,lon:s.lon,train:null,station:s}))]:[];
 const listedTrains=listOpen&&q?visible.filter(t=>normName(t.number+' '+t.name).includes(q)):visible;
 const fitAll=()=>{setSelectedTrain(null);setSelectedStation(null);setListOpen(false);setLayers(false);setSelectedPreview(null);void update({map:{filters:{...EMPTY_FILTER},showTrains:true,followSelected:false}});if(!dispatch){fitted.current=fitNetwork(allTrains)||fitCurrentNetwork()||fitted.current;return;}if(allTrains.length){fitted.current=true;map.current?.fitBounds(L.latLngBounds(allTrains.map(t=>[t.lat,t.lon] as [number,number])),{padding:[65,65],maxZoom:9});}};
 const pickTrain=(t:Train)=>{if(!dispatch){setTrainToReveal(t);void update({map:{followSelected:false}});setSelectedStation(null);}setSelectedTrain(t.number);setSelectedPreview(null);if(dispatch)setListOpen(false);fitted.current=true;
  if(dispatch)map.current?.panTo([t.lat,t.lon],{animate:false});
 };
 const nextStops=selected&&selected.timetableIndex!==null?rail.route?.stops.filter(stop=>stop.passengerStop&&stop.index>=selected.timetableIndex!).slice(0,3)??[]:[];
 const layerOptions=layers?<div className="map-layer-options"><label>Vzhled mapy<select aria-label="Vzhled mapy" value={settings.map.basemap} onChange={e=>void update({map:{basemap:e.target.value as 'osm'|'osm-dark'|'light'}})}><option value="osm-dark">Tmavá přehledná</option><option value="light">Světlá přehledná</option><option value="osm">OpenStreetMap</option></select></label><label>Velikost značek<select aria-label="Velikost mapových značek" value={settings.map.markerSize} onChange={e=>void update({map:{markerSize:e.target.value as 'small'|'medium'|'large'}})}><option value="small">Malé</option><option value="medium">Střední</option><option value="large">Velké</option></select></label><div className="map-class-legend"><strong>Barvy vlaků</strong>{Object.values(CATEGORIES).filter(c=>c.key!=='unknown').map(c=><span key={c.key}><i style={{background:c.color}}/>{c.label}</span>)}</div><label><input type="checkbox" checked={showTrains} onChange={e=>void update({map:{showTrains:e.target.checked}})}/>Vlaky</label><label><input type="checkbox" checked={showStations} onChange={e=>void update({map:{showStations:e.target.checked}})}/>Stanice</label><label><input type="checkbox" checked={settings.map.railwayOverlay} onChange={e=>void update({map:{railwayOverlay:e.target.checked}})}/>Detailní koleje při přiblížení</label>{(peek.routes.length>0||peek.error)&&<div className="peek-layer-option"><label><input type="checkbox" checked={settings.map.sneakPeek} onChange={e=>void update({map:{sneakPeek:e.target.checked}})}/><span>Sneak peek – připravované tratě</span></label>{settings.map.sneakPeek&&<><small>Orientační náhled OSM, oddělený od živého provozu.</small>{peek.loading&&<small role="status">Načítám místní náhled…</small>}{peek.error?<><small role="alert">{peek.error}</small><button onClick={peek.retry}>Zkusit znovu</button></>:peek.routes.map(route=><button key={route.id} className="peek-show-route" onClick={()=>showPreview(route)}>{route.name}<span>Zobrazit trať ↗</span></button>)}</>}</div>}<button onClick={()=>{if(visible.length)map.current?.fitBounds(L.latLngBounds(visible.map(t=>[t.lat,t.lon] as [number,number])),{padding:[50,50],maxZoom:9});}}><LocateFixed size={14}/>Zobrazit celý provoz</button></div>:null;
 const station=selectedStation?points.find(p=>p.name===selectedStation.name)??selectedStation:null;
 const openStation=()=>{
  const m=map.current;
  if(!station||!server||!m||demoOn)return;
  const center=m.unproject(m.getPixelBounds().getCenter());
  useNavigation.getState().openStation(station,{server,center:[center.lat,center.lng],zoom:m.getZoom(),expanded,demo:demoOn});
 };
 const closeDetail=()=>{setSelectedTrain(null);setSelectedStation(null);setSelectedPreview(null);};
 const selectedFavorite=!!server&&!!selected&&library.data.favorites.includes(server+':'+selected.number);
 const population=useMemo(()=>mapPopulation(allTrains,points),[allTrains,points]);
 const age=updated?Math.max(0,Math.floor((now-updated)/1000)):null;
 const stationStatus=station&&!error&&!demoOn&&age!==null&&age<15&&points.includes(station)?dispatcherStatus(station):'unknown';
 const trainList=<aside className="map-train-list" aria-label="Seznam vlaků serveru">
  <header><h2>Vlaky na serveru</h2><span className="map-train-count">{listedTrains.length}</span><button aria-label="Zavřít seznam vlaků" onClick={()=>setListOpen(false)}><X size={19}/></button></header>
  <div className="map-train-list-rows">{listedTrains.map(train=>{
   const category=trainCategory(train);
   return <button key={train.id+':'+train.number} aria-pressed={selectedTrain===train.number} onClick={()=>pickTrain(train)}>
    <strong>{train.number} <span style={{color:category.color}}>{category.label||'Vlak'}</span></strong>
    <span>{train.speedKmh===null?'—':Math.round(train.speedKmh)+' km/h'} · {train.type==='user'?'Hráč':train.type==='bot'?'AI':'Neznámé'}</span>
    <small>{train.startStation??'—'} → {train.endStation??'—'}</small>
   </button>;
  })}{!listedTrains.length&&<p>Žádné vlaky neodpovídají výběru.</p>}</div>
 </aside>;
 useEffect(()=>{if(dispatch||!mapActive||!mapFocus||!sameServer(server,feedServer))return;const t=allTrains.find(t=>t.number===mapFocus);if(t){pickTrain(t);useNavigation.getState().clearMapFocus();}},[dispatch,mapActive,mapFocus,server,feedServer,allTrains]);
 const navigateCab=(target?:CabSelection)=>{if(target)selection.set(target);setCabConfirm(null);useNavigation.getState().setPage('dashboard');};
 const dashboard=(number:string)=>{const target:CabSelection={mode:demoOn?'demo':'live',server,train:number};const result=mapCabAction(selection,target,drive);if(result==='own'){navigateCab({mode:'live',server:drive!.server,train:drive!.number});return;}if(result==='confirm'){setCabConfirm(target);return;}navigateCab(target);};
 const jumpOwn=()=>{if(!ownNumber||!ownServer)return;void update({map:{followSelected:false}});setDemoOn(false);if(!sameServer(server,ownServer)){ownPending.current=ownNumber;setSelectedTrain(null);setMapServer(ownServer);return;}const t=allTrains.find(t=>t.number===ownNumber);if(t&&!demoOn)pickTrain(t);else ownPending.current=ownNumber;};
 const routeStatus=<div className="map-route-status" role="status"><strong>Trasa vlaku {selected?.number}</strong>{rail.loading?<span>Načítám traťový průběh…</span>:rail.error?<><span>{rail.error}</span><button onClick={rail.retry}>Zkusit znovu</button></>:rail.route?.sections.length?<><span>{rail.route.first} → {rail.route.last}</span>{rail.splitKnown?<div className="route-state-legend"><span><i/>Projeté</span><span><i style={{background:REMAINING_TRACK_COLOR}}/>Zbývá</span></div>:<small>Trasa bez dělení · poloha na trase nepotvrzena</small>}<small>Dostupný herní úsek · koleje OSM{rail.route.missingSections?' · neúplná návaznost':''}</small><div><button onClick={()=>rail.setShow(!rail.show)}>{rail.show?'Skrýt trasu':'Zobrazit trasu'}</button><button onClick={rail.fit}>Celý úsek</button></div><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" title="Odvozený průběh po kolejích mezi známými body jízdního řádu. Přesná kolej je orientační.">© OpenStreetMap · ODbL</a></>:<span>Pro tuto jízdu chybí propojená traťová data.</span>}</div>;
 const populationFresh=!!server&&!demoOn&&!error&&age!==null&&age<15&&feedServer===server;
 const mapPanel=<section className="map-display-frame"><div className="live-map map-display"><header className="live-map-toolbar"><div><h1><MapIcon size={22}/>ŽIVÝ PROVOZ</h1><p className={age!==null&&age>15?'stale':''}>{demoOn?'DEMO · simulovaný provoz':visible.length+' vlaků · '+points.length+' stanic · '+(age===null?'čekám na data':age>30?'data zastaralá':'před '+age+' s')}</p></div><select aria-label="Server mapy" value={server??''} onChange={e=>{if(dispatch)setDispatchServer(e.target.value);else setMapServer(e.target.value);setSelectedTrain(null);}}>{(snapshot?.servers??[]).filter(s=>s.active).map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select><div className="map-search-v2"><Search size={17}/><input aria-label="Vyhledat vlak nebo stanici" placeholder="Číslo vlaku nebo stanice…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Vymazat hledání" onClick={()=>setQuery('')}><X size={14}/></button>}{matches.length>0&&<div className="search-results">{matches.map(r=><button key={r.name} onClick={()=>{if(!dispatch&&r.train){pickTrain(r.train);setQuery('');return;}const m=map.current;if(dispatch&&r.station&&m){fitted.current=true;m.setView([r.lat,r.lon],Math.max(10,m.getZoom()),{animate:false});}else m?.panTo([r.lat,r.lon],{animate:false});setSelectedTrain(r.train?.number??null);if(!dispatch||r.station)setSelectedStation(r.station);setSelectedPreview(null);setQuery('');}}>{r.name}</button>)}</div>}</div><div className="map-toolbar-popup"><button className="secondary-action v2-map-toolbar-layers" aria-expanded={layers} aria-controls="map-layers-panel" onClick={()=>{setFiltersOpen(false);setLayers(!layers);}}><Layers size={15}/> Vrstvy</button><div id="map-layers-panel" className="map-toolbar-dropdown" hidden={!layers}>{layerOptions}</div></div><label className="map-demo"><input type="checkbox" checked={demoOn} onChange={e=>{setDemoOn(e.target.checked);if(e.target.checked)demo.setRunning(true);}}/>DEMO</label><div className="map-toolbar-popup"><button className="secondary-action" aria-expanded={filtersOpen} aria-controls="map-filters-panel" onClick={()=>{setLayers(false);setFiltersOpen(!filtersOpen);}}>Filtry ({visible.length}/{allTrains.length})</button><div id="map-filters-panel" className="map-toolbar-dropdown" hidden={!filtersOpen}>{filtersOpen&&<TrainFilters value={filter} onChange={setFilter} count={visible.length} total={allTrains.length}/>}</div></div></header>
 <div className="map-display-summary"><span>{demoOn?"Ukázková data":age===null?"Čekám na data":error||age>=15?"ZASTARALÉ ÚDAJE":"Živá data"}</span>{!dispatch&&!demoOn&&<div className="map-population" aria-label="Obsazenost serveru"><div><small>Hráči v provozu</small><strong>{populationFresh?population.players:'—'}</strong></div><div><small>Vlaky · hráč / AI</small><b>{populationFresh?`${population.drivers} / ${population.ai}`:'—'}</b></div><div><small>Výpravny · hráč / bez hráče</small><b>{populationFresh?`${population.staffed} / ${population.free}`:'—'}</b></div></div>}<span>{settings.map.pcOverlapGrouping?"Seskupování zapnuté":"Seskupování vypnuté"} · {new Date(now).toLocaleTimeString("cs-CZ",{timeZone:"Europe/Prague"})} · čas počítače</span></div>
 <div className={'live-map-workspace'+(!dispatch&&(listOpen||selected||selectedStation||selectedPreview)?' has-detail':'')}><div className="live-map-canvas"><div ref={canvas} className="map-container"/>

 {dispatch&&listOpen&&trainList}
 {(error||railNetworkError||(!demoOn&&updated>0&&now-updated>=15000))&&<div className="map-error" role="status">{error?'ZASTARALÉ ÚDAJE · '+error:railNetworkError||'ZASTARALÉ ÚDAJE · pohyb vlaků pozastaven'}</div>}<div className="map-legend-v2"><TrainFront size={14}/>Vlak <span className="legend-square"/>Stanice <span className="legend-player"/>Hráč{settings.map.sneakPeek&&peek.routes.length>0&&<span className="peek-map-legend"><i/>Připravovaná trať · OSM</span>}</div></div>
 {!dispatch&&(listOpen||selected||selectedStation||selectedPreview)&&<aside ref={trainDetail} className="live-map-detail map-train-sidebar">{!selected&&(selectedStation||selectedPreview)&&<button className="detail-close" aria-label="Zavřít detail" onClick={closeDetail}><X size={17}/></button>}
 {selected?<div className="map-selected-train">
  <header><h2>{trainCategory(selected).label||'Vlak'} {selected.number}</h2>
   <button type="button" aria-label="Oblíbený vybraný vlak" aria-pressed={selectedFavorite} onClick={()=>{if(server)library.toggle(server,selected.number);}}><Star size={17} fill={selectedFavorite?'currentColor':'none'}/></button>
   <button type="button" aria-label="Zavřít detail" onClick={closeDetail}><X size={19}/></button>
  </header>
  {selected.type==='user'?<div className="map-selected-driver">
   <span className="map-driver-portrait"><UserRound size={17} aria-hidden="true"/>{selected.avatarUrl&&<img key={selected.avatarUrl} src={selected.avatarUrl} alt="" onError={event=>{event.currentTarget.hidden=true;}}/>}</span>
   <span>{selected.steamDisplayName?<><strong data-no-translate>{selected.steamDisplayName}</strong> <small>Steam jméno</small></>:'Hráč · nick nedostupný'}</span>
  </div>:<p className="map-selected-driver">{selected.type==='bot'?'Řídí AI':'Řízení neznámé'}</p>}
  <div className="map-selected-journey">
   <div><span>Příští zastávka</span><strong data-no-translate>{nextStops[0]?.name??'—'}</strong></div>
   <div><span>Rychlost</span><strong>{selected.speedKmh===null||!demoOn&&(error||age===null||age>=15)?'—':Math.round(selected.speedKmh)} <small>km/h</small></strong></div>
  </div>
  <p className="map-selected-destination">Cíl <strong data-no-translate>{selected.endStation??'—'}</strong></p>
  <button className="button button-primary" aria-pressed={settings.map.followSelected} onClick={()=>void update({map:{followSelected:!settings.map.followSelected}})}><LocateFixed size={15}/>{settings.map.followSelected?'Uvolnit mapu':'Sledovat vlak'}</button>
  <button className="secondary-action" aria-label="Palubní počítač" onClick={()=>dashboard(selected.number)}><Gauge size={16}/>{drive?'Můj palubní PC':'Palubní počítač'}</button>
  {!demoOn&&routeStatus}
 </div>:
 station&&<div className="map-detail-content map-station-detail">
  <h2 data-no-translate>{station.name}</h2>
  <p>Server <strong>{server?.toUpperCase()??'—'}</strong></p>
  <p><strong>{stationStatus==='occupied'?'Obsazeno':stationStatus==='free'?'Neobsazeno':'Stav neznámý'}</strong></p>
  {stationStatus==='occupied'&&!!station.dispatchers?.length&&<div className="profile-row">{station.dispatchers.map(dispatcher=><a key={dispatcher.steamId} href={'https://steamcommunity.com/profiles/'+dispatcher.steamId} target="_blank" rel="noreferrer">{dispatcher.avatarUrl?<img src={dispatcher.avatarUrl} alt="Steam avatar výpravčího"/>:<UserFallback/>}Steam profil <ArrowUpRight size={13}/></a>)}</div>}
  <button className="button button-primary station-board-open" disabled={!server||demoOn} onClick={openStation}>Otevřít stanici</button>
 </div>}{selectedPreview&&<SneakPeekDetail route={selectedPreview} onFit={()=>peek.fit(selectedPreview)}/>}{listOpen&&trainList}</aside>}</div><footer className="map-display-status"><span>Zobrazené filtry: {visible.length} / {allTrains.length} vlaků · {points.length} stanic</span><span>{dispatch?"Kliknutím na odznak otevřeš seznam vlaků v místě":"Kliknutím na značku otevřeš detail vlaku"}</span></footer></div><span className="map-display-label">DOPRAVNÍ DISPLEJ</span></section>;
 return <div className={"map-display-shell v2-operation-map v2-live-map"+(dispatch?" v2-dispatch-map":" v2-network-map")+(expanded?" map-display-expanded":"")}>
 {dispatch&&<header className="dispatch-station-header">
  <div>
   <button className="secondary-action" onClick={()=>useNavigation.getState().backFromDispatch()}>← Zpět na mapu</button>
   <div className="dispatch-station-title"><h1 data-no-translate>{station?.name??'Výpravní pult'}</h1><span className="dispatch-server-tag">{server?.toUpperCase()??'—'}</span></div>
  </div>
  <div className="dispatch-header-actions">
   <button type="button" className="dispatch-guide-link" onClick={()=>useNavigation.getState().setPage('categories')}><BookOpen size={15}/>Kategorie vlaků</button>
   <DispatchRadio/>
   <DispatchStationDuty station={demoOn?null:station?.name??null} server={server}/>
  </div>
 </header>}
 {spawnOpen&&!dispatch&&server&&!demoOn&&<SpawnListDialog key={server} server={server} now={now} trains={allTrains} liveFresh={populationFresh} close={()=>setSpawnOpen(false)}/>}
 {cabConfirm&&<AppDialog title="Přepnout sledovaný vlak?" close={()=>setCabConfirm(null)}><p>Palubní počítač nyní sleduje jiný vlak. Přepnutím se ukončí jeho dosavadní automatická hlášení.</p><div className="map-cab-confirm"><button className="secondary-action" onClick={()=>navigateCab()}>Ponechat sledovaný vlak</button><button className="primary-action" onClick={()=>navigateCab(cabConfirm)}>Přepnout vlak</button></div></AppDialog>}{dispatch?<div className="dispatch-workspace" data-map-expanded={expanded}>
  <DispatchBoard key={server+':'+station?.name} name={station?.name} server={server} active={mapActive&&!demoOn} trains={!error&&age!==null&&age<15?allTrains:[]} highlight={selectedTrain} onTrain={pickTrain} station={station&&points.includes(station)?station:null} liveAt={updated} motionEnabled={mapActive&&!demoOn&&!error&&age!==null&&age<15&&feedServer===server}/>
  <div className="dispatch-local-map"><div className="dispatch-local-map-header"><h2>Okolí stanice</h2><button className="secondary-action" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Vrátit mapu':'Rozbalit mapu'}</button></div>{mapPanel}</div>
 </div>:mapPanel}<nav className="map-display-controls" aria-label="Ovládání živé mapy"><button onClick={fitAll}><Maximize2/>Všechny vlaky</button><button disabled={!ownNumber||!ownServer} onClick={jumpOwn}><LocateFixed/>Můj vlak</button><button aria-pressed={listOpen} onClick={()=>{if(!listOpen){if(dispatch){setSelectedTrain(null);setSelectedStation(null);setSelectedPreview(null);}setLayers(false);setFiltersOpen(false);}setListOpen(!listOpen);}}><List/>Seznam vlaků</button>{!dispatch&&<button disabled={!server||demoOn} onClick={()=>setSpawnOpen(true)}><Clock3/>Spawn list</button>}<button aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}><Maximize2/>{expanded?'Vrátit rozložení':'Rozbalit mapu'}</button></nav></div>;
}
function UserFallback(){return <MapPin size={24}/>;}
