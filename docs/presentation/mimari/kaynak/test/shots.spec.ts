// Slide images for docs/presentation/final/img (run: npx playwright test test/shots.spec.ts)
import { test, expect, Page } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FINAL = path.resolve(__dirname, '..', '..', '..', 'final');
const IMG = path.join(FINAL, 'img');
const url = (f: string) => pathToFileURL(path.join(FINAL, f)).href;
test.use({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 } });

async function shoot(page: Page, file: string, setup?: () => Promise<void>) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url(file));
  await page.waitForTimeout(1500);
  if (setup) await setup();
  return errors;
}
async function hide(page: Page, selectors: string) {
  await page.evaluate((sel) => document.querySelectorAll<HTMLElement>(sel).forEach((e) => { e.style.visibility = 'hidden'; }), selectors);
  await page.waitForTimeout(300);
}
async function stageShot(page: Page, file: string) {
  const box = await page.locator('#stage').boundingBox();
  await page.screenshot({ path: path.join(IMG, file), clip: box! });
}

test('şehir', async ({ page }) => {
  const errors = await shoot(page, 'mimari-2-kod-sehri.html');
  await page.waitForTimeout(1000);
  await hide(page, '.overlay-title, .overlay-help, .stage-legend');
  await stageShot(page, 'sehir.png');
  expect(errors).toEqual([]);
});

test('backend grafı', async ({ page }) => {
  const errors = await shoot(page, 'mimari-3-backend-graf.html');
  await hide(page, '.overlay-title, .overlay-help');
  await stageShot(page, 'graf.png');
  expect(errors).toEqual([]);
});
