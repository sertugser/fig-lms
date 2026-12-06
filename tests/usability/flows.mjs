// Usability KPI driver for the new system: FLOW-01..05 of docs/kpi/usability.md, counted with the same rules as the
// Moodle assisted runs (clicks, steps, page loads, form fields). See README.md in this folder.
//
//   SAMPLE_USER_PASSWORD=... node flows.mjs [--flows 01,02,...] [--suffix dbg1] [--docs ../../docs/kpi/usability/fig]
//
// One call = fixtures for this run (REST API, not counted) + one measured run of each chosen flow. The fixtures need
// a fresh database (./reset.sh) unless --suffix gives the fixture course another name.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BASE = process.env.FIG_URL ?? 'http://localhost:8081';
const PASSWORD = process.env.SAMPLE_USER_PASSWORD ?? '';
if (!PASSWORD) {
  console.error('SAMPLE_USER_PASSWORD must be set (infra/.env).');
  process.exit(2);
}

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(' ')
    .split('--')
    .filter(Boolean)
    .map((a) => a.trim().split(/\s+/))
    .map(([k, v]) => [k, v ?? true]),
);
const chosen = String(args.flows ?? '01,02,03,04,05').split(',').map((f) => `FLOW-${f.replace(/^FLOW-/, '')}`);
const suffix = args.suffix ? String(args.suffix) : '';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = resolve(String(args.out ?? join('results', stamp)));
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- fixtures (REST API, HTTP Basic, not counted)

const COURSE = {
  shortname: suffix ? `UX16-BASELINE-${suffix}` : 'UX16-BASELINE',
  fullname: suffix ? `Issue 16 Usability Baseline ${suffix}` : 'Issue 16 Usability Baseline',
};
const SUBMIT_NAME = 'Issue 16 submit a response';
const GRADE_NAME = 'Issue 16 grade a response';
const CREATE_NAME = `Issue 16 assignment creation ${Date.now().toString(36)}`;
const OFF = '1970-01-01T00:00:00Z'; // disables a date (AssignmentController)

