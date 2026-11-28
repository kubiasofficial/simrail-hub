import {execFile as execFileCb} from 'node:child_process';
import {promisify} from 'node:util';
const execFile=promisify(execFileCb);
﻿import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
const mode=process.argv[2]??'before',dir='.deployment/map-journey-085';
await mkdir(dir,{recursive:true});
const entry=`import L from 'leaflet';import {MapMarkers} from './src/components/map/MapMarkers';window.L=L;window.MapMarkers=MapMarkers;`;
const bundled=await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',tsconfig:'tsconfig.json',plugins:mode==='before'?[{name:'original-baseline',setup(b){b.onLoad({filter:/MapMarkers\.ts$/},async()=>({contents:(await execFile('git',['show','main:src/components/map/MapMarkers.ts'])).stdout,loader:'ts'}));}}]:[]});
const styleFiles=(await (await import('node:fs/promises')).readdir('src/styles')).filter(n=>n!=='index.css'&&(mode!=='before'||n!=='mapJourney085.css'));
const css=(await Promise.all(['node_modules/leaflet/dist/leaflet.css',...styleFiles.map(n=>'src/styles/'+n)].map(async p=>mode==='before'&&p.startsWith('src/')?(await execFile('git',['show','main:'+p])).stdout:await readFile(p,'utf8')))).join('\n');

const server=createServer((req,res)=>{if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundled.outputFiles[0].text);}else{res.setHeader('Content-Type','text/html');res.end(`<style>${css}</style><div id="map" style="width:1280px;height:800px;background:#17232b"></div><script src="/bundle.js"></script>`);}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const browser=await chromium.launch({channel:'msedge',headless:true});
try{const page=await browser.newPage({viewport:{width:1280,height:850}});await page.goto(`http://127.0.0.1:${server.address().port}`);const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
const system=await browser.newBrowserCDPSession();const processesBefore=(await system.send('SystemInfo.getProcessInfo')).processInfo;const started=performance.now();
const result=await page.evaluate(async()=>{
const map=L.map('map',{center:[51.2,19.6],zoom:12,zoomAnimation:false,fadeAnimation:false});
const markers=new MapMarkers(map,()=>{},()=>{});
let trains=Array.from({length:200},(_,i)=>({id:String(i),runId:'run'+i,serverCode:'cz1',number:String(16000+i),name:i%2?'TLK':'IC',type:i%3?'bot':'user',lat:51.16+(i%20)*.004,lon:19.49+Math.floor(i/20)*.018,speedKmh:65,timetableIndex:1,signalSpeedKmh:null,distanceToSignalM:null,startStation:null,endStation:null,inBorderArea:false}));
const stations=Array.from({length:100},(_,i)=>({name:'Stanice '+i,prefix:null,lat:51.161+(i%20)*.004,lon:19.495+Math.floor(i/20)*.035,dispatchers:[]}));
const options={train:null,station:null,trains:true,stations:true,clustering:false,fetchedAt:Date.now(),fresh:true};
markers.sync(trains,stations,options);const nodes=[...document.querySelectorAll('.train-body')],samples=[],frames=[];let running=true,last=performance.now();const frame=t=>{frames.push(t-last);last=t;if(running)requestAnimationFrame(frame);};requestAnimationFrame(frame);
for(let j=0;j<40;j++){trains=trains.map(t=>({...t,lat:t.lat+.00005,lon:t.lon+.00005}));const start=performance.now();markers.sync(trains,stations,{...options,fetchedAt:Date.now()+j*100});samples.push(performance.now()-start);await new Promise(r=>setTimeout(r,50));}
const sorted=samples.toSorted((a,b)=>a-b);const diag=markers.diagnostics(),reuse=nodes.filter(n=>n.isConnected).length;
map.setZoom(9);markers.sync(trains,stations,{...options,clustering:true});const clustered=document.querySelectorAll('.cluster-entity').length;markers.sync(trains,stations,{...options,clustering:false});const noClusters=document.querySelectorAll('.cluster-entity').length;
await new Promise(r=>setTimeout(r,100));running=false;markers.clear();map.remove();
return {scenario:'200 trains + 100 stations; 40 position updates; 1280x800; no map tile requests',syncMeanMs:samples.reduce((a,b)=>a+b,0)/samples.length,syncP95Ms:sorted[Math.floor(sorted.length*.95)],syncMaxMs:Math.max(...samples),frameMeanMs:frames.reduce((a,b)=>a+b,0)/frames.length,frameP95Ms:frames.toSorted((a,b)=>a-b)[Math.floor(frames.length*.95)],originalBodyCount:nodes.length,retainedTrainBodies:reuse,diagnostics:diag,clustered,noClusters};
});const elapsed=(performance.now()-started)/1000,processesAfter=(await system.send('SystemInfo.getProcessInfo')).processInfo;result.cpuOneCorePercent=processesAfter.reduce((sum,p)=>sum+Math.max(0,p.cpuTime-(processesBefore.find(v=>v.id===p.id)?.cpuTime??p.cpuTime)),0)/elapsed*100;const ids=processesAfter.map(p=>p.id).filter(Number.isSafeInteger).join(',');const ram=await execFile('powershell',['-NoProfile','-Command',`(Get-Process -Id ${ids} -ErrorAction SilentlyContinue | Measure-Object -Property WorkingSet64 -Sum).Sum`]);result.browserWorkingSetMiB=Number(ram.stdout.trim())/1048576;result.elapsedSeconds=elapsed;const metrics=await cdp.send('Performance.getMetrics');result.browserMetrics=Object.fromEntries(metrics.metrics.filter(m=>['TaskDuration','JSHeapUsedSize','Nodes','LayoutCount'].includes(m.name)).map(m=>[m.name,m.value]));result.at=new Date().toISOString();result.mode=mode;await writeFile(`${dir}/performance-${mode}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}finally{await browser.close();server.close();}
