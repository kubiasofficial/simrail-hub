
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, mkdir } from 'node:fs/promises';import { tmpdir } from 'node:os';import {join} from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'simrail-map-live-')),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const out='.deployment/henry-classic-map-verification';await mkdir(out,{recursive:true});
let app;
try{
 app=await electron.launch({args:['.','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 const page=await app.firstWindow();page.setDefaultTimeout(45000);const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));
 await page.waitForFunction(()=>!!window.simrailHub);
 await page.evaluate(async()=>{const api=window.simrailHub;const i=await api.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+i.version,'1');await api.call('settings:update',{onboarding:{dismissed:true},appLanguage:'cs',appCountry:'cz',announcements:{auto:false},shareLauncherPresence:false});});
 await page.reload();await page.locator('main[data-page="home"]').waitFor();await page.getByRole('navigation',{name:'Hlavní navigace'}).getByRole('button',{name:'Mapa',exact:true}).click();
 await page.locator('main[data-page="map"]').waitFor();const net=page.locator('.v2-network-map');
 await expect(net.getByLabel('Server mapy')).toBeVisible();
 await net.getByLabel('Server mapy').selectOption('cz1');
 await net.locator('.train-entity').first().waitFor();
 const summary=await page.evaluate(async()=>{const r=await window.simrailHub.call('trains:list','cz1'),s=await window.simrailHub.call('stations:list','cz1');return {count:r.ok?r.data.trains.length:0,stationCount:s.ok?s.data.length:0,freight:r.ok?r.data.trains.find(x=>x.vehicles?.length>5)?.number:null,first:r.ok?r.data.trains[0]?.number:null}});
 expect(summary.count).toBeGreaterThan(0);
 await page.waitForTimeout(1000);
 await page.screenshot({path:out+'/overview.png'});
 const metrics=()=>page.evaluate(()=>({density:document.querySelector('.v2-network-map')?.getAttribute('data-density'),individual:document.querySelectorAll('.v2-network-map .train-entity').length,clusters:document.querySelectorAll('.v2-network-map .cluster-entity').length,labels:[...document.querySelectorAll('.v2-network-map .train-number')].filter(e=>e.getClientRects().length).length,arrows:[...document.querySelectorAll('.v2-network-map .train-direction')].filter(e=>e.getClientRects().length&&!e.hidden).length}));
 const overview=await metrics();console.log('CZ1 live',summary,'overview',overview);expect(overview.clusters).toBe(0);expect(overview.individual).toBeGreaterThan(0);
 const number=summary.freight||summary.first;
 await net.getByLabel('Vyhledat vlak nebo stanici').fill(number);
 await net.locator('.search-results button').filter({hasText:number}).first().click();
 await expect(net.locator('.map-selected-train')).toBeVisible();await page.waitForTimeout(2500);await page.screenshot({path:out+'/selected.png'});const selectedMetrics=await metrics();console.log('selected',selectedMetrics);expect(selectedMetrics.clusters).toBe(0);
 await net.getByRole('button',{name:'Sledovat vlak',exact:true}).click();await page.waitForTimeout(1500);await page.screenshot({path:out+'/detail.png'});const detail=await metrics();console.log('detail',detail);expect(detail.clusters).toBe(0);
 await page.setViewportSize({width:1150,height:720});await page.waitForTimeout(700);await page.screenshot({path:out+'/small.png'});
 console.log('UI errors',errors);expect(errors).toEqual([]);
} finally {await app?.close()}