async function rest(user, method, path, body) {
  const headers = { Authorization: 'Basic ' + Buffer.from(`${user}:${PASSWORD}`).toString('base64') };
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const text = await res.text();
  if (!res.ok) throw new Error(`${user} ${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

function assignmentInput(name, extra) {
  return {
    name,
    intro: '',
    allowSubmissionsFrom: OFF,
    dueDate: OFF,
    cutoffDate: OFF,
    onlineTextEnabled: true,
    fileEnabled: false,
    maxFiles: 1,
    maxBytes: 0,
    submissionDrafts: false,
    requireStatement: false,
    maxGrade: 100,
    gradePass: null,
    reopenMethod: 'UNTIL_PASS',
    maxAttempts: 1,
    ...extra,
  };
}

async function prepareFixtures() {
  const log = [];
  const c = encodeURIComponent(COURSE.shortname);
  const engineering = (await rest('admin', 'GET', '/api/course/categories')).find((x) => x.name === 'Engineering');
  await rest('admin', 'POST', '/api/course/courses', {
    fullname: COURSE.fullname,
    shortname: COURSE.shortname,
    idnumber: COURSE.shortname,
    categoryId: engineering.id,
    startdate: '2026-09-28T00:00:00Z', // the term of the sample courses
    enddate: '2027-01-22T00:00:00Z',
    visible: true,
  });
  log.push(`admin created course ${COURSE.shortname} "${COURSE.fullname}" in Engineering (visible, term of the sample courses)`);
  for (const [username, role] of [
    ['teacher1', 'EDITING_TEACHER'],
    ['student5', 'STUDENT'],
    ['student4', 'STUDENT'],
  ]) {
    await rest('admin', 'POST', `/api/course/courses/${c}/enrolments`, { username, role, timeStart: null, timeEnd: null });
    log.push(`admin enrolled ${username} as ${role} (manual)`);
  }
  await rest('admin', 'PUT', `/api/course/courses/${c}/self-enrolment`, { enabled: true });
  log.push('admin enabled self enrolment (no key, no dates, no seat limit); student2 is not enrolled');

  // FLOW-01: open, online text only, explicit submission (submit button required), no statement, no dates.
  const submit = await rest('teacher1', 'POST', `/api/assignment/courses/${c}/assignments`, assignmentInput(SUBMIT_NAME, { submissionDrafts: true }));
  log.push(`teacher1 created "${SUBMIT_NAME}" (id ${submit.id}): online text only, submit button required, no statement, no dates, out of 100`);

  // FLOW-04: out of 100, online text, no submit button, so saving hands it in; student4 has saved, no grade yet.
  const grade = await rest('teacher1', 'POST', `/api/assignment/courses/${c}/assignments`, assignmentInput(GRADE_NAME));
  log.push(`teacher1 created "${GRADE_NAME}" (id ${grade.id}): online text only, no submit button, no dates, out of 100, no pass mark`);
  const body = new FormData();
  body.append('onlineText', 'Issue 16 submission awaiting grading.');
  await rest('student4', 'POST', `/api/assignment/assignments/${grade.id}/submission`, body);
  const s4 = await rest('teacher1', 'GET', `/api/assignment/assignments/${grade.id}/submissions/student4`);
  if (s4.status !== 'SUBMITTED' || s4.grade !== null) throw new Error(`student4 fixture: ${s4.status}, grade ${s4.grade}`);
  log.push(`student4 saved "Issue 16 submission awaiting grading." in "${GRADE_NAME}": ${s4.status}, no grade`);

  // FLOW-02: the sample data's CS101 Assignment 1 grade of student1 (read only).
  const report = await rest('student1', 'GET', '/api/grading/courses/CS101/users/student1');
  const a1 = report.items.find((i) => i.name === 'Assignment 1');
  if (!a1 || a1.grade !== 85 || a1.hidden) throw new Error(`student1 CS101 Assignment 1: ${JSON.stringify(a1)}`);
  log.push('checked (read only): student1 has an unhidden grade of 85 / 100 for CS101 Assignment 1');

  const s2 = await rest('student2', 'GET', '/api/course/my-courses');
  if (s2.some((x) => x.shortname === COURSE.shortname)) throw new Error('student2 is already enrolled');
  return { course: COURSE, submitId: submit.id, gradeId: grade.id, log };
}

// ---------------------------------------------------------------- measurement

/**
 * One measured browser session. Counts:
 *  - clicks: our own pointer clicks; checked against the trusted `click` events the page saw;
 *  - steps: one per action (click or one logical field entry);
 *  - page loads: CDP Page.frameNavigated of the main frame (cross-document commits only; same-document route
 *    changes come as Page.navigatedWithinDocument), BackForwardCacheRestore excluded;
 *  - form fields: unique field IDs entered; checked against the trusted input/change events the page saw.
 */
async function measure(browser, flow, fx) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-GB' });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const seen = { clicks: [], fields: new Set() };
  await page.exposeBinding('__usab', (_src, e) => {
    if (e.type === 'click') seen.clicks.push(e.target);
    else seen.fields.add(e.target);
  });
  await page.addInitScript(() => {
    const describe = (el) => {
      if (!(el instanceof Element)) return String(el);
      // A control is named by its label's own text (not the text typed into it); anything else by its text.
      const own = (l) => [...l.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join(' ').trim();
      const control = el.matches('input, textarea, select');
      const label = el.getAttribute('aria-label') || (control && el.labels?.[0] ? own(el.labels[0]) : el.textContent?.trim().slice(0, 40));
      return `${el.tagName.toLowerCase()}${el.getAttribute('name') ? `[name=${el.getAttribute('name')}]` : ''} "${label ?? ''}"`;
    };
    for (const type of ['click', 'input', 'change']) {
      document.addEventListener(
        type,
        (e) => {
          if (!e.isTrusted) return;
          if (type !== 'click' || e.detail > 0) window.__usab({ type, target: describe(e.target) });
        },
        true,
      );
    }
  });

  // In-flight requests, to wait until each action has settled.
  // Media (the login page's video) streams and is left out.
  const inflight = new Set();
  page.on('request', (r) => {
    if (!['media', 'websocket', 'eventsource'].includes(r.resourceType())) inflight.add(r);
  });
  page.on('requestfinished', (r) => inflight.delete(r));
  page.on('requestfailed', (r) => inflight.delete(r));
  async function settle() {
    let quiet = 0;
    for (let waited = 0; quiet < 5; waited += 100) {
      if (waited > 10_000) throw new Error(`still loading: ${[...inflight].map((r) => r.url()).join(', ')}`);
      await page.waitForTimeout(100);
      quiet = inflight.size === 0 ? quiet + 1 : 0;
    }
  }

  // Log in (not counted) and start from the fully loaded landing page "My courses" (/).
  await page.goto(BASE + '/login');
  await page.getByLabel('Username').fill(flow.user);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByTestId('current-user').waitFor();
  await page.goto(BASE + '/');
  inflight.clear(); // requests of the replaced document get no end event
  await page.getByRole('heading', { level: 1, name: 'My courses' }).waitFor();
  await page.locator('.course-list .course-row:not(.skeleton)').first().waitFor();
  await settle();
  const start = new URL(page.url()).pathname;

  // Start counting.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.enable');
  const mainFrame = (await cdp.send('Page.getFrameTree')).frameTree.frame.id;
  const documents = [];
  const routes = [];
  cdp.on('Page.frameNavigated', ({ frame, type }) => {
    if (frame.parentId || frame.id !== mainFrame) return;
    if (type === 'BackForwardCacheRestore') return;
    documents.push(new URL(frame.url).pathname);
  });
  cdp.on('Page.navigatedWithinDocument', ({ frameId, url }) => {
    if (frameId === mainFrame) routes.push(new URL(url).pathname);
  });
  seen.clicks.length = 0;
  seen.fields.clear();

  const rows = [];
  const fieldIds = new Set();
  for (const [i, a] of flow.actions(fx).entries()) {
    const d0 = documents.length;
    const r0 = routes.length;
    const c0 = seen.clicks.length;
    const target = a.target(page);
    await target.waitFor({ state: 'visible' });
    if (a.kind === 'click') await target.click();
    else await target.fill(a.value);
    await settle();
    if (a.until) await a.until(page).waitFor({ state: 'visible' });
    await settle();
    const docs = documents.slice(d0);
    const sameDoc = routes.slice(r0);
    const path = new URL(page.url()).pathname;
    const field = a.kind === 'fill' ? a.field : null;
    rows.push({
      step: i + 1,
      action: a.label,
      click: a.kind === 'click' ? 1 : 0,
      stepInc: 1,
      document: docs.length,
      field,
      fieldInc: field && !fieldIds.has(field) ? 1 : 0,
      state: a.state,
      path,
      documents: docs,
      sameDocumentRoutes: sameDoc,
      trustedClicks: seen.clicks.slice(c0),
    });
    if (field) fieldIds.add(field);
  }

  await flow.finish(page, fx);
  const shot = join(out, flow.screenshot);
  await page.screenshot({ path: shot });
  if (args.docs) {
    mkdirSync(resolve(String(args.docs)), { recursive: true });
    copyFileSync(shot, join(resolve(String(args.docs)), flow.screenshot));
  }
  const pageLoads = documents.length;

  // Calibration, after the totals are taken: one reload must show as exactly one document load.
  await page.reload();
  await settle();
  const calibration = documents.length - pageLoads;

  const totals = {
    clicks: rows.reduce((n, r) => n + r.click, 0),
    steps: rows.reduce((n, r) => n + r.stepInc, 0),
    pageLoads,
    fields: fieldIds.size,
  };
  const check = {
    trustedClickEvents: seen.clicks.length,
    changedControls: [...seen.fields],
    reloadCountedAsOneDocument: calibration === 1,
    clicksMatch: seen.clicks.length === totals.clicks,
    fieldsMatch: seen.fields.size === totals.fields,
  };
  await context.close();
  return { flow: flow.id, user: flow.user, start, rows, totals, check, screenshot: flow.screenshot };
}

// ---------------------------------------------------------------- the five flows

const click = (label, target, state, until) => ({ kind: 'click', label, target, state, until });
const fill = (label, target, value, field, state) => ({ kind: 'fill', label, target, value, field, state });
const courseLink = (name) => (p) => p.getByRole('link', { name: new RegExp(name) });

const FLOWS = [
  {
    id: 'FLOW-01',
    user: 'student5',
    screenshot: 'flow-01-submitted.png',
    actions: () => [
      click(COURSE.fullname, courseLink(COURSE.fullname), 'Course with its assignments', (p) => p.getByRole('heading', { level: 1, name: COURSE.fullname })),
      click(SUBMIT_NAME, (p) => p.getByRole('link', { name: SUBMIT_NAME }), 'Assignment with Add submission', (p) => p.getByRole('button', { name: 'Add submission' })),
      click('Add submission', (p) => p.getByRole('button', { name: 'Add submission' }), 'Online text editor on the same page', (p) => p.getByLabel('Online text')),
      fill('Enter sample response in Online text', (p) => p.getByLabel('Online text'), 'Issue 16 sample submission.', 'online-text', 'Response entered'),
      click('Save changes', (p) => p.getByRole('button', { name: 'Save changes' }), 'Draft (not submitted), with Submit assignment', (p) => p.getByRole('button', { name: 'Submit assignment' })),
      click('Submit assignment', (p) => p.getByRole('button', { name: 'Submit assignment' }), 'Submitted for grading', (p) => p.getByTestId('status').getByText('Submitted for grading')),
    ],
    finish: async (p) => {
      await p.getByTestId('status').getByText('Submitted for grading').waitFor();
      await p.getByText('Issue 16 sample submission.').waitFor();
    },
  },
  {
    id: 'FLOW-02',
    user: 'student1',
    screenshot: 'flow-02-grade.png',
    actions: () => [
      click('Introduction to Programming', courseLink('Introduction to Programming'), 'Course with Grades', (p) => p.getByRole('heading', { level: 1, name: 'Introduction to Programming' })),
      click('Grades', (p) => p.getByRole('link', { name: 'Grades', exact: true }), 'Own user report with Assignment 1 85, range 0–100', (p) => p.getByTestId('user-report')),
    ],
    finish: async (p) => {
      await p.getByTestId('user-report').getByRole('row', { name: /Assignment 1/ }).getByText(/85/).first().waitFor();
    },
  },
  {
    id: 'FLOW-03',
    user: 'teacher1',
    screenshot: 'flow-03-created.png',
    actions: () => [
      click(COURSE.fullname, courseLink(COURSE.fullname), 'Course with Add an assignment', (p) => p.getByRole('heading', { level: 1, name: COURSE.fullname })),
      click('Add an assignment', (p) => p.getByRole('link', { name: 'Add an assignment' }), 'Assignment form', (p) => p.getByLabel('Assignment name')),
      fill('Enter Assignment name', (p) => p.getByLabel('Assignment name'), CREATE_NAME, 'assignment-name', 'Name entered'),
      click('Save and display', (p) => p.getByRole('button', { name: 'Save and display' }), 'Saved assignment page', (p) => p.getByRole('heading', { level: 1, name: CREATE_NAME })),
    ],
    finish: async (p) => {
      await p.getByRole('heading', { level: 1, name: CREATE_NAME }).waitFor();
    },
  },
  {
    id: 'FLOW-04',
    user: 'teacher1',
    screenshot: 'flow-04-graded.png',
    actions: () => [
      click(COURSE.fullname, courseLink(COURSE.fullname), 'Course', (p) => p.getByRole('heading', { level: 1, name: COURSE.fullname })),
      click(GRADE_NAME, (p) => p.getByRole('link', { name: GRADE_NAME }), 'Assignment with the submissions table, student4 Submitted for grading, no grade', (p) =>
        p.getByTestId('submission-student4').getByText('Submitted for grading'),
      ),
      click('Grade in the student4 row', (p) => p.getByTestId('submission-student4').getByRole('link', { name: 'Grade' }), 'Grading page of student4, current grade not set', (p) => p.getByLabel('Grade out of 100')),
      fill('Enter 75 in Grade out of 100', (p) => p.getByLabel('Grade out of 100'), '75', 'grade', 'Grade entered'),
      click('Save changes', (p) => p.getByRole('button', { name: 'Save changes' }), 'Saved notice, current grade 75 / 100', (p) => p.getByText('The grade changes were saved.')),
    ],
    finish: async (p) => {
      await p.getByText('The grade changes were saved.').waitFor();
      await p.getByTestId('grade').getByText(/75/).waitFor();
    },
  },
  {
    id: 'FLOW-05',
    user: 'student2',
    screenshot: 'flow-05-enrolled.png',
    actions: () => [
      click('Course categories', (p) => p.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Course categories' }), 'Course catalogue: categories with course tiles', (p) =>
        p.getByRole('heading', { level: 1, name: 'Course categories' }),
      ),
      click(COURSE.fullname, (p) => p.getByRole('link', { name: COURSE.fullname }), 'Course page with Enrolment options and Enrol me', (p) => p.getByRole('button', { name: 'Enrol me' })),
      click('Enrol me', (p) => p.getByRole('button', { name: 'Enrol me' }), `Course page with "You are enrolled in ${COURSE.shortname}." and its assignments`, (p) =>
        p.getByText(`You are enrolled in ${COURSE.shortname}.`),
      ),
    ],
    finish: async (p) => {
      await p.getByText(`You are enrolled in ${COURSE.shortname}.`).waitFor();
    },
  },
];

// ---------------------------------------------------------------- run

const fx = await prepareFixtures();
console.log('Fixtures:\n  ' + fx.log.join('\n  '));
const browser = await chromium.launch();
const results = [];
for (const flow of FLOWS.filter((f) => chosen.includes(f.id))) {
  try {
    const r = await measure(browser, flow, fx);
    results.push(r);
    const t = r.totals;
    console.log(`${r.flow} ${r.user}: ${t.clicks} clicks / ${t.steps} steps / ${t.pageLoads} page loads / ${t.fields} fields` +
      (r.check.clicksMatch && r.check.fieldsMatch && r.check.reloadCountedAsOneDocument ? '' : `  CHECK MISMATCH ${JSON.stringify(r.check)}`));
  } catch (e) {
    results.push({ flow: flow.id, user: flow.user, error: String(e) });
    console.log(`${flow.id}: FAILED ${e}`);
  }
}
const browserVersion = browser.version();
await browser.close();
writeFileSync(
  join(out, 'results.json'),
  JSON.stringify({ base: BASE, at: new Date().toISOString(), browser: `Chromium ${browserVersion}`, viewport: '1440x1000', locale: 'en-GB', fixtures: fx, results }, null, 2),
);
console.log(`Results: ${join(out, 'results.json')}`);
process.exit(results.some((r) => r.error) ? 1 : 0);
