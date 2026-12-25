
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp,mkdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve,dirname,join } from 'node:path';
const parent=resolve(tmpdir()),profile=await mkdtemp(join(parent,'simrail-home-facelift-'));
const out=resolve('.deployment/home-facelift');await mkdir(out,{recursive:true});
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
let app;
try{
 app=await electron.launch({args:['.','--docs-fixtures','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 await app.evaluate(({ipcMain})=>{
  const self={hubId:'SRH-00000000000000000001',name:'Test strojvedoucí',avatar:null,memberVerifiedAt:Date.now(),communityVisible:true};
  globalThis.__homeSignedIn=true;const status=()=>({ok:true,data:{enabled:true,pending:false,connected:globalThis.__homeSignedIn,profile:globalThis.__homeSignedIn?{...self,memberVerifiedAt:Date.parse('2027-01-03T00:00:00Z')}:null,error:null}});
  function on(ch,cb){ipcMain.removeHandler(ch);ipcMain.handle(ch,cb);}
  on('discord:status',status);
  on('discord:community',()=>({ok:true,data:[self]}));
  on('discord:social',()=>({ok:true,data:{relations:[],group:null}}));
 });
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));
 await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz',winter:{enabled:true,snow:true,trains:true}});});
 await page.addInitScript(()=>{let seed=123456;let first=true;Math.random=()=>{if(first){first=false;return .99;}seed=seed*16807%2147483647;return seed/2147483647;};localStorage.setItem('simrail:home-background:last-v1','evening');});
 async function show(at,name){
   await page.clock.setFixedTime(new Date(at));await page.reload();
   await expect(page.locator('.first-launch-dialog[open]')).toHaveCount(0);
   await expect(page.locator('.v2-home')).toBeVisible();
   await expect(page.locator('.v2-home-welcome')).toContainText('Test strojvedoucí');
   await expect(page.locator('.v2-home .v2-action-primary')).toBeVisible();
   await expect(page.locator('.v2-home .v2-action').last()).toContainText('Zkontrolovat aktualizace');
   const b=await page.evaluate(()=>{const home=document.querySelector('.v2-home'),content=home.querySelector('.v2-home-content'),title=home.querySelector('h1'),welcome=home.querySelector('.v2-home-welcome'),actions=home.querySelector('.v2-home-actions'),links=home.querySelector('.v2-home-links'),footer=home.querySelector('.v2-home-footer'),r=x=>x.getBoundingClientRect();return {left:r(content).left,top:r(content).top,bottom:r(content).bottom,footerTop:r(footer).top,order:r(title).bottom<=r(welcome).top&&r(welcome).bottom<=r(actions).top&&r(actions).bottom<=r(links).top,noOverflow:home.scrollWidth<=home.clientWidth};});
   expect(b.order).toBe(true);expect(b.noOverflow).toBe(true);expect(b.bottom).toBeLessThan(b.footerTop);
   console.log(name,b);
   if(name)await page.waitForTimeout(650);if(name)await page.screenshot({path:join(out,name+'.png')});
 }
 await show('2027-01-03T10:00:00Z','01-bezny');
 await expect(page.locator('.winter-scene,.new-year-scene')).toHaveCount(0);
 const homeLinks=page.getByRole('navigation',{name:'Komunitní funkce'});
 await homeLinks.getByRole('button',{name:'Přátelé',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:/Discord/});await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Přátelé',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:'Zavřít dialog'}).click();
 await homeLinks.getByRole('button',{name:'Společná jízda',exact:true}).click();
 dialog=page.getByRole('dialog',{name:/Discord/});await expect(dialog.getByRole('button',{name:'Společná jízda',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:'Zavřít dialog'}).click();
 await homeLinks.getByRole('button',{name:'Komunita',exact:true}).click();
 dialog=page.getByRole('dialog',{name:/Discord/});await expect(dialog.getByRole('button',{name:'Komunita',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:'Zavřít dialog'}).click();
 await show('2026-12-25T10:00:00Z','02-vanoce');
 await expect(page.locator('.winter-tree,.winter-lights')).toHaveCount(2);
 await expect(page.locator('.new-year-scene')).toHaveCount(0);
 await show('2026-12-27T10:00:00Z','03-silvestr');
 await expect(page.locator('.new-year-count')).toBeVisible();
 await expect(page.locator('.new-year-old')).toHaveText('6');await expect(page.locator('.new-year-next')).toHaveText('7');
 await page.locator('.new-year-flip span').evaluateAll(elements=>{for(const element of elements)for(const a of element.getAnimations()){a.pause();a.currentTime=4000;}});
 await page.screenshot({path:join(out,'03-silvestr.png')});
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,640));
 await page.waitForFunction(()=>innerWidth<=1000);
 await show('2026-12-27T10:00:00Z','04-kompakt');
 const overlap=await page.evaluate(()=>{const a=document.querySelector('.new-year-count').getBoundingClientRect(),b=document.querySelector('.v2-home-content').getBoundingClientRect();return a.top<b.bottom&&a.bottom>b.top&&a.right>b.left&&a.left<b.right;});
 expect(overlap).toBe(false);
 expect(await page.evaluate(()=>document.querySelector('.v2-window-controls').getBoundingClientRect().right<=innerWidth+1)).toBe(true);
 expect(await page.evaluate(()=>document.querySelector('.v2-home-footer').getBoundingClientRect().bottom<=innerHeight+1)).toBe(true);
 await app.evaluate(()=>{globalThis.__homeSignedIn=false;});await page.reload();
 await expect(page.locator('.v2-home-welcome')).toHaveCount(0);
 await page.getByRole('navigation',{name:'Komunitní funkce'}).getByRole('button',{name:'Přátelé',exact:true}).click();
 await expect(page.getByRole('dialog',{name:/Discord/}).getByRole('button',{name:'Přihlásit přes Discord'})).toBeVisible();
 expect(errors).toEqual([]);console.log('HOME FACELIFT OK: three themes, signed-in avatar, exact shortcut tabs, compact layout, no renderer errors.');
}finally{
 if(app)await app.close();
 if(resolve(dirname(profile))===parent&&profile.includes('simrail-home-facelift-'))await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
}
