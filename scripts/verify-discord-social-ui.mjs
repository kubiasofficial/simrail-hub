
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve,join,dirname } from 'node:path';
const parent=tmpdir(),profile=await mkdtemp(join(parent,'simrail-social-ui-'));
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const out=resolve('.deployment/social-ui');await mkdir(out,{recursive:true});
let app;
try{
 app=await electron.launch({args:['.','--docs-fixtures','--verify-hidden','--size=1440x1000','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));
 await app.evaluate(({ipcMain,clipboard})=>{
  const writes=[];globalThis.testHubIdClipboardWrites=writes;clipboard.writeText=(id)=>{writes.push(id);};
  const self={hubId:'SRH-00000000000000000001',name:'Test strojvedoucí',avatar:null,memberVerifiedAt:Date.now(),communityVisible:true};
  const bob={hubId:'SRH-00000000000000000002',name:'Test přítel',avatar:null};
  const alice={hubId:'SRH-00000000000000000003',name:'Test příchozí žádost',avatar:null};
  const eve={hubId:'SRH-00000000000000000004',name:'Test člen komunity',avatar:null};
  let state={relations:[{...bob,status:'friend'},{...alice,status:'incoming'}],group:null};
  function on(ch,cb){ipcMain.removeHandler(ch);ipcMain.handle(ch,cb);}

  const timeline=Date.now();
  const stamp=mins=>new Date(timeline+mins*60000).toISOString().slice(0,19).replace('T',' ');
  const categories={'1937':'EIJ','9140':'ROJ','744001':'TME','744002':'TKE','115019':'LTE','999999':''};
  const trains=(server)=>Object.keys(categories).map(n=>({number:n,id:'id-'+n,runId:'run-'+n,type:'bot',serverCode:server,name:categories[n]?(categories[n]+' '+n):null,startStation:null,endStation:null,lat:50,lon:20,speedKmh:30,timetableIndex:0,signalSpeedKmh:null,distanceToSignalM:null,inBorderArea:null}));
  const station=[{name:'Centralna TEST',prefix:'C',lat:52,lon:21,pointId:'C',line:1,dispatchStatus:'free'}];
  const pt=(index,name,min)=>({index,name,pointId:name==='Centralna TEST'?'C':null,arrival:stamp(min),departure:stamp(min),isStop:false,stopType:'NoStopOver',line:1,km:null,maxSpeed:null,platform:null,track:null});
  on('trains:spawns',(_,server)=>({ok:true,data:{serverCode:server,serverEpoch:timeline,checkedAt:Date.now(),rows:[]}}));
  on('trains:list',(_,server)=>({ok:true,data:{serverCode:server,fetchedAt:Date.now(),trains:trains(server)}}));
  on('stations:list',()=>({ok:true,data:station}));
  on('trains:detail',(_,server,number)=>{const reverse=['9140','744002','115019'].includes(number),from=reverse?'Jih':'Sever',to=reverse?'Sever':'Jih';return {ok:true,data:{train:trains(server).find(t=>t.number===number),timetable:{trainNumber:number,category:categories[number],runId:'run-'+number,startStation:from,endStation:to,points:[pt(0,from,5),pt(1,'Centralna TEST',reverse?12:10),pt(2,to,20)]},stations:station,serverSod:null,fetchedAt:Date.now(),notes:[]}};});
  on('discord:status',()=>({ok:true,data:{enabled:true,pending:false,connected:true,profile:self,error:null}}));
  on('discord:community',()=>({ok:true,data:[self,bob,alice,eve]}));
  on('discord:social',(_,b)=>{
    if(b.action==='accept')state.relations=state.relations.map(x=>x.hubId===b.hubId?{...x,status:'friend'}:x);
    if(b.action==='request')state.relations.push({...eve,status:'outgoing'});
    if(b.action==='group-create')state.group={id:'a23a9ef8-3d3f-4f89-9ef0-fde951b5ed9a',owner:self,own:true,accepted:true,members:[{...self,accepted:true}],proposal:null};
    if(b.action==='group-invite')state.group.members.push({...bob,accepted:false});
    globalThis.testAcceptGroupInvite=()=>{state.group.members=state.group.members.map(m=>m.hubId===bob.hubId?{...m,accepted:true}:m);};
    if(b.action==='group-plan')state.group.proposal={...b.plan,createdAt:Date.now()};
    return {ok:true,data:state};
  });
 });
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz'});});
 await page.reload();await expect(page.locator('.first-launch-dialog[open]')).toHaveCount(0);
 await page.getByRole('button',{name:'Discord profil'}).click();
 const dialog=page.getByRole('dialog',{name:/Discord/});await expect(dialog).toContainText('Test strojvedoucí');
 await expect(dialog).toContainText('Test člen komunity');
 await dialog.getByRole('button',{name:'Kopírovat Hub ID',exact:true}).first().click();
 await expect(dialog.getByRole('status').filter({hasText:'Hub ID zkopírováno.'})).toBeVisible();
 const member=dialog.locator('.hub-social-person').filter({hasText:'SRH-00000000000000000004'});
 await member.getByRole('button',{name:'Kopírovat Hub ID'}).click();
 await expect(member.getByRole('status')).toHaveText('Hub ID zkopírováno.');
 const invalid=await page.evaluate(()=>window.simrailHub.call('discord:copy-id','invalid'));
 expect(invalid.ok).toBe(false);
 expect(await app.evaluate(()=>globalThis.testHubIdClipboardWrites)).toEqual(['SRH-00000000000000000001','SRH-00000000000000000004']);
 expect(await member.locator('.hub-id-select').evaluate(e=>getComputedStyle(e).userSelect)).toBe('all');
 await dialog.getByRole('button',{name:'Přátelé',exact:false}).click();
 await expect(dialog).toContainText('Test příchozí žádost');
 await dialog.getByRole('button',{name:'Přijmout',exact:true}).click();
 await expect(dialog).toContainText('Moji přátelé (2)');
 await page.screenshot({path:join(out,'pratele.png')});
 await dialog.getByRole('button',{name:'Skupina',exact:true}).click();
 await dialog.getByRole('button',{name:'Vytvořit skupinu'}).click();
 await expect(dialog).toContainText('1/6 aktivně ověřených');
 await dialog.locator('.hub-social-person').filter({hasText:'Test přítel'}).getByRole('button',{name:'Pozvat'}).click();
 await expect(dialog).toContainText('1/6 aktivně ověřených');
 await expect(dialog.locator('.hub-social-person').filter({hasText:'SRH-00000000000000000002'})).toContainText('Čeká na potvrzení');
 // Simulate acceptance in the other user's session without clicking refresh.
 await page.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'}));
 await app.evaluate(()=>globalThis.testAcceptGroupInvite());
 await expect(dialog).toContainText('2/6 aktivně ověřených',{timeout:15000});

 await page.screenshot({path:join(out,'skupina.png')});
 await dialog.getByRole('button',{name:'Najít společnou jízdu'}).click();
 await expect(dialog.getByRole('button',{name:'Najít jízdy'})).toBeVisible();
 await expect(dialog.getByLabel('Server společné jízdy')).toBeVisible();
 const planner=dialog.locator('.shared-ride-planner');
 await planner.getByRole('button',{name:'Pouze osobní'}).click();
 await planner.getByRole('button',{name:'Najít jízdy'}).click();
 await expect(planner.locator('.shared-ride-results')).toContainText('Centralna TEST');
 await expect(planner.locator('.shared-ride-results')).toContainText('1937');await expect(planner.locator('.shared-ride-results')).toContainText('9140');
 await expect(planner.locator('.shared-ride-results')).not.toContainText('744001');await expect(planner.locator('.shared-ride-results')).not.toContainText('115019');
 await planner.screenshot({path:join(out,'jizda-osobni.png')});
 await planner.getByRole('button',{name:'Pouze nákladní'}).click();
 await expect(planner.locator('.shared-ride-results')).toHaveCount(0);
 await planner.getByRole('button',{name:'Najít jízdy'}).click();
 await expect(planner.locator('.shared-ride-results')).toContainText('744001');await expect(planner.locator('.shared-ride-results')).toContainText('744002');
 await expect(planner.locator('.shared-ride-results')).not.toContainText('1937');await expect(planner.locator('.shared-ride-results')).not.toContainText('115019');
 await planner.screenshot({path:join(out,'jizda-nakladni.png')});
 await planner.getByRole('button',{name:'Navrhnout skupině'}).first().click();
 const proposal=dialog.locator('.shared-ride-proposal');await expect(proposal).toContainText('Návrh vedoucího, ne rezervace.');await expect(proposal).toContainText('744001 • 744002');await expect(proposal).toContainText('TME 744001');await expect(proposal).toContainText('TKE 744002');await expect(proposal).toContainText('Průjezd');await proposal.screenshot({path:join(out,'sdileny-navrh.png')});
 await page.screenshot({path:join(out,'jizda.png')});
 expect(errors).toEqual([]);
 console.log('SOCIAL UI OK: fixture simulated Discord profiles; accepted friend, created group, invited friend, opened ride planner; screenshots in '+out);
}finally{
 if(app)await app.close();
 if(resolve(dirname(profile))===resolve(parent)&&profile.includes('simrail-social-ui-'))await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
