const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);
const measure = require('./measure');

const password = fs.readFileSync(`${root}/infra/.env`, 'utf8').match(/^SAMPLE_USER_PASSWORD=(.*)$/m)[1].trim();
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081';
const out = path.resolve(process.argv[2] ?? `${root}/docs/design-audit/before`).replace(/\\/g, '/');
const appearance = process.argv[3] ? JSON.parse(process.argv[3]) : null;
const only = process.argv[4] ? new RegExp(process.argv[4]) : null;
fs.mkdirSync(out, { recursive: true });

const sizes = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };
const metrics = {};
const problems = [];
const failures = [];

const json = (body, status = 200) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const hang = () => {};
const broken = json({ error: 'INTERNAL_ERROR', message: 'The server could not answer. Try again.' }, 500);
const refused = (message) => json({ error: 'REQUEST_REFUSED', message }, 400);

async function api(method, url, user, data) {
  const response = await fetch(`${base}${url}`, {
    method,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64'),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${url} as ${user}: ${response.status} ${await response.text()}`);
  return response.status === 204 ? null : response.json().catch(() => null);
}

async function assignment(name, extra) {
  const day = 86400000;
  const created = await api('POST', '/api/assignment/courses/CS101/assignments', 'teacher1', {
    name,
    intro: 'Solve the three problems and explain each answer in a few sentences.',
    allowSubmissionsFrom: new Date(Date.now() - 2 * day).toISOString(),
    dueDate: new Date(Date.now() + 6 * day).toISOString(),
    cutoffDate: null,
    onlineTextEnabled: true,
    fileEnabled: true,
    maxFiles: 3,
    maxBytes: 0,
    submissionDrafts: true,
    requireStatement: true,
    maxGrade: 100,
    gradePass: 50,
    reopenMethod: 'MANUAL',
    maxAttempts: 3,
    ...extra,
  });
  return created.id;
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });

  async function shoot(page, name) {
    await page.waitForTimeout(550);
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    for (const [label, size] of Object.entries(sizes)) {
      await page.setViewportSize(size);
      await page.waitForTimeout(350);
      await page.evaluate(() => window.scrollTo(0, 0));
      metrics[`${name}-${label}`] = await page.evaluate(measure);
      await page.screenshot({ path: `${out}/${name}-${label}.jpg`, type: 'jpeg', quality: 82, fullPage: true, animations: 'disabled' });
    }
    await page.setViewportSize(sizes.desktop);
    console.log('shot', name);
  }

  async function screen(name, user, run, routes = []) {
    if (only && !only.test(name)) return;
    const context = await browser.newContext({ baseURL: base, viewport: sizes.desktop, locale: 'en-GB' });
    if (appearance)
      await context.addInitScript((value) => localStorage.setItem('fig-appearance', JSON.stringify(value)), appearance);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
    try {
      if (user) {
        await page.goto('/login');
        await page.getByLabel('Username').fill(user);
        await page.getByLabel('Password').fill(password);
        await page.getByRole('button', { name: 'Log in' }).click();
        await page.getByTestId('current-user').waitFor({ state: 'attached' });
      }
      for (const [pattern, handler, method] of routes)
        await context.route(pattern, (route) =>
          !method || route.request().method() === method ? handler(route) : route.continue(),
        );
      await run(page);
      await shoot(page, name);
    } catch (error) {
      failures.push(`${name}: ${error.message.split('\n')[0]}`);
      console.log('FAILED', name, error.message.split('\n')[0]);
    }
    await context.close();
  }

  const visit = (url, ready) => async (page) => {
    await page.goto(url);
    await page.waitForLoadState('networkidle').catch(() => {});
    if (ready) await page.locator(ready).first().waitFor();
  };
  const waiting = (url) => async (page) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.getByRole('status').first().waitFor({ state: 'attached' });
  };

  const coursePath = /\/api\/course\/courses\/[A-Z0-9]+(\/access)?$/;

  await screen('login-default', null, visit('/login', 'form'));
  await screen('login-error', null, async (page) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('nobody');
    await page.getByLabel('Password').fill('not-a-password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.getByRole('alert').waitFor();
  });
  await screen(
    'login-busy',
    null,
    async (page) => {
      await page.goto('/login');
      await page.getByLabel('Username').fill('student1');
      await page.getByLabel('Password').fill('waiting');
      await page.getByRole('button', { name: 'Log in' }).click();
    },
    [['**/api/identity/login', hang]],
  );
  await screen('login-backend-down', null, visit('/login', '[role=alert]'), [['**/api/identity/me', broken]]);
  await screen('splash-loading', null, async (page) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
  }, [['**/api/identity/me', hang]]);

  await screen('dashboard-student', 'student1', visit('/', '.course-list'));
  await screen('dashboard-teacher', 'teacher1', visit('/', '.course-list'));
  await screen('dashboard-empty', 'admin', visit('/', 'h1'));
  await screen('dashboard-loading', 'student1', waiting('/'), [['**/api/course/my-courses', hang]]);
  await screen('dashboard-error', 'student1', visit('/', '[role=alert]'), [['**/api/course/my-courses', broken]]);

  await screen('categories-filled', 'student1', visit('/categories', '.course-tiles'));
  await screen('categories-empty', 'student1', visit('/categories', 'h1'), [['**/api/course/categories', json([])]]);
  await screen('categories-loading', 'student1', waiting('/categories'), [['**/api/course/categories', hang]]);
  await screen('categories-error', 'student1', visit('/categories', '[role=alert]'), [['**/api/course/categories', broken]]);

  await screen('course-enrol', 'student4', visit('/courses/CS201', 'h1'));
  await screen('course-enrol-refused', 'student4', async (page) => {
    await visit('/courses/CS201', 'h1')(page);
    await page.getByRole('button', { name: 'Enrol me' }).click();
    await page.getByRole('alert').waitFor();
  });
  await screen('course-empty', 'teacher1', visit('/courses/CS201', 'h1'));
  await screen('course-loading', 'student1', waiting('/courses/CS101'), [[coursePath, hang]]);
  await screen('course-error', 'student1', visit('/courses/CS101', '[role=alert]'), [[coursePath, broken]]);

  await screen('assignment-graded', 'student1', visit('/assignments/1', 'h1'));
  await screen('assignment-closed', 'student5', visit('/assignments/1', 'h1'));
  await screen('assignment-loading', 'student1', waiting('/assignments/1'), [['**/api/assignment/assignments/1', hang]]);
  await screen('assignment-error', 'student1', visit('/assignments/1', '[role=alert]'), [['**/api/assignment/assignments/1', broken]]);

  await screen('submissions-filled', 'teacher1', visit('/assignments/1', 'table'));
  await screen('submissions-empty', 'teacher1', visit('/assignments/1', 'main h2'), [['**/api/assignment/assignments/1/submissions', json([])]]);
  await screen('submissions-loading', 'teacher1', waiting('/assignments/1'), [['**/api/assignment/assignments/1/submissions', hang]]);
  await screen('submissions-error', 'teacher1', visit('/assignments/1', '[role=alert]'), [['**/api/assignment/assignments/1/submissions', broken]]);

  await screen('grading-below', 'teacher1', visit('/assignments/1/submissions/student3', 'form'));
  await screen('grading-typed', 'teacher1', async (page) => {
    await visit('/assignments/1/submissions/student4', 'form')(page);
    await page.getByLabel(/Grade out of/).fill('78');
  });
  await screen(
    'grading-refused',
    'teacher1',
    async (page) => {
      await visit('/assignments/1/submissions/student4', 'form')(page);
      await page.getByLabel(/Grade out of/).fill('90');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('alert').waitFor();
    },
    [['**/grade', refused('The grade must be between 0 and the maximum grade.'), 'PUT']],
  );
  await screen('grading-loading', 'teacher1', waiting('/assignments/1/submissions/student3'), [['**/api/assignment/assignments/1', hang]]);
  await screen('grading-error', 'teacher1', visit('/assignments/1/submissions/student3', '[role=alert]'), [['**/api/assignment/assignments/1', broken]]);

  await screen('newassignment-empty', 'teacher1', visit('/courses/CS101/assignments/new', 'form'));
  await screen('newassignment-refused', 'teacher1', async (page) => {
    await visit('/courses/CS101/assignments/new', 'form')(page);
    await page.getByLabel('Assignment name').fill('Recursion exercise with a fairly long name for the summary');
    await page.getByLabel('Due date', { exact: true }).last().fill('2026-01-01T10:00');
    await page.getByRole('button', { name: 'Save and display' }).click();
    await page.getByRole('alert').waitFor();
  });

  await screen('grades-student', 'student1', visit('/courses/CS101/grades', 'h1'));
  await screen('grades-student-below', 'student3', visit('/courses/CS101/grades', 'h1'));
  await screen('grades-student-empty', 'student1', visit('/courses/CS201/grades', 'h1'));
  await screen('grades-loading', 'student1', waiting('/courses/CS101/grades'), [['**/api/grading/**', hang]]);
  await screen('grades-error', 'student1', visit('/courses/CS101/grades', '[role=alert]'), [['**/api/grading/**', broken]]);
  await screen('grader-filled', 'teacher1', visit('/courses/CS101/grades', 'table'));
  await screen('grader-empty', 'teacher1', visit('/courses/CS101/grades', 'h1'), [
    ['**/api/grading/courses/CS101/report', json({ course: 'CS101', items: [], students: [] })],
  ]);

  await screen('plan-filled', 'student3', visit('/plan', '.timeline'));
  await screen('plan-warnings', 'student3', visit('/plan', '.timeline'), [
    [
      '**/api/planning/**',
      async (route) => {
        const response = await route.fetch();
        const plan = await response.json();
        plan.valid = false;
        plan.warnings = ['CS301 is planned before its prerequisite is completed.'];
        plan.unplanned = [{ code: 'CS410', title: 'Distributed Systems', message: 'No term has room under the credit limit.' }];
        await route.fulfill({ response, json: plan });
      },
    ],
  ]);
  await screen('plan-empty', 'student3', visit('/plan', 'h1'), [
    [
      '**/api/planning/**',
      json({ student: 'student3', creditLimit: 30, valid: true, completed: [], terms: [], unplanned: [], warnings: [] }),
    ],
  ]);
  await screen('plan-loading', 'student3', waiting('/plan'), [['**/api/planning/**', hang]]);
  await screen('plan-error', 'student3', visit('/plan', '[role=alert]'), [['**/api/planning/**', broken]]);

  await screen('notfound', 'student1', visit('/nothing-here', 'main'));
  await screen('focus-keyboard', 'student1', async (page) => {
    await visit('/', '.course-list')(page);
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  });

  const wantsFlows = !only || ['assignment-todo', 'assignment-editing', 'assignment-save-refused', 'assignment-draft', 'assignment-submitted', 'course-student', 'course-teacher', 'course-enrolled', 'grading-saved'].some((n) => only.test(n));
  if (wantsFlows) {
    const open = await assignment('Assignment 2: recursion');
    await assignment('Assignment 3: reading notes', { dueDate: new Date(Date.now() + 20 * 86400000).toISOString() });
    await assignment('Open reflection with no due date', { dueDate: null });
    await screen('course-student', 'student1', visit('/courses/CS101', '.next-up'));
    await screen('course-teacher', 'teacher1', visit('/courses/CS101', '.next-up'));
    await screen('assignment-todo', 'student1', visit(`/assignments/${open}`, 'h1'));
    const edit = async (page) => {
      await visit(`/assignments/${open}`, 'h1')(page);
      await page.getByRole('button', { name: 'Add submission' }).click();
      await page.getByLabel('Online text').fill('My first answer: recursion needs a base case.');
      await page.locator('input[type=file]').setInputFiles({ name: 'recursion-answers-with-a-long-file-name.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(184320, 1) });
    };
    await screen('assignment-editing', 'student1', edit);
    await screen(
      'assignment-save-refused',
      'student1',
      async (page) => {
        await edit(page);
        await page.getByRole('button', { name: 'Save changes' }).click();
        await page.getByRole('alert').waitFor();
      },
      [['**/submission', refused('The file is larger than the maximum upload size.'), 'POST']],
    );
    await screen('assignment-draft', 'student1', async (page) => {
      await edit(page);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('button', { name: 'Submit assignment' }).waitFor();
    });
    await screen('assignment-submitted', 'student1', async (page) => {
      await visit(`/assignments/${open}`, 'h1')(page);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Submit assignment' }).click();
      await page.getByText('Handed in', { exact: true }).waitFor();
    });
    await screen('grading-saved', 'teacher1', async (page) => {
      await visit('/assignments/1/submissions/student4', 'form')(page);
      await page.getByLabel(/Grade out of/).fill('78');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('status').filter({ hasText: 'saved' }).waitFor();
    });
    await api('PUT', '/api/course/courses/MATH101/self-enrolment', 'admin', { enabled: true });
    await screen('course-enrolled', 'student1', async (page) => {
      await visit('/courses/MATH101', 'h1')(page);
      await page.getByRole('button', { name: 'Enrol me' }).click();
      await page.getByText('You are enrolled in MATH101.').waitFor();
    });
  }

  fs.writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 1));
  console.log('screens measured:', Object.keys(metrics).length);
  console.log('failures:', failures.length, failures);
  console.log('page errors:', problems.length, problems.slice(0, 8));
  await browser.close();
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 800));
  process.exit(1);
});
