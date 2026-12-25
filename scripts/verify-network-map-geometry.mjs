import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {createServer} from 'node:http';
const bundle=await build({stdin:{contents:"import L from 'leaflet';import {MapMarkers} from './src/components/map/MapMarkers';window.L=L;window.MapMarkers=MapMarkers;",resolveDir:process.cwd()},bundle:true,write:false,format:'iife',tsconfig:'tsconfig.json'});
const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/app.js'?'text/javascript':'text/html');res.end(req.url==='/app.js'?bundle.outputFiles[0].text:'<div id="map" style="width:1200px;height:800px"></div><script src="/app.js"></script>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const checks=await page.evaluate(()=>{
  const checks=[],assert=(ok,message)=>{if(!ok)throw Error(message);checks.push(message);};
  const map=L.map('map',{center:[51.2,19.6],zoom:12,zoomAnimation:false,fadeAnimation:false});
  const markers=new MapMarkers(map,()=>{},()=>{});
  const train=(id,lat,lon,type='bot')=>({id,runId:'run-'+id,serverCode:'cz1',number:id,name:'IC',type,lat,lon,speedKmh:40,timetableIndex:1});
  let trains=[train('101',51.2,19.6,'user'),train('102',51.2,19.6),train('103',51.201,19.62)];
  const stations=[{name:'Station free',lat:51.201,lon:19.61,dispatchStatus:'free',dispatchers:[]},{name:'Station occupied',lat:51.201,lon:19.62,dispatchStatus:'occupied',dispatchers:[{}]}];
  const options={pcNetwork:true,pcOverlap:true,inlinePeople:true,train:'101',ownTrain:'101',station:null,trains:true,stations:true,markerSize:'small',clustering:false,fetchedAt:Date.now(),fresh:true,animate:false};
  const originals=JSON.stringify({trains,stations});
  const entry=id=>[...markers.entries.values()].find(e=>e.train?.number===id);
  function verifyAnchors(){for(const t of trains){const p=entry(t.number)?.marker.getLatLng();if(!p||p.lat!==t.lat||p.lng!==t.lon)throw Error('wrong anchor for '+t.number);}for(const s of stations){const p=markers.entries.get('station:'+s.name)?.marker.getLatLng();if(!p||p.lat!==s.lat||p.lng!==s.lon)throw Error('wrong station anchor '+s.name);}}
  markers.sync(trains,stations,options);verifyAnchors();assert(JSON.stringify({trains,stations})===originals,'Feed coordinates and station records unchanged');
  assert(markers.diagnostics().active===5,'All 3 trains and 2 stations rendered individually');
  assert(!document.querySelector('.cluster-entity'),'No numbered clusters');
  assert(entry('101').root.style.getPropertyValue('--dispatch-train-diameter')==='24px','Main map uses 24px train body');
  assert(entry('101').root.dataset.offset==='false','Selected train stays at its reported position');
  assert(entry('102').root.dataset.offset==='true','Only a visual displacement for overlapping train');
  assert(markers.entries.get('station:Station free').root.style.getPropertyValue('--marker-scale')==='1','Main station rendered at approved scale');
  trains=trains.map(t=>t.number==='101'?{...t,lat:51.2015,lon:19.6003}:t);
  markers.sync(trains,stations,{...options,fetchedAt:Date.now()+1000});verifyAnchors();assert(true,'Next live feed updates exact train coordinates');
  markers.clear();markers.sync(trains,stations,{...options,pcNetwork:false,dispatch:true,fetchedAt:Date.now()+1000});
  verifyAnchors();assert(entry('101').root.style.getPropertyValue('--dispatch-train-diameter')==='18px','Dispatch map retains original marker diameter');
  assert(markers.entries.get('station:Station free').root.style.getPropertyValue('--marker-scale')==='0.82','Dispatch station scale unchanged');
  markers.clear();map.remove();return checks;
 });
 console.log(JSON.stringify(checks,null,2));
}finally{await browser?.close();server.close();}

