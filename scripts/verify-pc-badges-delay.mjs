import {_electron as electron} from '@playwright/test';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='.deployment/pc-badges-delay';
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:resolve('node_modules/electron/dist/electron.exe'),args:['.','--docs-fixtures','--verify-hidden','--size=1900x1040','--user-data-dir='+resolve('.test-user-badges-delay-'+Date.now())],env});
const checks={},errors=[];
try{
 const page=await app.firstWindow();
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(22000);
 await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{
  await window.simrailHub.call('settings:update',{appLanguage:'cs',sidebarCollapsed:false,onboarding:{dismissed:true},announcements:{auto:false},dispatcher:{enabled:false},map:{pcOverlapGrouping:true,followSelected:false,showTrains:true,showStations:true,basemap:'osm-dark',filters:{category:'all',driver:'all',origin:'',destination:'',favoritesOnly:false}}});
  localStorage.setItem('simrail:selection:v1',JSON.stringify({server:'cz1',train:'4421'}));
 });
 await page.reload();
 const base=await page.evaluate(()=>window.simrailHub.call('trains:detail','cz1','4421'));
 assert.ok(base.ok);
 await app.evaluate(({ipcMain},base)=>{
  const stop={name:'Trzebinia',prefix:'Tr',lat:50.1600,lon:19.4650};
  const points=['Katowice','Przejazd A','Przejazd B','Przejazd C','Trzebinia','Kraków Główny'].map((name,index)=>({
   name,index,pointId:'qa-'+index,line:133,arrival:['12:23:00','12:23:30','12:23:47','12:24:04','12:24:09','13:00:00'][index],
   departure:['12:23:10','12:23:30','12:23:47','12:24:04','12:29:00','13:01:00'][index],
   stopType:[0,4,5].includes(index)?'CommercialStop':'NoStopOver',isStop:[0,4,5].includes(index)
  }));
  global.delayQa={index:1,sod:12*3600+25*60+10,standing:false,at:Date.now()};
  ipcMain.removeHandler('trains:detail');
  ipcMain.handle('trains:detail',()=>{
   const q=global.delayQa;
   const train={...base.train,vehicles:['EP07-135'],lat:stop.lat,lon:stop.lon-(q.standing?0:.004),speedKmh:q.standing?0:35,timetableIndex:q.index};
   return {ok:true,data:{...base,train,timetable:{...base.timetable,points},stations:[stop],serverSod:q.sod,fetchedAt:q.at}};
  });
 },base.data);
 await page.reload();
 await page.getByRole('button',{name:'Palubní počítač',exact:true}).click();
 const value=page.locator('.instrument-delay-value'),focused=page.locator('.instrument-time[data-focus=true] dt');
 await value.getByText('Zpoždění neznámé',{exact:true}).or(page.getByText('Zpoždění neznámé',{exact:true})).first().waitFor();
 await page.screenshot({path:dir+'/04-nezname-zpozdeni.png'});
 checks.unknown=true;
 const set=async(index,sod,standing=false)=>app.evaluate((_electron,state)=>{global.delayQa={...state,at:Date.now()};},{index,sod:12*3600+sod,standing});
 for(const [index,sod,seconds] of [[2,25*60+15,105],[3,25*60+20,93],[4,25*60+25,81]]){
  await set(index,sod);
  const label='+1 min '+(seconds-60)+' s';
  await page.getByText(label,{exact:true}).waitFor({timeout:7500});
 }
 assert.equal(await focused.textContent(),'PŘÍJEZD');
 assert.equal(await page.locator('.instrument-delay-trend').textContent(),'stahuješ 24 s');
 await page.waitForTimeout(600);
 await page.screenshot({path:dir+'/02-palubak-jizda.png'});
 checks.arrivalAndTrend=true;
 await set(4,25*60+30,true);
 await page.locator('.instrument-bezel[data-motion="station"]').waitFor();
 assert.equal(await focused.textContent(),'ODJEZD');
 assert.equal(await page.locator('.instrument-delay-trend').count(),0);
 await page.getByText('Odhad odjezdu',{exact:true}).waitFor();
 await set(4,25*60+35,true);
 await page.getByText('Potvrzený příjezd · podle polohy',{exact:true}).waitFor();
 assert.equal(await value.textContent(),'+1 min 21 s');
 assert.equal(await page.locator('.instrument-delay-trend').count(),0);
 await page.waitForTimeout(500);
 await page.screenshot({path:dir+'/03-palubak-pobyt.png'});
 checks.departureResetAndConfirmedArrival=true;
 assert.deepEqual(errors,[]);
}catch(error){
 const page=await app.firstWindow();
 console.log(await page.locator('.instrument-metrics').allTextContents());
 await page.screenshot({path:dir+'/diagnostika.png'});
 throw error;
}finally{
 await writeFile(dir+'/onboard-verification.json',JSON.stringify({fixture:true,checks,errors},null,2));
 await app.close();
}
