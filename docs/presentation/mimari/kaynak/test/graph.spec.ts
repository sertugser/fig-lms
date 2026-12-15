import { test, expect, Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FINAL = path.resolve(__dirname, '..', '..', '..', 'final');
const PAGE = pathToFileURL(path.join(FINAL, 'mimari-3-backend-graf.html')).href;
const GRAPH = JSON.parse(readFileSync(path.resolve(__dirname, '..', 'v3', 'graph.json'), 'utf-8'));

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(PAGE);
  await page.waitForFunction(() => (window as any).__graph);
  return errors;
}

test('genel görünüm: sayılar graph.json ile aynı, hata yok', async ({ page }) => {
  const errors = await open(page);
  const rows = page.locator('.stats tbody tr');
  await expect(rows.nth(0)).toContainText(String(GRAPH.moodle.stats.nodes));
  await expect(rows.nth(0)).toContainText(String(GRAPH.fig.stats.nodes));
  await expect(rows.nth(1)).toContainText(String(GRAPH.moodle.stats.edges));
  await expect(rows.nth(1)).toContainText(String(GRAPH.fig.stats.edges));
  expect(errors).toEqual([]);
});

test('ekran seçilince akışta olmayan düğümler soluyor', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ders sayfası' }).click();
  await expect(page.locator('#panel-body h2')).toHaveText('Ders sayfası');
  const outside = GRAPH.fig.nodes.find((n: any) => !n.flows.includes('course')).id;
  const inside = GRAPH.fig.nodes.find((n: any) => n.flows.includes('course')).id;
  await page.waitForTimeout(800);
  expect(await page.evaluate((id) => (window as any).__graph.opacity('f', id), outside)).toBeLessThan(0.3);
  expect(await page.evaluate((id) => (window as any).__graph.opacity('f', id), inside)).toBeGreaterThan(0.9);
});

test('düğüme tıklayınca kullandıkları; Esc geri götürür', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ders sayfası' }).click();
  await page.locator('.chip', { hasText: 'CourseController' }).click();
  await expect(page.locator('#panel-body')).toContainText('Kullandıkları');
  await expect(page.locator('#panel-body')).toContainText('CourseService');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel-body h2')).toHaveText('Ders sayfası');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel-body h2')).toHaveText('Katmanlı backend grafı');
});

test('sayfa menüsündeki bağlantılar var olan dosyalara gidiyor', async ({ page }) => {
  await open(page);
  for (const href of await page.locator('.pages a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
    expect(existsSync(path.join(FINAL, href!)), href!).toBe(true);
  }
});

test.describe('1280×720 projektör', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  for (const flow of [null, 'course', 'login']) {
    test(`etiketler üst üste binmiyor (${flow ?? 'hepsi'})`, async ({ page }) => {
      await open(page);
      await page.evaluate((f) => (window as any).__graph.setFlow(f), flow);
      await page.waitForTimeout(700);
      const boxes = await page.locator('.node-label:not(.hide)').evaluateAll((els) =>
        els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })));
      expect(boxes.length).toBeGreaterThan(3);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          expect(a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1, `${i}/${j}`).toBe(false);
        }
    });
  }
});
