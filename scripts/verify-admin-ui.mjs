import {_electron as electron,expect} from '@playwright/test';import {mkdtemp,mkdir,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'srh-admin-ui-')),out=resolve('.deployment/admin-ui');await mkdir(out,{recursive:true});let app;const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
try{
 const executablePath=process.argv[2];app=await electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--docs-fixtures','--verify-hidden','--size=1440x900','--user-data-dir='+profile],env});
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 await app.evaluate(({ipcMain})=>{
  const self={hubId:'SRH-00000000000000000001',name:'TEST správce',avatar:null,memberVerifiedAt:Date.now(),communityVisible:true};globalThis.__adminAllowed=false;
  function on(ch,cb){ipcMain.removeHandler(ch);ipcMain.handle(ch,cb);}
  on('discord:status',()=>({ok:true,data:{enabled:true,pending:false,connected:true,profile:self,error:null}}));on('discord:community',()=>({ok:true,data:[self]}));on('discord:social',()=>({ok:true,data:{relations:[],group:null}}));
  on('admin:access',()=>({ok:true,data:globalThis.__adminAllowed}));on('admin:downloads',()=>globalThis.__adminAllowed?{ok:true,data:{data:{releases:[{tag:'v2.3.0',setup:23,portable:16,publishedAt:'2026-12-25T18:00:00Z',prerelease:false}],setup:23,portable:16,updatedAt:Date.now(),complete:true},error:null,retryAt:Date.now()+600000}}:{ok:false,error:'Administrator access required'});
 });
 const page=await app.firstWindow();page.setDefaultTimeout(15000);const errors=[];app.context().on('weberror',e=>errors.push(e.error().message));
 await page.waitForFunction(()=>!!window.simrailHub);await page.evaluate(async()=>{const info=await window.simrailHub.getAppInfo();localStorage.setItem('simrail:release-seen:stable:'+info.version,'1');localStorage.setItem('simrail:release-seen:test:'+info.version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz'});});await page.reload();
 await page.getByRole('button',{name:'Discord profil'}).click();await expect(page.getByRole('button',{name:'Správce',exact:true})).toHaveCount(0);await app.evaluate(()=>{globalThis.__adminAllowed=true;});
 // Close by Escape, reopen so the privileged access check reruns.
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Discord profil'}).click();await expect(page.getByRole('button',{name:'Správce',exact:true})).toBeVisible();await page.getByRole('button',{name:'Správce',exact:true}).click();
 await expect(page.locator('.admin-total')).toContainText('39');await expect(page.locator('.admin-table')).toContainText('v2.3.0');await expect(page.locator('.admin-source')).toContainText('Nejedná se o unikátní hráče');
 if(process.env.SRH_QA_NO_SCREENSHOTS!=='1')await page.screenshot({path:join(out,'01-admin.png')});
 await app.evaluate(()=>{globalThis.__adminAllowed=false;});await page.getByRole('button',{name:'Obnovit',exact:true}).click();await expect(page.locator('.admin-empty')).toContainText('Přístup je pouze pro správce');await expect(page.locator('.admin-total')).toHaveCount(0);
 expect(errors).toEqual([]);console.log('ADMIN UI OK: denied entry, authorized dashboard, refresh revocation (isolated fixtures).');
}finally{await app?.close();if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('srh-admin-ui-'))await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});}
