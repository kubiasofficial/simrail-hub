import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, mkdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, dirname, basename } from 'node:path';
const version=JSON.parse(await readFile('package.json','utf8')).version;
const [major,minor,patch]=version.split('.').map(Number);const nextVersion=`${major}.${minor}.${patch+1}`;
const parent=await realpath(tmpdir());const profile=await mkdtemp(join(parent,'simrail-update-art-'));
const out=resolve('.deployment/update-art-qa'); await mkdir(out,{recursive:true});
const env={...process.env}; delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:resolve('node_modules/electron/dist/electron.exe'),args:['.','--docs-fixtures','--verify-hidden','--size=1280x800','--user-data-dir='+profile],env});
try {
 expect(await app.evaluate(({app})=>app.getPath('userData'))).toBe(profile);
 await app.evaluate(({ipcMain},version)=>{
  globalThis.artUpdate={status:'current',message:'TEST'};globalThis.artInstallCalls=0;
  for(const name of ['app:info','update:status','update:auto-check','update:install']) ipcMain.removeHandler(name);
  ipcMain.handle('app:info',()=>({version,channel:'stable',buildId:'update-art-test',platform:'win32',electron:process.versions.electron}));
  ipcMain.handle('update:status',()=>globalThis.artUpdate);ipcMain.handle('update:auto-check',()=>globalThis.artUpdate);
  ipcMain.handle('update:install',()=>{globalThis.artInstallCalls++;return true;});
 },version);
 const p=await app.firstWindow();p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.waitForFunction(()=>!!window.simrailHub);
 await p.evaluate(async(version)=>{localStorage.setItem('simrail:release-seen:stable:'+version,'1');await window.simrailHub.call('settings:update',{onboarding:{dismissed:true,welcomePending:false},appLanguage:'cs',appCountry:'cz',animations:false});},version);
 await p.reload();await p.emulateMedia({reducedMotion:'reduce'});
 const dialog=p.locator('.release-dialog[open]'); const results=[];
 async function measure(kind,width,height){
  await app.evaluate(({BrowserWindow},s)=>BrowserWindow.getAllWindows()[0].setSize(...s),[width,height]);
  await p.waitForFunction(([w,h])=>Math.abs(innerWidth-w)<=1&&Math.abs(innerHeight-h)<=1,[width,height]);
  await p.waitForFunction(()=>document.querySelector('.release-dialog-art img')?.naturalWidth>0);
  const m=await dialog.evaluate(d=>{const art=d.querySelector('.release-dialog-art'),img=art.querySelector('img'),close=art.querySelector('button');const a=art.getBoundingClientRect(),i=img.getBoundingClientRect(),c=close.getBoundingClientRect();return {width:a.width,height:a.height,imgWidth:i.width,imgHeight:i.height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,fit:getComputedStyle(img).objectFit,position:getComputedStyle(img).objectPosition,imageLeft:i.left-a.left,imageRight:a.right-i.right,closeRight:a.right-c.right,overflow:d.scrollWidth-d.clientWidth,appWidth:innerWidth,appHeight:innerHeight};});
  expect(Math.abs(m.imgWidth-m.width)).toBeLessThan(1.1);expect(Math.abs(m.imageLeft)).toBeLessThan(1.1);expect(Math.abs(m.imageRight)).toBeLessThan(1.1);expect(m.closeRight).toBeGreaterThan(0);expect(m.closeRight).toBeLessThan(20);expect(m.overflow).toBeLessThanOrEqual(1);
  if(kind==='ready'){expect(m.fit).toBe('cover');expect(m.position).toBe('50% 50%');expect(Math.abs(m.imgHeight-m.height)).toBeLessThan(1.1);if(height<=850)expect(m.height).toBeLessThanOrEqual(331);}
  else expect(Math.abs(m.imgHeight-m.imgWidth*m.naturalHeight/m.naturalWidth)).toBeLessThan(1.1);
  if(width===1280)await dialog.screenshot({path:join(out,kind+'.png')});
  results.push({kind,...m});
 }
 await app.evaluate((_,version)=>{globalThis.artUpdate={status:'ready',version,percent:100,message:'TEST'};},nextVersion);
 await dialog.waitFor();await expect(dialog).toContainText('VERZE '+nextVersion);
 for(const [w,h] of [[1280,800],[1000,640],[1440,1000]])await measure('ready',w,h);
 await dialog.getByRole('button',{name:'Pozd\u011bji',exact:true}).click();await dialog.waitFor({state:'detached'});
 await app.evaluate(()=>{globalThis.artUpdate={status:'current',message:'TEST'};});
 await p.evaluate(version=>localStorage.removeItem('simrail:release-seen:stable:'+version),version);await p.reload();await dialog.waitFor();await expect(dialog).toContainText('VERZE '+version);
 for(const [w,h] of [[1280,800],[1000,640],[1440,1000]])await measure('banner',w,h);
 await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});expect(await app.evaluate(()=>globalThis.artInstallCalls)).toBe(0);expect(errors).toEqual([]);
 console.log(JSON.stringify({passed:true,results},null,2));
} finally {await app.close();const target=await realpath(profile);if(dirname(target)===parent&&basename(target).startsWith('simrail-update-art-')) await rm(target,{recursive:true,force:true});}
