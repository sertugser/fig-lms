const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);

const password = fs.readFileSync(`${root}/infra/.env`, 'utf8').match(/^SAMPLE_USER_PASSWORD=(.*)$/m)[1].trim();
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081';
const out = `${root}/docs/design-audit/video-screens`;
fs.mkdirSync(out, { recursive: true });

const laptop = { viewport: { width: 1260, height: 818 }, deviceScaleFactor: 2.4 };
const phone = { viewport: { width: 393, height: 793 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const shots = [
  { name: 'laptop-1-my-courses', user: 'student1', url: '/', ready: '.course-list', ...laptop },
  { name: 'laptop-2-course', user: 'student1', url: '/courses/CS101', ready: '.next-up', ...laptop },
  { name: 'laptop-3-grading', user: 'teacher1', url: '/assignments/1/submissions/student2', ready: '.grade-form', fill: '72', ...laptop },
  { name: 'phone-1-my-courses', user: 'student1', url: '/', ready: '.course-list', ...phone },
  { name: 'phone-2-grade', user: 'student1', url: '/assignments/1', ready: '.now', ...phone },
  { name: 'phone-3-course', user: 'student1', url: '/courses/CS101', ready: '.next-up', ...phone },
];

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

(async () => {
  await addAssignment('Assignment 2: Recursion', 6);
  await addAssignment('Assignment 3: Reading notes', 20);
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const { name, user, url, ready, fill, ...device } of shots) {
    const context = await browser.newContext({ baseURL: base, locale: 'en-GB', reducedMotion: 'reduce', ...device });
    const page = await context.newPage();
    await page.goto('/login');
    await page.getByLabel('Username').fill(user);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.getByTestId('current-user').waitFor({ state: 'attached' });
    await page.goto(url);
    await page.locator(ready).first().waitFor();
    if (fill) await page.getByLabel(/Grade out of/).fill(fill);
    await page.evaluate(() => document.activeElement?.blur());
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' });
    console.log('saved', name);
    await context.close();
  }
  await browser.close();
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 600));
  process.exit(1);
});
