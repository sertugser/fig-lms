const path = require('path');
const { pathToFileURL } = require('url');
const root = path.resolve(__dirname, '../../..');
const { chromium } = require(path.join(root, 'frontend/node_modules/playwright'));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const screen of ['dashboard', 'course', 'grading']) {
    for (const variant of ['a', 'b', 'c']) {
      for (const [label, viewport] of [['desktop', { width: 1280, height: 720 }], ['mobile', { width: 390, height: 844 }]]) {
        const page = await browser.newPage({ viewport });
        await page.goto(`${pathToFileURL(path.join(__dirname, 'variants.html'))}#${screen}-${variant}`);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(__dirname, `${screen}-${variant}-${label}.jpg`), type: 'jpeg', quality: 82, fullPage: true });
        await page.close();
      }
    }
  }
  await browser.close();
})();
