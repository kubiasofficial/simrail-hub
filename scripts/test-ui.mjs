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
  const navigate = async (name, id) => {
    await page.getByRole('navigation', { name: 'Hlavní navigace' }).getByRole('button', { name, exact: true }).click();
    await page.locator('main[data-page="' + id + '"]').waitFor();
  };
  await page.locator('main[data-page="home"]').waitFor();
  await navigate('Servery', 'servers');
  await page.getByRole('heading', { name: 'CZ1', exact: true }).waitFor();
  await navigate('Mapa', 'map');
  await page.locator('.leaflet-container .station-entity').first().waitFor();
  await page.locator('.leaflet-container .train-entity').first().waitFor();
  await navigate('Domů', 'home');
  expect(errors).toEqual([]);
  console.log('UI OK – Domů, Servery, Mapa, Domů');
} finally {
  try {
    await app?.close();
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
