const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);
const measure = require('./measure');

const password = fs.readFileSync(`${root}/infra/.env`, 'utf8').match(/^SAMPLE_USER_PASSWORD=(.*)$/m)[1].trim();
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081';
const out = path.resolve(process.argv[2] ?? `${root}/docs/design-audit/theme-preview`).replace(/\\/g, '/');
const seed = process.argv[3] ?? '#ffcc00';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1500, height: 900 } });
  await context.addInitScript(
    (value) => {
      if (!localStorage.getItem('fig-appearance')) localStorage.setItem('fig-appearance', value);
    },
    JSON.stringify({ theme: 'coral', style: 'soft', mode: 'light', seed }),
  );
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/login');
  await page.getByLabel('Username').fill('student1');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByTestId('current-user').waitFor({ state: 'attached' });
  await page.goto('/theme-preview');
  await page.locator('.preview-frame').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  const metrics = await page.evaluate(measure);
  await page.evaluate(() => document.querySelector('.topbar').setAttribute('hidden', ''));
  const frames = page.locator('.preview-frame');
  const count = await frames.count();
  for (let i = 0; i < count; i++) {
    const frame = frames.nth(i);
    const name = (await frame.getAttribute('aria-label')).replace(/ · /g, '-');
    await frame.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80, animations: 'disabled' });
  }
  await page.screenshot({ path: `${out}/all.jpg`, type: 'jpeg', quality: 70, fullPage: true, animations: 'disabled' });
  await page.evaluate(() => document.querySelector('.topbar').removeAttribute('hidden'));
  fs.writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 1));
  console.log('frames:', count, 'overflow:', metrics.overflow, 'contrast failures:', metrics.contrast.length);
  console.log(metrics.contrast.slice(0, 30));

  const attributes = () =>
    page.evaluate(() => ['data-theme', 'data-style', 'data-mode'].map((a) => document.documentElement.getAttribute(a)).join(' '));
  const primary = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.locator('.course-list').waitFor();
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/panel-desktop.jpg`, type: 'jpeg', quality: 82 });
  const height = () => page.evaluate(() => document.querySelector('.course-list').getBoundingClientRect().top);
  const before = await height();
  await page.getByRole('radio', { name: 'Violet' }).check();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await page.waitForTimeout(500);
  console.log('layout moved by colour and mode change:', (await height()) - before);
  await page.getByRole('radio', { name: 'Glass' }).check();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/panel-desktop-violet-glass-dark.jpg`, type: 'jpeg', quality: 82 });
  console.log('after choosing:', await attributes());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  console.log('panel closed with Escape:', await page.evaluate(() => !document.querySelector('dialog[open]')));

  let release;
  await page.route('**/assets/*.js', async (route) => {
    await new Promise((resolve) => (release = resolve));
    await route.continue();
  });
  const reload = page.reload();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-theme'));
  console.log('before the app script ran:', await attributes(), 'app mounted:', await page.evaluate(() => !!document.querySelector('.topbar')));
  while (!release) await page.waitForTimeout(50);
  release();
  await reload;
  await page.unroute('**/assets/*.js');
  await page.locator('.course-list').waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/panel-mobile.jpg`, type: 'jpeg', quality: 82 });
  await page.getByRole('radio', { name: 'Coral' }).check();
  await page.getByRole('radio', { name: 'Light' }).check();
  await page.getByRole('radio', { name: 'Soft' }).check();
  await page.getByLabel('Your own colour').evaluate((input) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#00aa88');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(600);
  console.log('custom:', await attributes(), await primary());
  await page.keyboard.press('Escape');
  await page.reload();
  await page.locator('.course-list').waitFor();
  console.log('custom after reload:', await attributes(), await primary());
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/appearance');
  await page.locator('.appearance').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/appearance-page.jpg`, type: 'jpeg', quality: 82, fullPage: true });
  console.log('problems:', problems.length, problems.slice(0, 5));
  await browser.close();
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 900));
  process.exit(1);
});
