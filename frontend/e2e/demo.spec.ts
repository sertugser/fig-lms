import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// The final demo (roadmap 6.4) on the new system, step by step, only through the screens; steps 2, 3, 5 and the
// FLOW-05 test also walk the usability flows FLOW-01..05 of docs/kpi/usability.md. Step 0 (data migration) is
// infra/migration/verify.sh, and step 8 (course browsing off, MDL-85503) needs the backend with
// FIG_COURSE_BROWSE_ALL_COURSES=false; tests/golden-master BugFixGoldenMasterTest checks it.

const backend = process.env.FIG_BACKEND_URL ?? 'http://localhost:8080';
const password = process.env.SAMPLE_USER_PASSWORD ?? '';
const run = Date.now().toString(36);
const assignmentName = `Demo assignment ${run}`;

test.describe.configure({ mode: 'serial' });

async function tryLogin(page: Page, username: string, pass: string) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(pass);
  await page.getByRole('button', { name: 'Log in' }).click();
}

async function login(page: Page, username: string) {
  await tryLogin(page, username, password);
  await expect(page.getByTestId('current-user')).toBeVisible();
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
}

/** Calls the backend directly as the site administrator, for set-up only. */
async function asAdmin(request: APIRequestContext, method: 'GET' | 'PUT', path: string, data?: object) {
  const response = await request.fetch(`${backend}${path}`, {
    method,
    data,
    headers: { Authorization: 'Basic ' + Buffer.from(`admin:${password}`).toString('base64') },
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBeTruthy();
  return response.json();
}

function local(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

let assignmentUrl = '';
let fileUrl = '';

test.beforeAll(() => {
  expect(password, 'SAMPLE_USER_PASSWORD must be set').not.toBe('');
});

test('1. five wrong passwords lock student5, so the right one is refused too', async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await tryLogin(page, 'student5', 'Wrong-pass-12!');
    await expect(page.getByRole('alert')).toContainText('Invalid login');
  }
  await tryLogin(page, 'student5', password);
  await expect(page.getByRole('alert')).toContainText('Invalid login');
});

test('2. the teacher adds an assignment: submit button required, unlimited attempts, reopened automatically', async ({ page }) => {
  await login(page, 'teacher1');
  await page.getByRole('link', { name: 'Introduction to Programming' }).click();
  await page.getByRole('link', { name: 'Add an assignment' }).click();
  await page.getByLabel('Assignment name').fill(assignmentName);
  const now = Date.now();
  await page.getByLabel('Allow submissions from', { exact: true }).last().fill(local(new Date(now - 2 * 86_400_000)));
  // Due an hour ago and the cut-off tomorrow, so step 3 is late but still allowed.
  await page.getByLabel('Due date', { exact: true }).last().fill(local(new Date(now - 3_600_000)));
  await page.getByRole('checkbox', { name: 'Cut-off date' }).check();
  await page.getByLabel('Cut-off date', { exact: true }).last().fill(local(new Date(now + 86_400_000)));
  await page.getByLabel('Require students to click the submit button').check();
  await page.getByLabel('Require that students accept the submission statement').check();
  await page.getByLabel('Additional attempts').selectOption('AUTOMATIC');
  await page.getByLabel('Maximum attempts').selectOption('-1');
  await page.getByLabel('Grade to pass').fill('50');
  await page.getByRole('button', { name: 'Save and display' }).click();
  await expect(page.getByRole('heading', { name: assignmentName })).toBeVisible();
  assignmentUrl = new URL(page.url()).pathname;
});

test('3. student3 submits after the due date and before the cut-off: "Late"', async ({ page }) => {
  await login(page, 'student3');
  await page.goto(assignmentUrl);
  await page.getByRole('button', { name: 'Add submission' }).click();
  await page.getByLabel('File submissions').setInputFiles({
    name: 'program.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(`print("hello") ${run}`),
  });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByTestId('status')).toHaveText('Draft (not submitted)');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit assignment' }).click();
  await expect(page.getByTestId('status')).toHaveText('Submitted for grading');
  await expect(page.getByTestId('late')).toBeVisible();
});

