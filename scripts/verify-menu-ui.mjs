import {_electron as electron,expect} from '@playwright/test';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
const parent=resolve(tmpdir()),profile=await mkdtemp(join(parent,'simrail-menu-test-'));
const out=resolve('.deployment/menu-ui');await mkdir(out,{recursive:true});
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
let app;
try{
 const executablePath=process.argv[2];
 app=await electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--docs-fixtures','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 const page=await app.firstWindow();page.setDefaultTimeout(20000);
 const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));
 await page.waitForFunction(()=>!!window.simrailHub);
 const info=await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:'+info.channel+':'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz',announcements:{auto:false}});return info;});
 expect(info.channel).toBe('test');
 await page.reload();
 const main=page.locator('main[data-page]');
 const menu=page.locator('.v2-main-nav').getByRole('button',{name:'Menu',exact:true});
 await expect(main).toHaveAttribute('data-page','home');
 await expect(menu).toBeVisible();
 await expect(page.locator('.v2-main-nav button')).toHaveCount(1);
 await expect(page.locator('.v2-more')).toHaveCount(0);
 await menu.click();await expect(main).toHaveAttribute('data-page','menu');
 await expect(menu).toHaveAttribute('aria-current','page');
 const cards=page.locator('.menu-tile');await expect(cards).toHaveCount(9);
 const order=['home','servers','map','dashboard','dispatch','history','categories','dlc','mods'];
 expect(await cards.evaluateAll(els=>els.map(x=>x.dataset.menuPage))).toEqual(order);
 const view=await page.locator('.v2-menu-page').evaluate(element=>{const style=getComputedStyle(element,'::before');const grid=element.querySelector('.v2-server-grid');return {background:style.backgroundImage,cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length,noOverflow:element.scrollWidth<=element.clientWidth};});
 expect(view.background).toMatch(/v2-train/);expect(view.cols).toBe(3);expect(view.noOverflow).toBe(true);
 await page.screenshot({path:join(out,'01-menu.png')});
 for(const id of order){
   const tile=page.locator('.menu-tile[data-menu-page="'+id+'"]');
   await tile.focus();await tile.press('Enter');
   await expect(main).toHaveAttribute('data-page',id);
   await expect(menu).not.toHaveAttribute('aria-current','page');
   await menu.click();await expect(main).toHaveAttribute('data-page','menu');
 }
 await page.getByRole('button',{name:'Nastavení',exact:true}).click();await expect(main).toHaveAttribute('data-page','settings');
 await menu.click();
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,640));
 await page.waitForFunction(()=>innerWidth<=1000);
 expect(await page.locator('.v2-menu-page').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect(await page.locator('.v2-window-controls').evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
 await page.screenshot({path:join(out,'02-menu-compact.png')});
 expect(errors).toEqual([]);
 console.log('MENU TEST OK: 9 destinations via keyboard, Home initial, Settings independent, real CSS photograph, titlebar and compact layout.');
}finally{
 if(app)await app.close();
 if(resolve(dirname(profile))===parent&&profile.includes('simrail-menu-test-'))await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
}
