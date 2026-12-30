import {_electron as electron,expect} from '@playwright/test';import {mkdtemp,mkdir,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'srh-game-career-ui-')),out=resolve('.deployment/daily-challenges-qa');await mkdir(out,{recursive:true});let app;const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
try{
 const executablePath=process.argv[2];
 app=await electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--docs-fixtures','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 await app.evaluate(({ipcMain})=>{
  const id='76561197960265729';const self={hubId:'SRH-00000000000000000001',name:'TEST strojvedoucí',avatar:null,memberVerifiedAt:Date.now(),communityVisible:true};
  const row={id:'11111111-2222-4333-8444-555555555555',kind:'ride',server:'cz1',target:'41020',started:Date.now()-5700000,ended:Date.now()-2000,state:'pending',observedAt:null};
  const stats={score:123456,distanceMetres:2005600,dispatcherMinutes:135,playMinutes:8435,achievementCount:17,achievementTotal:57,updatedAt:Date.now()-120000};
  globalThis.__careerDiscord=true;globalThis.__legacyRequests=0;
  const daily={day:'2026-12-30',issue:null,goals:[{id:'distance',target:100000,progress:62000,state:'active'},{id:'score',target:2000,progress:2000,state:'completed'},{id:'dispatcher',target:30,progress:0,state:'active'}],badges:[{id:'distance',count:0,lastDay:null},{id:'score',count:2,lastDay:'2026-12-30'},{id:'dispatcher',count:0,lastDay:null}]};
  globalThis.__gameCareer={enabled:true,steamId:id,stats,reason:null,history:[row],notice:row,daily};globalThis.__overlays=[];
  function on(ch,cb){ipcMain.removeHandler(ch);ipcMain.handle(ch,cb);}
  on('discord:status',()=>({ok:true,data:{enabled:true,pending:false,connected:globalThis.__careerDiscord,profile:globalThis.__careerDiscord?self:null,error:null}}));
  on('discord:community',()=>({ok:true,data:[self]}));on('discord:social',()=>({ok:true,data:{relations:[],group:null}}));
  on('account:status',()=>({ok:true,data:{enabled:true,connected:true,pending:false,error:null,profile:{steamId:id,name:'TEST',avatar:null,public:false},totals:{seconds:0,metres:0},history:[],activeTripId:null}}));
  on('career:status',()=>{globalThis.__legacyRequests++;return {ok:true,data:{data:null,notice:null,error:null}};});
  on('game-career:status',()=>({ok:true,data:globalThis.__gameCareer}));
  on('game-career:dismiss',()=>{globalThis.__gameCareer.notice=null;return {ok:true,data:null};});
  on('gameNotice:show',(_e,n)=>{globalThis.__overlays.push(n);return {ok:true,data:true};});
 });
 const page=await app.firstWindow();page.setDefaultTimeout(15000);const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+info.version,'1');localStorage.setItem('simrail:release-seen:test:'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz',announcements:{gameOverlay:true}});});
 await page.reload();
 const info=await page.evaluate(()=>window.simrailHub.getAppInfo());
 expect(await page.evaluate(()=>window.simrailHub.call('admin:access'))).toEqual({ok:true,data:false});expect((await page.evaluate(()=>window.simrailHub.call('admin:downloads'))).ok).toBe(false);
 await expect(page.locator('.daily-home')).toBeVisible();await expect(page.locator('.daily-home')).toContainText('1/3');
 await page.getByRole('button',{name:'Discord profil'}).click();const profileDialog=page.getByRole('dialog',{name:/Discord/});await expect(profileDialog.locator('.daily-badges')).toBeVisible();await expect(profileDialog.locator('.daily-badge-tile[data-earned=true]')).toHaveCount(1);await expect(profileDialog.locator('.daily-badge-tile[data-earned=false]')).toHaveCount(2);await profileDialog.locator('.daily-badges').screenshot({path:join(out,'01-odznaky-profil.png')});await page.keyboard.press('Escape');await expect(profileDialog).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Moje kariéra v SimRailu'})).toBeVisible();
 await page.getByRole('button',{name:'Moje kariéra v SimRailu'}).click();await expect(page.locator('.game-career-page')).toBeVisible();
 await expect(page.locator('.daily-panel')).toBeVisible();await expect(page.locator('.daily-goal[data-state=completed]')).toHaveCount(1);await expect(page.locator('.daily-goal.distance progress')).toHaveJSProperty('value',62000);
 await page.locator('.daily-panel').scrollIntoViewIfNeeded();await page.screenshot({path:join(out,'02-denni-vyzvy.png')});
 await expect(page.locator('.gc-hero')).toContainText(/123\s456/);await expect(page.locator('.gc-achievements')).toContainText('17 / 57');
 await expect(page.locator('.gc-notice')).toContainText('Jízda ukončena');await expect(page.locator('.gc-notice')).toContainText('Obvykle do 60 minut');
 await expect(page.getByRole('button',{name:'Discord profil'})).toHaveAttribute('aria-current','page');
 await expect(page.locator('.v2-main-nav button[aria-current=page]')).toHaveCount(0);
 if(process.env.SRH_QA_NO_SCREENSHOTS!=='1')await page.screenshot({path:join(out,'01-profil-pending.png')});
 await page.getByRole('button',{name:'Zavřít oznámení'}).click();await expect(page.locator('.gc-notice')).toHaveCount(0);
 await app.evaluate(()=>{globalThis.__gameCareer.history[0].state='updated';globalThis.__gameCareer.stats.score=123567;globalThis.__gameCareer.daily.goals[0].progress=100000;globalThis.__gameCareer.daily.goals[0].state='completed';globalThis.__gameCareer.daily.badges[0].count=1;globalThis.__gameCareer.daily.badges[0].lastDay='2026-12-30';});
 await page.locator('.gc-refresh').click();await expect(page.locator('.gc-row')).toContainText('Statistiky aktualizovány');await expect(page.locator('.gc-hero')).toContainText(/123\s567/);await expect(page.locator('.daily-goal[data-state=completed]')).toHaveCount(2);await expect(page.locator('.daily-badge-tile[data-earned=true]')).toHaveCount(2);
 await app.evaluate(()=>{globalThis.__gameCareer.daily.goals[2].progress=30;globalThis.__gameCareer.daily.goals[2].state='completed';globalThis.__gameCareer.daily.badges[2].count=1;globalThis.__gameCareer.daily.badges[2].lastDay='2026-12-30';});await page.locator('.gc-refresh').click();await expect(page.locator('.daily-goal[data-state=completed]')).toHaveCount(3);await page.getByRole('button',{name:'Discord profil'}).click();await expect(profileDialog.locator('.daily-badge-tile[data-earned=true]')).toHaveCount(3);await profileDialog.locator('.daily-badges').screenshot({path:join(out,'03-vsechny-medaile.png')});await page.keyboard.press('Escape');await expect(profileDialog).toHaveCount(0);
 if(process.env.SRH_QA_NO_SCREENSHOTS!=='1')await page.screenshot({path:join(out,'02-profil-updated.png')});
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,640));await page.waitForFunction(()=>innerWidth<=1000);
 await expect(page.locator('.game-career-page')).toBeVisible();expect(await page.locator('.game-career-page').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 expect(await app.evaluate(()=>globalThis.__legacyRequests)).toBe(0);await app.evaluate(()=>{globalThis.__careerDiscord=false;});await page.reload();await expect(page.getByRole('button',{name:'Moje kariéra v SimRailu'})).toBeVisible();await page.getByRole('button',{name:'Moje kariéra v SimRailu'}).click();await expect(page.locator('.game-career-page')).toBeVisible();
 expect(errors).toEqual([]);console.log('GAME CAREER UI OK: real totals layout, profile navigation, pending / updated notice, dismissal, compact layout (isolated fixtures).');
}finally{await app?.close();if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('srh-game-career-ui-'))await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});}
