'use strict';
// Pairing credentials are kept only in the HttpOnly cookie, never in shared URLs.
if(new URLSearchParams(location.search).has('pair'))history.replaceState(null,'','/');
const el=id=>document.getElementById(id),set=(id,value)=>{const n=el(id);if(n.textContent===String(value))return;n.textContent=value;if(['speed','delay','arrival','departure'].includes(id)&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)n.animate?.([{opacity:.5,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],{duration:180});};
const MOBILE_REVISION='2026-12-03.srh-map-1';
let ageAtReceipt=0,receivedAt=0,requestEpoch=0,controller=null,lastResume=-Infinity;
const dataAge=()=>latest?ageAtReceipt+Math.max(0,performance.now()-receivedAt):Infinity;
let latest=null,busy=false,expired=false,networkError=false,tab='overview',map=null,leafletPromise=null,route=null,routeBusy=false,routeFailed=false,following=false;
let nextStopLabel=null;
let routeGeneration=0;
let selectedNumber=null,selectionDetail=null,selectionEpoch=0,selectionBusy=false,selectionAt=-Infinity,selectionReceivedAt=0;
const rows=new Map(),routeLayers=new Map();let routeKey='',routeIndex=null;
const textNode=s=>{const n=document.createElement('span');n.textContent=s;return n;};
function connection(){
 const age=dataAge();
 const state=expired||networkError||age>=30000||latest?.model?.connection==='lost'?'lost':age>=15000||latest?.model?.connection==='stale'?'stale':'live';
 const previousState=document.body.dataset.connection;document.body.dataset.connection=state;if(state!=='live'){mapMarkers?.setActive(false);el('overview').dataset.standing='false';el('overview').dataset.moving='false';set('destination-label','POSLEDNÍ ÚDAJE');el('signal-panel').dataset.signal='unknown';set('signal-state','Zastaralé údaje');}else if(tab==='map-view'&&previousState!==state)drawFleet();
 if(latest&&state!=='live'){set('current','ČEKÁM NA DATA');set('motion-caption','Poslední známá poloha');el('journey-panel').dataset.near='false';}
 el('connection').dataset.state=state;set('connection',expired?'Párování vypršelo':!latest?'Připojuji…':state==='lost'?'Spojení ztraceno':state==='stale'?'Zastaralá data':'Živá data');
 set('age',latest?'Data před '+Math.floor(age/1000)+' s':'Čekám na data');
 if(!expired&&latest&&state!=='live')set('message','Zobrazuji poslední přijatá data. Ověřte připojení a spuštěný launcher.');
 else if(!expired&&latest&&!networkError)set('message','');
}
let mapMarkers=null,fleet=null,fleetAt=0,mapBusy=false,mapError=false,mapController=null,mapEpoch=0,mapAutoFit=true;
const cookieKey=key=>key==='simrail:mobile-map:v2'?'hub_map_ui_v2':'hub_display_theme_v2';
// Non-sensitive preferences use a host cookie too, because the local server port changes on restart.
const saved=(key,fallback)=>{try{const prefix=cookieKey(key)+'=',cookie=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(prefix));return JSON.parse(cookie?decodeURIComponent(cookie.slice(prefix.length)):localStorage.getItem(key))??fallback;}catch{return fallback;}};
const persist=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));document.cookie=cookieKey(key)+'='+encodeURIComponent(JSON.stringify(value))+'; Path=/; SameSite=Lax; Max-Age=7776000';}catch{}};
const mapDefaults={size:'medium',cluster:false,trains:true,stations:true,category:'all',driver:'all'},rawMap=saved('simrail:mobile-map:v2',{}),mapPrefs={...mapDefaults};
for(const key of ['cluster','trains','stations'])if(typeof rawMap[key]==='boolean')mapPrefs[key]=rawMap[key];if(['small','medium','large'].includes(rawMap.size))mapPrefs.size=rawMap.size;if(['all','EIP','EIC','EC','IC','TLK','R','freight','unknown'].includes(rawMap.category))mapPrefs.category=rawMap.category;if(['all','user','bot'].includes(rawMap.driver))mapPrefs.driver=rawMap.driver;
let displayTheme=saved('simrail:mobile-display-theme','dark')==='light'?'light':'dark';document.body.dataset.displayTheme=displayTheme;
el('theme').onclick=()=>{displayTheme=displayTheme==='dark'?'light':'dark';document.body.dataset.displayTheme=displayTheme;persist('simrail:mobile-display-theme',displayTheme);};
function render(){
 const m=latest?.model;if(!m)return;
 const presentation=latest.presentation,category=latest.category,standing=presentation?.motion?.key==='station'&&dataAge()<15000;set('display-route',(m.start||'—')+' → '+(m.end||'—'));set('display-clock',Number.isFinite(latest.serverSod)?new Date(latest.serverSod*1000).toISOString().slice(11,19):'—');set('destination-label',standing?'VE STANICI':'NÁSLEDUJÍCÍ STANICE');el('overview').dataset.standing=String(standing);el('overview').dataset.moving=String(presentation?.motion?.key==='moving');
 set('train','Vlak '+m.trainNumber);set('route',(m.start||'—')+' → '+(m.end||'—'));
 set('category',category?.label||'');el('category').hidden=!category?.label;
 document.documentElement.style.setProperty('--train-color',/^#[a-f0-9]{6}$/i.test(category?.color||'')?category.color:'#54717e');
 set('previous',m.previous||'Začátek trasy');set('current',presentation?.motion?.label||(m.current?'VE STANICI':m.phase==='moving'?'NA TRATI':'POLOHA NEPOTVRZENA'));
 set('motion-caption',m.trainNumber);set('current-station',presentation?.motion?.caption||m.current||'Mezi stanicemi');set('next',(standing?m.current:m.next)||'Další zastávka není známá');
 el('journey-panel').dataset.phase=m.phase;el('journey-panel').dataset.near=String(dataAge()<15000&&m.phase==='moving'&&!!m.next&&m.distanceToFollowingStopM!==null&&m.distanceToFollowingStopM<=1000);
 set('speed',m.speedKmh===null?'—':String(Math.round(m.speedKmh)));
 const d=m.delayMin,observed=m.delayKind==='observed',delay=presentation?.delay;
 set('delay-label',observed?'Zpoždění · odhad':'Zpoždění');set('delay',delay?.label||(observed?(d===0?'Včas':(d>0?'+':'−')+Math.abs(d)+' min'):'Zatím neurčeno'));
 set('delay-note',(delay?.severity==='critical'?'Výrazné zpoždění · ':'')+(delay?.caption||'Čekám na první potvrzený průjezd'));
 el('delay-card').className=delay?.severity==='critical'?'critical':delay?.severity==='early'?'early':observed&&d>0?'late':'';
 const signal=presentation?.signal;el('signal-panel').dataset.signal=signal?.kind||'unknown';set('signal-state',signal?.kind==='stop'?'Stůj':signal?.label||'Návěst neznámá');set('signal-distance',Number.isFinite(signal?.distance)?Math.round(signal.distance)+' m':'—');el('signal-image').setAttribute('aria-label',signal?.kind==='stop'?'Potvrzená návěst Stůj':'Návěstní znak není dostupný');
 set('distance',standing?(m.next?'Následující zastávka: '+m.next:'Konečná stanice'):m.distanceToFollowingStopM===null?'Vzdálenost není dostupná':(m.distanceToFollowingStopM<1000?Math.round(m.distanceToFollowingStopM)+' m':(m.distanceToFollowingStopM/1000).toLocaleString('cs-CZ',{maximumFractionDigits:1,minimumFractionDigits:1})+' km')+' k další zastávce · vzdušně');
 for(const kind of ['arrival','departure']){
  const t=presentation?.times?.[kind],day=t?.dayOffset?(' '+(t.dayOffset>0?'+':'')+t.dayOffset+' den'):'';
  set(kind,(t?.display||'—')+day);set(kind+'-note',!t?.plan?'Údaj chybí':t.estimated?'odhad · plán '+t.plan:'plán');el(kind).parentElement.dataset.estimated=String(!!t?.estimated);
 }
 const identity=latest.app;set('version',identity?'v'+identity.version+(identity.channel==='test'?' · TEST':''):'Starší verze displeje');
 el('version').title=identity?.buildId?'Sestavení '+identity.buildId:'Mobilní rozhraní '+(identity?.mobileRevision||'neurčeno');el('revision-note').hidden=identity?.mobileRevision===MOBILE_REVISION;
 if(tab==='schedule')renderSchedule();if(tab==='map-view')void renderMap();connection();
}
function renderSchedule(){
 const list=el('journey'),visible=latest.model.rows.filter(r=>r.status!=='passed'&&(el('technical').checked||r.passengerStop));const wanted=new Set();
 for(const r of visible){const key=String(r.index);wanted.add(key);let item=rows.get(key);if(!item){item=document.createElement('article');const names=document.createElement('div'),name=document.createElement('strong'),kind=document.createElement('small'),times=document.createElement('div'),plan=document.createElement('strong'),estimate=document.createElement('small');times.className='row-times';estimate.className='row-estimate';names.append(name,kind);times.append(plan,estimate);item.append(names,times);rows.set(key,item);}
 item.className=r.standing||r.status==='target'||(r.passengerStop&&r.name===latest.model.next)?'active':'';
 item.children[0].children[0].textContent=r.name;item.children[0].children[1].textContent=r.passengerStop?'Zastávka pro cestující':r.isStop?'Technický pobyt':r.isStop===false?'Průjezd':'Typ zastavení neznámý';
 item.children[1].children[0].textContent=(r.arrival||'—')+(r.departure&&r.departure!==r.arrival?' / '+r.departure:'');item.children[1].children[1].textContent=r.estimated?'Odhad '+r.estimated:'';
 // Move only when ordering changes; unchanged rows retain their DOM nodes.
 const at=list.children[visible.indexOf(r)];if(at!==item)list.insertBefore(item,at||null);
 }
 for(const [key,item] of rows)if(!wanted.has(key)){item.remove();rows.delete(key);}el('empty-schedule').hidden=visible.length>0;
}
function ensureLeaflet(){
 if(!leafletPromise)leafletPromise=new Promise((resolve,reject)=>{const css=document.createElement('link');css.rel='stylesheet';css.href='/leaflet.css';document.head.append(css);const script=document.createElement('script');script.src='/leaflet.js';script.onload=()=>{const sharedCss=document.createElement('link');sharedCss.rel='stylesheet';sharedCss.href='/map-markers.css?v=20261129-map-1';document.head.append(sharedCss);const shared=document.createElement('script');shared.src='/map-markers.js?v=20261129-map-1';shared.onload=resolve;shared.onerror=()=>{leafletPromise=null;reject(Error('Značky nelze načíst.'));};document.head.append(shared);};script.onerror=()=>{script.remove();css.remove();leafletPromise=null;reject(Error('Mapu nelze načíst.'));};document.head.append(script);});return leafletPromise;
}
async function loadRoute(){
 if(routeBusy||route||routeFailed)return;routeBusy=true;const generation=routeGeneration;
 try{const r=await fetch('/api/route',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();const value=await r.json();if(generation!==routeGeneration)return;route=value;if(tab==='map-view')drawRoute();}
 catch{if(generation!==routeGeneration)return;routeFailed=true;set('map-status','Traťová data nyní nejsou dostupná. Polohu vlaku lze dál sledovat.');}
 finally{if(generation===routeGeneration)routeBusy=false;}
}
function drawRoute(){
 if(!map||tab!=='map-view'||!latest)return;const chosen=selectionDetail?.route||(selectedNumber===latest.train?.number?route:null);if(!selectedNumber||!chosen){nextStopLabel?.remove();nextStopLabel=null;for(const layer of routeLayers.values())layer.remove();routeLayers.clear();routeKey='';return;}const activeRoute=chosen,idx=(fleet?.trains||[]).find(t=>t.number===selectedNumber)?.timetableIndex,key=(activeRoute.runId||activeRoute.trainNumber)+':turquoise';
 if(routeKey===key&&routeIndex===idx)return;routeKey=key;routeIndex=idx;nextStopLabel?.remove();nextStopLabel=null;const nextName=selectionDetail?.next||(selectedNumber===latest.train?.number?latest.model?.next:null),point=chosen.stops.find(s=>s.passengerStop&&s.name===nextName);if(point){const text=document.createElement('span');text.className='mobile-next-stop-label';const title=document.createElement('small');title.textContent='PŘÍŠTÍ ZASTÁVKA';const name=document.createElement('strong');name.textContent=point.name;text.append(title,name);nextStopLabel=L.marker([point.lat,point.lon],{interactive:false,zIndexOffset:1200,icon:L.divIcon({className:'next-stop-label-anchor',html:text,iconSize:[130,40],iconAnchor:[65,55]})}).addTo(map);}
 const wanted=new Set();for(const s of activeRoute.sections){const id=s.fromIndex+':'+s.toIndex;wanted.add(id);let layer=routeLayers.get(id);const passed=Number.isInteger(idx)&&s.toIndex<idx;
 if(!layer){layer=L.polyline(s.coordinates,{interactive:false,weight:4,opacity:.9}).addTo(map);routeLayers.set(id,layer);}
 layer.setStyle({color:passed?'#78858d':'#168d7d',opacity:passed?.5:.95});}
 for(const [id,layer] of routeLayers)if(!wanted.has(id)){layer.remove();routeLayers.delete(id);}
 set('map-status',route.sections.length?'Dostupný herní úsek · orientační vedení po kolejích OSM'+(route.missingSections?' · neúplná návaznost':''):'Pro tento vlak chybí propojená traťová data.');
}
function fleetFresh(){return !!fleet&&!mapError&&!networkError&&dataAge()<15000&&fleet.dataAgeMs+Math.max(0,performance.now()-fleetAt)<15000;}
function visibleFleet(){return (fleet?.trains||[]).filter(t=>(mapPrefs.category==='all'||t.mapCategory===mapPrefs.category)&&(mapPrefs.driver==='all'||t.type===mapPrefs.driver));}
function drawFleet(){
 if(!map||!mapMarkers||!latest||!fleet||tab!=='map-view'||document.hidden){mapMarkers?.setActive(false);return;}
 const trains=visibleFleet(),fresh=fleetFresh(),age=fleet.dataAgeMs+Math.max(0,performance.now()-fleetAt);
 mapMarkers.sync(trains,fleet.stations||latest.stations,{train:selectedNumber,station:null,railGeometry:selectedNumber===latest.model.trainNumber?route?.sections.map(s=>s.coordinates):selectionDetail?.route?.sections.map(s=>s.coordinates),trains:mapPrefs.trains,stations:mapPrefs.stations,markerSize:mapPrefs.size,clustering:mapPrefs.cluster,fetchedAt:Date.now()-age,fresh,animate:fresh});
 set('map-count',trains.length+' / '+fleet.trains.length+' vlaků');set('map-server',fleet.serverCode.toUpperCase());set('map-position-age','Poloha před '+Math.max(0,Math.floor(age/1000))+' s'+(!fresh?' · ZASTARALÁ':''));renderSelection();if(selectedNumber)void loadSelection();if(!fresh)set('map-status','ZASTARALÉ ÚDAJE · pohyb vlaků pozastaven');
}
async function loadFleet(force=false){
 if(tab!=='map-view'||document.hidden||expired||mapBusy&&!force)return;
 if(!force&&!mapError&&fleet&&performance.now()-fleetAt<4500){drawFleet();return;}
 if(force){mapEpoch++;mapController?.abort();}const epoch=++mapEpoch;mapBusy=true;mapController=new AbortController();const c=mapController,started=performance.now(),timer=setTimeout(()=>c.abort(),15000);
 try{const r=await fetch('/api/map',{credentials:'same-origin',cache:'no-store',signal:c.signal});if(epoch!==mapEpoch)return;if(r.status===401){expired=true;throw Error();}if(!r.ok)throw Error();const value=await r.json();if(epoch!==mapEpoch)return;if(!Array.isArray(value.trains))throw Error();fleet={...value,dataAgeMs:Math.max(0,value.dataAgeMs||0)+performance.now()-started};fleetAt=performance.now();mapError=false;if(mapAutoFit){fitFleet();mapAutoFit=false;}drawFleet();}
 catch{if(epoch!==mapEpoch)return;mapError=true;drawFleet();set('map-status','ZASTARALÉ ÚDAJE · mapu se nepodařilo obnovit');}
 finally{clearTimeout(timer);if(epoch===mapEpoch){mapBusy=false;mapController=null;}}
}
function fitFleet(){if(map&&fleet?.trains.length){closeSelection();following=false;el('follow').setAttribute('aria-pressed','false');map.fitBounds(L.latLngBounds(fleet.trains.map(t=>[t.lat,t.lon])),{padding:[45,45],maxZoom:9,animate:false});}}
async function renderMap(){
 try{await ensureLeaflet();if(tab!=='map-view'||!latest)return;const m=latest.model;if(!map){map=L.map('map',{preferCanvas:true,zoomControl:false,zoomAnimation:false,markerZoomAnimation:false}).setView([m.lat,m.lon],11);L.control.zoom({position:'bottomright'}).addTo(map);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · ODbL',maxZoom:18,className:'context-tiles',keepBuffer:1,updateWhenIdle:true}).addTo(map);
 mapMarkers=new window.SimRailMapMarkers(map,t=>selectMapTrain(t),s=>L.popup().setLatLng([s.lat,s.lon]).setContent(textNode(s.name)).openOn(map));map.on('moveend zoomend resize',drawFleet);map.on('dragstart',()=>{following=false;el('follow').setAttribute('aria-pressed','false');el('map-selection-follow').setAttribute('aria-pressed','false');});}
 map.invalidateSize({animate:false});if(following&&!mapAutoFit&&fleetFresh()){const t=(fleet?.trains||[]).find(t=>t.number===(selectedNumber||m.trainNumber));if(t)keepTrainVisible(t,true);}drawFleet();void loadFleet();void loadRoute();drawRoute();
 }catch{set('map-status','Mapu se nepodařilo načíst. Zkuste záložku otevřít znovu.');}
}
for(const [id,key] of [['map-size','size'],['map-cluster','cluster'],['map-trains','trains'],['map-stations','stations'],['map-category','category'],['map-driver','driver']]){const input=el(id);if(input.type==='checkbox')input.checked=mapPrefs[key];else input.value=mapPrefs[key];input.onchange=()=>{mapPrefs[key]=input.type==='checkbox'?input.checked:input.value;persist('simrail:mobile-map:v2',mapPrefs);drawFleet();};}
el('map-all').onclick=()=>{mapPrefs.category='all';mapPrefs.driver='all';mapPrefs.trains=true;el('quick-trains').checked=true;mapPrefs.cluster=false;el('map-cluster').checked=false;el('map-category').value='all';el('map-driver').value='all';el('map-trains').checked=true;persist('simrail:mobile-map:v2',mapPrefs);fitFleet();drawFleet();};
el('map-settings-toggle').onclick=()=>{el('map-settings').hidden=!el('map-settings').hidden;el('map-settings-toggle').setAttribute('aria-expanded',String(!el('map-settings').hidden));map?.invalidateSize({animate:false});};
function switchTab(which){tab=which;document.body.dataset.mapView=String(which==='map-view');if(which!=='map-view'){mapMarkers?.setActive(false);mapEpoch++;mapController?.abort();mapController=null;mapBusy=false;}for(const v of document.querySelectorAll('.view'))v.hidden=v.id!==which;for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===which));render();}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>switchTab(b.dataset.tab);
el('technical').onchange=()=>{if(latest)renderSchedule();};el('follow').onclick=()=>{following=!following;el('follow').setAttribute('aria-pressed',String(following));if(following&&latest){if(!selectedNumber)selectMapTrain(latest.train);following=true;renderSelection();const t=(fleet?.trains||[]).find(t=>t.number===selectedNumber);if(t)keepTrainVisible(t,true);}};el('return').onclick=()=>{if(latest?.train){selectMapTrain(latest.train);map?.setView([latest.model.lat,latest.model.lon],13,{animate:false});keepTrainVisible(latest.train,true);}};el('fit').onclick=()=>{if(route?.sections.length&&map)map.fitBounds(L.latLngBounds(route.sections.flatMap(s=>s.coordinates)),{padding:[25,25],maxZoom:12});else{routeFailed=false;void loadRoute();}};
function cancelRequest(){requestEpoch++;controller?.abort();controller=null;busy=false;el('reconnect').setAttribute('aria-busy','false');}
async function refresh(force=false){
 if(expired||document.hidden||busy&&!force)return;
 if(force)cancelRequest();busy=true;const epoch=++requestEpoch,started=performance.now();controller=new AbortController();const requestController=controller;
 const timeout=setTimeout(()=>requestController.abort(),15000);el('reconnect').setAttribute('aria-busy','true');
 try{
  const res=await fetch('/api/state',{credentials:'same-origin',cache:'no-store',signal:requestController.signal});if(epoch!==requestEpoch)return;
  if(res.status===401){expired=true;set('message','Připojení vypršelo. Načti nový QR kód v launcheru.');return;}if(!res.ok)throw Error();
  const data=await res.json();if(epoch!==requestEpoch)return;
  if(!data.model){networkError=true;set('message','Vlak už není dostupný. Vyber jiný vlak a vytvoř nový QR kód.');return;}
  if(latest?.train?.runId!==data.train?.runId){routeGeneration++;route=null;routeBusy=false;routeFailed=false;routeKey='';routeIndex=null;mapAutoFit=true;fleet=null;mapEpoch++;mapController?.abort();mapBusy=false;mapMarkers?.clear();for(const layer of routeLayers.values())layer.remove();routeLayers.clear();}
  const serverAge=Number.isFinite(data.dataAgeMs)?data.dataAgeMs:Number.isFinite(data.serverNowMs)&&Number.isFinite(data.fetchedAt)?data.serverNowMs-data.fetchedAt:0;
  ageAtReceipt=Math.max(0,serverAge)+Math.max(0,performance.now()-started);receivedAt=performance.now();latest=data;networkError=false;render();
 }catch{if(epoch!==requestEpoch)return;networkError=true;set('message',latest?'Zobrazuji poslední přijatá data. Spojení se obnovuje…':'Ověř stejnou Wi-Fi, spuštěný launcher a přístup přes firewall.');}
 finally{clearTimeout(timeout);if(epoch===requestEpoch){busy=false;controller=null;el('reconnect').setAttribute('aria-busy','false');connection();}}
}
function resume(){
 if(document.hidden||expired)return;const now=performance.now();if(now-lastResume<300)return;lastResume=now;routeFailed=false;void refresh(true);if(tab==='map-view')void loadFleet(true);
}
el('reconnect').onclick=()=>{if(expired){set('message','Otevři v launcheru připojení na mobil a načti nový QR kód.');return;}if(!el('revision-note').hidden){location.reload();return;}routeFailed=false;void refresh(true);};
setInterval(()=>{if(!document.hidden)void refresh();},5000);setInterval(()=>{if(!document.hidden)connection();},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelRequest();mapMarkers?.setActive(false);mapEpoch++;mapController?.abort();mapBusy=false;}else resume();});
window.addEventListener('pageshow',resume);window.addEventListener('focus',resume);window.addEventListener('online',resume);window.addEventListener('pagehide',()=>{cancelRequest();mapMarkers?.setActive(false);mapEpoch++;mapController?.abort();});void refresh();

