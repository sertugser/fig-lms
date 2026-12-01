const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);

const password = fs.readFileSync(`${root}/infra/.env`, 'utf8').match(/^SAMPLE_USER_PASSWORD=(.*)$/m)[1].trim();
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081';
const out = `${root}/docs/design-audit/video`;
fs.mkdirSync(out, { recursive: true });

async function addAssignment(name, days) {
  const day = 86400000;
  const response = await fetch(`${base}/api/assignment/courses/CS101/assignments`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`teacher1:${password}`).toString('base64'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      intro: '',
      allowSubmissionsFrom: new Date(Date.now() - day).toISOString(),
      dueDate: new Date(Date.now() + days * day).toISOString(),
      cutoffDate: null,
      onlineTextEnabled: false,
      fileEnabled: true,
      maxFiles: 1,
      maxBytes: 0,
      submissionDrafts: false,
      requireStatement: false,
      maxGrade: 100,
      gradePass: 50,
      reopenMethod: 'MANUAL',
      maxAttempts: 1,
    }),
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
}

const shots = [
  { file: 'computer-16inch-4k', url: '/courses/CS101', ready: '.next-up', context: { viewport: { width: 1440, height: 930 }, deviceScaleFactor: 8 / 3 } },
  { file: 'phone-4k', url: '/', ready: 'a.course-link', phone: true, context: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3840 / 852, isMobile: true, hasTouch: true } },
];

(async () => {
  await addAssignment('Assignment 2: Recursion', 6);
  await addAssignment('Assignment 3: Reading notes', 20);
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const shot of shots) {
    const context = await browser.newContext({ baseURL: base, locale: 'en-GB', reducedMotion: 'reduce', ...shot.context });
    const page = await context.newPage();
    await page.goto('/login');
    await page.getByLabel('Username').fill('student1');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.locator('a.course-link').first().waitFor();
    await page.goto(shot.url);
    await page.locator(shot.ready).first().waitFor();
    await page.waitForLoadState('networkidle');
    if (shot.phone)
      await page.evaluate(() => {
        document.querySelector('.topbar-inner').style.paddingTop = '62px';
        document.querySelector('.mainnav').style.bottom = '30px';
      });
    await page.evaluate(() => document.activeElement?.blur());
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${shot.file}.png`, animations: 'disabled', caret: 'hide' });
    console.log('saved', shot.file);
    await context.close();
  }
  const context = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 600 } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Username').fill('student1');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.locator('a.course-link').first().waitFor();
  await page.goto('/courses/CS101');
  await page.locator('.next-up').waitFor();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const before = await page.evaluate(() => scrollY);
  await page.getByRole('link', { name: 'Assignment 1', exact: true }).click();
  await page.locator('.now-big').waitFor();
  console.log('scroll before a link', before, 'on the next page', await page.evaluate(() => scrollY));
  await browser.close();
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 600));
  process.exit(1);
});
