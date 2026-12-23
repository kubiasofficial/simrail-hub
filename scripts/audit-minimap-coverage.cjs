/** Read-only live coverage audit. Run after npm run build:main; no Steam profile requests. */
const fs=require('node:fs/promises');
const {resolve,dirname}=require('node:path');
const {parseServers,serversUrl,trainsUrl,stationsUrl}=require('../dist-electron/adapters/simrailApi.js');
const {parseTrains,parseStations}=require('../dist-electron/adapters/trainsApi.js');
const {withStationFallbacks}=require('../dist-electron/services/stationFallbacks.js');
const {MinimapRailNetwork}=require('../dist-electron/services/MinimapRailNetwork.js');
const {minimapFrame}=require('../dist-electron/main/MinimapFeed.js');
const root=resolve(__dirname,'..');
const output=resolve(root,'.deployment/minimap-audit/report.json');
const snapshotArg=process.argv.find(arg=>arg.startsWith('--snapshot='));
async function request(url){const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('HTTP '+response.status);return response.json();}
async function capture(){
 const servers=parseServers(await request(serversUrl()));const results=[];
 for(let i=0;i<servers.length;i+=3){
  await Promise.all(servers.slice(i,i+3).map(async server=>{
   if(!server.active){results.push({code:server.code,active:false});return;}
   try{const [rawT,rawS]=await Promise.all([request(trainsUrl(server.code)),request(stationsUrl(server.code))]);const {trains,skipped}=parseTrains(rawT,server.code);results.push({code:server.code,active:true,skipped,trains:trains.map(({steamId,steamDisplayName,avatarUrl,...t})=>t),stations:parseStations(rawS).map(({name,pointId,line,prefix,lat,lon})=>({name,pointId,line,prefix,lat,lon}))});}
   catch(e){results.push({code:server.code,active:true,error:e.message});}
  }));await new Promise(r=>setTimeout(r,200));
 }
 return {capturedAt:new Date().toISOString(),results};
}
function nearest(network,lat,lon){
 const xScale=111320*Math.cos(lat*Math.PI/180),yScale=111320;const lines=network.nearby(lat-.04,lon-.06,lat+.04,lon+.06);let best=Infinity;
 for(const coords of lines)for(let i=1;i<coords.length;i++){const a=coords[i-1],b=coords[i],x=(a[1]-lon)*xScale,y=(a[0]-lat)*yScale,dx=(b[1]-a[1])*xScale,dy=(b[0]-a[0])*yScale,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(x*dx+y*dy)/den)):0;best=Math.min(best,Math.hypot(x+t*dx,y+t*dy));}
 return Number.isFinite(best)?Math.round(best):null;
}
(async()=>{
 const network=await MinimapRailNetwork.load(resolve(root,'public/data/rail-network-lublin.json'),resolve(root,'public/data/minimap-supplement.json'));
 const snapshot=snapshotArg?JSON.parse(await fs.readFile(resolve(snapshotArg.slice(11)),'utf8')):await capture();
 const at=Date.now(),missing=[],offsets=[],servers=[],errors=[];let totalTrains=0,totalStations=0;
 for(const s of snapshot.results){
  if(!s.active)continue;if(!s.trains){errors.push({server:s.code,error:s.error});continue;}
  const stations=withStationFallbacks(s.stations);const row={server:s.code,trains:s.trains.length,stations:s.stations.length,noRails:0,stationNoRails:0,skipped:s.skipped};
  for(const train of s.trains){
   totalTrains++;const frame=minimapFrame(train,s.trains,stations,null,[],at,0,null,network);
   if(!frame.network||frame.networkStatus!=='ready'){missing.push({server:s.code,train:train.number,lat:train.lat,lon:train.lon});row.noRails++;}
   const metres=nearest(network,train.lat,train.lon);if(metres===null||metres>100)offsets.push({server:s.code,train:train.number,metres});
  }
  for(const station of s.stations){totalStations++;const own={id:'station-test',number:'0',serverCode:s.code,runId:null,type:null,lat:station.lat,lon:station.lon,timetableIndex:null};const frame=minimapFrame(own,[],stations,null,[],at,0,null,network);if(!frame.network||!frame.stations.some(p=>p.text===station.name)){row.stationNoRails++;missing.push({server:s.code,station:station.name});}}
  servers.push(row);console.log(JSON.stringify(row));
 }
 const report={capturedAt:snapshot.capturedAt,servers,totalTrains,totalStations,missing,offsets,errors};await fs.mkdir(dirname(output),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2));console.log(JSON.stringify({totalTrains,totalStations,missing:missing.length,offsets:offsets.length,errors}));if(missing.length||errors.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1});
