import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const profile = await mkdtemp(join(tmpdir(), 'simrail-ui-'));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
let app;
try {
  app = await electron.launch({
    args: ['.', '--docs-fixtures', '--verify-hidden', '--size=1440x1000', '--user-data-dir=' + profile],
    env
  });
  const actualProfile = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(actualProfile).toBe(profile);
  const errors = [];
  app.context().on('weberror', event => errors.push(event.error().message));
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.waitForFunction(() => !!window.simrailHub);
  const guide=page.locator('.first-launch-dialog[open]');
  await expect(guide).toBeVisible();
  await page.getByTestId('first-language').selectOption('en');
  await expect(guide).toContainText('Welcome to SimRail Hub!');
  await page.getByTestId('first-language').selectOption('cs');
  await expect(page.getByTestId('first-server').locator('option[value="cz1" i]')).toHaveCount(1);
  const code=await page.getByTestId('first-server').locator('option[value="cz1" i]').getAttribute('value');
  await page.getByTestId('first-server').selectOption(code);
  await guide.locator('.first-launch-primary').click();
  await expect(guide).toHaveCount(0);
  const firstSettings=await page.evaluate(()=>window.simrailHub.call('settings:get'));
  expect(firstSettings.onboarding.welcomePending).toBe(false);
  expect(firstSettings.selectedServer).toBe(code);
  // Preserve earlier fixture behaviour for map tests.
  await page.evaluate(()=>window.simrailHub.call('settings:update',{selectedServer:null}));

  await page.evaluate(async () => {
    const api = window.simrailHub;
    const diagnostics = await api.call('diag:info');
    if (!diagnostics.fixtures) throw Error('Chybí ukázková data.');
    const info = await api.getAppInfo();
    localStorage.setItem('simrail:release-seen:stable:' + info.version, '1');
    const result = await api.call('settings:update', {
      onboarding: { dismissed: true }, appLanguage: 'cs', appCountry: 'cz'
    });
    if (result.appLanguage !== 'cs') throw Error('Nepodařilo se nastavit češtinu.');
  });
  await page.reload();
  await expect(page.locator('.first-launch-dialog[open]')).toHaveCount(0);
  const navigate = async (name, id) => {
    const nav = page.getByRole('navigation', { name: 'Hlavní navigace' });
    await nav.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.locator('main[data-page="menu"]')).toBeVisible();
    const tile = page.locator('.menu-tile[data-menu-page="' + id + '"]');
    await expect(tile).toContainText(name);
    await tile.click();
    await page.locator('main[data-page="' + id + '"]').waitFor();
  };
  await page.locator('main[data-page="home"]').waitFor();
  await navigate('Servery', 'servers');
  await page.getByRole('heading', { name: 'CZ1', exact: true }).waitFor();
  await navigate('Mapa', 'map');
  await page.locator('.leaflet-container .station-entity').first().waitFor();
  await page.locator('.leaflet-container .train-entity').first().waitFor();
  const network=page.locator('.v2-network-map');
  await expect(network.getByLabel('Obsazenost serveru')).toContainText('3 / 4');
  await expect(network.getByLabel('Obsazenost serveru')).toContainText('3 / 1');
  await network.getByRole('button',{name:'Spawn list',exact:true}).click();
  const spawn=page.getByRole('dialog',{name:/Spawn list/});
  await expect(spawn).toContainText('7711');
  await expect(spawn.locator('tbody')).toContainText('12:45');
  await expect(spawn.locator('tbody')).toContainText(/0[56]:[0-5][0-9]/);
  await spawn.getByRole('button',{name:'Zav\u0159\u00edt dialog'}).click();
  const pick=async(number)=>{
    await network.getByLabel('Vyhledat vlak nebo stanici').fill(number);
    await network.locator('.search-results button').filter({hasText:number}).first().click();
    await expect(network.locator('.map-selected-train h2')).toContainText(number);
  };
  await pick('4421');
  await expect(network.locator('.consist')).toHaveCount(0);
  await network.getByLabel('Palubn\u00ed po\u010d\u00edta\u010d').click();
  await page.locator('main[data-page="dashboard"]').waitFor();
  const selection=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('simrail:selection:v1')||'{}'));
  await expect.poll(selection).toEqual({server:'cz1',train:'4421'});
  await navigate('Mapa','map');
  await network.getByLabel('Server mapy').selectOption('en1');
  await pick('1100');
  await expect.poll(selection).toEqual({server:'cz1',train:'4421'});
  await network.getByLabel('Palubn\u00ed po\u010d\u00edta\u010d').click();
  await page.getByRole('dialog',{name:'P\u0159epnout sledovan\u00fd vlak?'}).waitFor();
  await page.getByRole('button',{name:'Ponechat sledovan\u00fd vlak'}).click();
  await page.locator('main[data-page="dashboard"]').waitFor();
  await expect.poll(selection).toEqual({server:'cz1',train:'4421'});
  const status=await page.evaluate(async()=>window.simrailHub.call('driving:status'));
  expect(status.ok&&status.data.dryRun).toBe(true);
  const started=await page.evaluate(async()=>window.simrailHub.call('driving:start',{nickname:'Izolovany TEST',server:'cz1',number:'4421',runId:'run-4421'}));
  expect(started.ok&&started.data.drive?.number).toBe('4421');
  await page.locator('.driving-global-status').waitFor({state:'attached'});
  await navigate('Mapa','map');
  await network.getByLabel('Server mapy').selectOption('en1');
  await pick('1100');
  await network.getByLabel('Palubn\u00ed po\u010d\u00edta\u010d').click();
  await page.locator('main[data-page="dashboard"]').waitFor();
  await expect.poll(selection).toEqual({server:'cz1',train:'4421'});
  const stillDriving=await page.evaluate(async()=>window.simrailHub.call('driving:status'));
  expect(stillDriving.ok&&stillDriving.data.drive?.id).toBe(started.data.drive.id);
  const ended=await page.evaluate(async(id)=>window.simrailHub.call('driving:end',{id,location:'TEST',note:'',delayMin:null,delayAt:null}),started.data.drive.id);
  expect(ended.ok).toBe(true);
  await navigate('Mapa','map');
  await network.getByRole('button',{name:'M\u016fj vlak',exact:true}).click();
  await expect(network.getByLabel('Server mapy')).toHaveValue('cz1');
  await expect(network.locator('.map-selected-train h2')).toContainText('4421');
  await network.getByLabel('Zav\u0159\u00edt detail').click();
  console.log('CAB GUARD OK (map 2.0.9)');
  await network.getByLabel('Vyhledat vlak nebo stanici').fill('Katowice');
  await network.locator('.search-results button').filter({hasText:'Katowice'}).first().click();
  await expect(network.locator('.map-station-detail')).toContainText('Katowice');
  await network.getByRole('button',{name:'Otev\u0159\u00edt stanici'}).click();
  await page.locator('.dispatch-station-title').waitFor();
  await page.getByRole('button',{name:/Zp\u011bt na mapu/}).click();
  await page.locator('main[data-page="map"]').waitFor();
  await page.reload();
  await page.waitForFunction(()=>!!window.simrailHub);
  await navigate('Domů', 'home');
  expect(errors).toEqual([]);
  console.log('UI OK – Domů, Servery, Mapa, Domů');
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00Z'));
  await page.reload();
  const scene=page.locator('.winter-scene');
  await scene.waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const train=page.locator('.winter-train');
  for(const name of ['ED250','EU07','ET22']){
    await expect(train).toHaveAttribute('data-train',name);
    await train.evaluate(el=>el.getAnimations()[0].finish());
  }
  await expect(train).toHaveAttribute('data-train','ED250');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(scene).toHaveAttribute('data-motion','false');
  const settings=page.getByRole('button',{name:'Nastavení',exact:true});
  await settings.click();
  const toggle=async name=>{
    const checkbox=page.getByRole('checkbox',{name,exact:true});
    const old=await checkbox.isChecked();
    await checkbox.click();
    await expect(checkbox).toBeChecked({checked:!old});
  };
  await toggle('Sněžení');
  await toggle('Projíždějící vlaky');
  await navigate('Domů','home');
  await scene.waitFor();
  await expect(train).toHaveCount(0);
  await expect(page.locator('.winter-snow')).toHaveCount(0);
  await settings.click();
  await toggle('Sváteční motiv');
  await page.getByText('Hlášení a zvuk',{exact:true}).first().click();
  await toggle('Sváteční hlášení');
  await page.reload();
  await page.locator('.v2-home').waitFor();
  await expect(scene).toHaveCount(0);
  const saved=await page.evaluate(()=>window.simrailHub.call('settings:get'));
  expect(saved.announcements.seasonal).toBe(false);
  expect(saved.winter).toEqual({enabled:false,trains:false,snow:false});
  expect(errors).toEqual([]);
  console.log('Winter UI OK');
} finally {
  try {
    await app?.close();
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
