import {_electron as electron,expect} from '@playwright/test';import {mkdtemp,mkdir,rm} from 'node:fs/promises';import{tmpdir}from'node:os';import{join,resolve,dirname,basename}from'node:path';
const profile=await mkdtemp(join(tmpdir(),'srh-career-ui-')),out=resolve('.deployment/career-ui');await mkdir(out,{recursive:true});let app;const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
try{
 app=await electron.launch({args:['.','--docs-fixtures','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 await app.evaluate(({ipcMain})=>{
  const self={hubId:'SRH-00000000000000000001',name:'TEST strojvedoucí',avatar:null,memberVerifiedAt:Date.parse('2027-01-03T10:00:00Z'),communityVisible:true};
  const row={id:'11111111-2222-4333-8444-555555555555',kind:'ride',server:'cz1',target:'41020',started:Date.now()-5700000,observedAt:Date.now(),ended:Date.now(),seconds:5700,metres:124000,xp:248,state:'ended',verified:true};
  const duty={...row,id:'22222222-2222-4333-8444-555555555555',kind:'duty',target:'Katowice',seconds:5400,metres:0,xp:90};
  globalThis.__career={linked:true,totals:{xp:1120,rides:5,duties:3,metres:431000,dutySeconds:19800},active:null,history:[row,duty],award:null,achievements:[{id:'100-km',unlockedAt:row.ended,runId:row.id},{id:'first-ride',unlockedAt:row.started,runId:'33333333-2222-4333-8444-555555555555'},{id:'first-duty',unlockedAt:duty.ended,runId:duty.id},{id:'universal',unlockedAt:duty.ended,runId:duty.id}]};globalThis.__careerNotice=null;
  function on(ch,cb){ipcMain.removeHandler(ch);ipcMain.handle(ch,cb)}
  const career=()=>({ok:true,data:{data:globalThis.__career,notice:globalThis.__careerNotice,error:null}});
  on('discord:status',()=>({ok:true,data:{enabled:true,pending:false,connected:true,profile:self,error:null}}));
  on('discord:community',()=>({ok:true,data:[self]}));on('discord:social',()=>({ok:true,data:{relations:[],group:null}}));
  on('career:status',career);on('career:dismiss',()=>{globalThis.__careerNotice=null;return career();});
  globalThis.__showAward=()=>globalThis.__careerNotice=row;globalThis.__careerFixture=row;
 });
 const page=await app.firstWindow();page.setDefaultTimeout(15000);const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz',winter:{enabled:true,snow:true,trains:true}});});
 await page.clock.setFixedTime(new Date('2027-01-03T10:00:00Z'));await page.reload();
 await expect(page.getByRole('button',{name:'Moje kariéra v Hubu'})).toBeVisible();await expect(page.locator('.career-home-badge')).toContainText('Úroveň 3');await page.screenshot({path:join(out,'01-doma.png')});
 await page.getByRole('button',{name:'Moje kariéra v Hubu'}).click();const dialog=page.getByRole('dialog',{name:/Discord/});await expect(dialog.getByLabel('Kariéra Hubu')).toBeVisible();await expect(dialog.getByText('Moje kariéra',{exact:true})).toBeVisible();await expect(dialog.locator('.career-rank')).toContainText(/1.120 XP celkem/);
 await dialog.getByText('Sbírka železničních odznaků').click();await expect(dialog.locator('.achievement-card')).toHaveCount(9);await expect(dialog.locator('.achievement-card[data-locked=false]')).toHaveCount(4);await expect(dialog.locator('.achievement-card[data-locked=true]')).toHaveCount(5);await page.waitForFunction(()=>[...document.querySelectorAll('.achievement-card img')].every(i=>i.complete&&i.naturalWidth>0));await dialog.locator('.achievement-gallery').screenshot({path:join(out,'04-odznaky.png')});await dialog.getByText('Sbírka železničních odznaků').click();await dialog.getByText('Historie kariéry (2)').click();await expect(dialog.locator('.career-history-row')).toHaveCount(2);await page.screenshot({path:join(out,'02-profil.png')});
 await dialog.getByRole('button',{name:'Zavřít dialog'}).click();
 await app.evaluate(()=>globalThis.__showAward());const award=page.getByRole('dialog',{name:'Jízda ukončena'});await expect(award).toBeVisible({timeout:10000});await expect(award.locator('.career-award-xp')).toHaveText('+248 XP');await expect(award.getByLabel('Nové odznaky')).toContainText('Sto kilometrů');await expect(award.getByLabel('Nové odznaky').locator('img')).toHaveCount(1);await page.waitForTimeout(700);await page.screenshot({path:join(out,'03-odmena.png')});await award.getByRole('button',{name:'Pokračovat',exact:true}).click();await expect(award).toHaveCount(0);
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,640));await page.waitForFunction(()=>innerWidth<=1000);
 await expect(page.getByRole('button',{name:'Moje kariéra v Hubu'})).toBeVisible();
 const bounds=await page.evaluate(()=>{const home=document.querySelector('.v2-home'),links=home.querySelector('.v2-home-links'),foot=home.querySelector('.v2-home-footer');return {width:home.scrollWidth<=home.clientWidth,vertical:links.getBoundingClientRect().bottom<=foot.getBoundingClientRect().top};});expect(bounds.width).toBe(true);expect(bounds.vertical).toBe(true);
 expect(errors).toEqual([]);console.log('CAREER UI OK: level, Home badge, profile history, award, compact layout.');
}finally{await app?.close();if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith("srh-career-ui-"))await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});}