test('4. the teacher reverts the ungraded submission: the same attempt is a draft again, with its file (MDL-87490)', async ({ page }) => {
  await login(page, 'teacher1');
  await page.goto(assignmentUrl);
  await page.getByTestId('submission-student3').getByRole('link', { name: 'Grade' }).click();
  await page.getByRole('button', { name: 'Revert the submission to draft' }).click();
  await expect(page.getByTestId('status')).toHaveText('Draft (not submitted)');
  await expect(page.getByTestId('attempt')).toHaveText('1');
  await expect(page.getByTestId('files')).toContainText('program.txt');
  fileUrl = (await page.getByTestId('files').getByRole('link', { name: 'program.txt' }).getAttribute('href')) ?? '';
  expect(fileUrl).toMatch(/^\/api\/files\/\d+$/);
  // The teacher may download it.
  expect((await page.request.get(fileUrl)).status()).toBe(200);
});

test('5. the teacher grades 40 (pass 50): a new attempt opens; student3 sees 40 in their grades', async ({ page }) => {
  await login(page, 'teacher1');
  await page.goto(`${assignmentUrl}/submissions/student3`);
  await page.getByLabel('Grade out of 100').fill('40');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('The grade changes were saved.');
  // 40 is below the pass grade and reopening is automatic, so the grade opens attempt 2 (REQ-ASG-07); the graded
  // attempt 1 is in the history.
  await expect(page.getByTestId('attempt')).toHaveText('2');
  await expect(page.getByTestId('status')).toHaveText('Reopened');
  await expect(page.getByTestId('history')).toContainText('Attempt 1: Draft (not submitted), grade 40 / 100');
  await logout(page);

  await login(page, 'student3');
  await page.getByRole('link', { name: 'Introduction to Programming' }).click();
  await page.getByRole('link', { name: 'Grades' }).click();
  const report = page.getByTestId('user-report');
  await expect(report.getByRole('row', { name: new RegExp(assignmentName) })).toContainText('40');
  await expect(page.getByTestId('course-total')).not.toHaveText('–');
});

test('6. a student who has not passed CS101 cannot enrol in CS201 (PREREQUISITES_MISSING)', async ({ page, request }) => {
  await asAdmin(request, 'PUT', '/api/course/courses/CS201/self-enrolment', { enabled: true });
  await login(page, 'student4');
  await page.goto('/categories');
  await page.getByRole('link', { name: 'Data Structures' }).click();
  await page.getByRole('button', { name: 'Enrol me' }).click();
  await expect(page.getByRole('alert')).toContainText('PREREQUISITES_MISSING');
  await expect(page.getByRole('alert')).toContainText('CS101');
});

test('FLOW-05: a student enrols themselves in a course without prerequisites', async ({ page, request }) => {
  await asAdmin(request, 'PUT', '/api/course/courses/MATH101/self-enrolment', { enabled: true });
  await login(page, 'student1');
  await page.getByRole('link', { name: 'Course categories' }).click();
  await page.getByRole('link', { name: 'Discrete Mathematics' }).click();
  await page.getByRole('button', { name: 'Enrol me' }).click();
  await expect(page.getByRole('status')).toContainText('You are enrolled in MATH101');
  await page.getByRole('link', { name: 'My courses' }).click();
  await expect(page.getByRole('link', { name: 'Discrete Mathematics' })).toBeVisible();
});

test('7. another student cannot open student3\'s file: 404, as if it did not exist', async ({ page }) => {
  await login(page, 'student1');
  const response = await page.request.get(fileUrl);
  expect(response.status()).toBe(404);
  expect(await response.json()).toMatchObject({ error: 'FILE_NOT_FOUND' });
});

test('9. the planner makes a study plan for student3 that starts with CS101 again', async ({ page }) => {
  await login(page, 'student3');
  await page.getByRole('link', { name: 'My study plan' }).click();
  const terms = page.locator('[data-testid^="term-"]');
  await expect(terms.first()).toContainText('CS101');
  expect(await terms.count()).toBeGreaterThanOrEqual(2);
});