function keepTrainVisible(t,force=false){
 if(!map)return;const p=map.latLngToContainerPoint([t.lat,t.lon]),size=map.getSize(),bottom=el('map-selection').hidden?55:175;
 if(force||p.x<45||p.x>size.x-45||p.y<95||p.y>size.y-bottom){const center=map.project([t.lat,t.lon],map.getZoom()).add([0,55]);map.panTo(map.unproject(center,map.getZoom()),{animate:false});}
}
function selectMapTrain(t){
 if(!t)return;selectedNumber=t.number;following=false;selectionDetail=null;selectionAt=-Infinity;selectionEpoch++;selectionBusy=false;el('map-selection').hidden=false;document.body.dataset.mapSelected='true';el('follow').setAttribute('aria-pressed','false');renderSelection();keepTrainVisible(t);drawRoute();drawFleet();
}
function closeSelection(){selectedNumber=null;following=false;selectionDetail=null;selectionEpoch++;selectionBusy=false;el('map-selection').hidden=true;document.body.dataset.mapSelected='false';el('follow').setAttribute('aria-pressed','false');drawRoute();}
function renderSelection(){
 if(!selectedNumber)return;const t=(fleet?.trains||[]).find(t=>t.number===selectedNumber);if(!t){set('map-selection-speed','Vlak není v posledních datech');return;}
 set('map-selection-number',t.number);set('map-selection-speed',(t.speedKmh===null?'—':Math.round(t.speedKmh))+' km/h');
 const d=selectionDetail?.runId===t.runId?selectionDetail:null,valid=d&&fleetFresh()&&d.serverNowMs-d.fetchedAt+Math.max(0,performance.now()-selectionReceivedAt)<15000;
 set('map-selection-next',d?.next||'Příští zastávka není dostupná');set('map-selection-distance',valid&&Number.isFinite(d.distanceM)?d.distanceM>=1000?(d.distanceM/1000).toFixed(1)+' km':Math.round(d.distanceM)+' m':'—');
 el('map-selection-follow').setAttribute('aria-pressed',String(following));el('map-selection-follow').textContent=following?'Uvolnit':'Sledovat';
}
async function loadSelection(){
 if(!selectedNumber||selectionBusy||performance.now()-selectionAt<5000||!fleetFresh())return;const number=selectedNumber,epoch=selectionEpoch;selectionBusy=true;selectionAt=performance.now();
 try{const r=await fetch('/api/map-selection?train='+encodeURIComponent(number),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const value=await r.json();if(epoch!==selectionEpoch||number!==selectedNumber)return;selectionDetail=value;selectionReceivedAt=performance.now();renderSelection();drawRoute();}catch{if(epoch===selectionEpoch){selectionDetail=null;renderSelection();}}finally{if(epoch===selectionEpoch)selectionBusy=false;}
}
el('map-selection-close').onclick=()=>{closeSelection();drawFleet();};
el('map-selection-follow').onclick=()=>{following=!following;el('follow').setAttribute('aria-pressed',String(following));renderSelection();const t=(fleet?.trains||[]).find(t=>t.number===selectedNumber);if(following&&t)keepTrainVisible(t,true);};
el('map-search-toggle').onclick=()=>{el('map-search').hidden=!el('map-search').hidden;if(!el('map-search').hidden)el('map-query').focus();};
el('map-search').onsubmit=e=>{e.preventDefault();const q=el('map-query').value.trim().toLocaleLowerCase();const results=el('map-search-results');results.replaceChildren();if(!q)return;for(const t of (fleet?.trains||[]).filter(t=>t.number.includes(q)).slice(0,6)){const b=document.createElement('button');b.type='button';b.textContent='Vlak '+t.number;b.onclick=()=>{selectMapTrain(t);map.setView([t.lat,t.lon],13,{animate:false});keepTrainVisible(t,true);el('map-search').hidden=true;};results.append(b);}for(const st of (fleet?.stations||[]).filter(s=>s.name.toLocaleLowerCase().includes(q)).slice(0,4)){const b=document.createElement('button');b.type='button';b.textContent=st.name;b.onclick=()=>{following=false;el('map-selection-follow').setAttribute('aria-pressed','false');map.setView([st.lat,st.lon],13,{animate:false});el('map-search').hidden=true;};results.append(b);}if(!results.children.length)results.textContent='Žádná shoda v aktuálních datech';};

for(const [quick,original] of [['quick-trains','map-trains'],['quick-stations','map-stations']]){el(quick).checked=el(original).checked;el(quick).onchange=()=>{el(original).checked=el(quick).checked;el(original).dispatchEvent(new Event('change'));};el(original).addEventListener('change',()=>{el(quick).checked=el(original).checked;});}
