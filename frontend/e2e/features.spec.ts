import { expect, test, type Page } from '@playwright/test';

// The features added after the final demo, through the screens: advisor assignment (REQ-ADV-12), the activity chooser
// with page, forum and quiz (REQ-ACT-01..05), private files and the file resource (REQ-FIL-08), calendar events
// (REQ-CAL-01..03) and notifications (REQ-NTF-01..03). It uses CS101, teacher1, teacher2, student3 and student4 only, so the
// demo data of student1, student2, CS201 and MATH101 stays as it is. (demo.spec.ts locks student5 for a while, so this
// file leaves student5 alone.) Every name carries the run id, so it can run again.

const password = process.env.SAMPLE_USER_PASSWORD ?? '';
const run = Date.now().toString(36);

test.describe.configure({ mode: 'serial' });

async function login(page: Page, username: string) {
  const logout = page.getByRole('button', { name: 'Log out' });
  if (await logout.isVisible().catch(() => false)) {
    await logout.click();
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  }
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByTestId('current-user')).toBeVisible();
}

test.beforeAll(() => {
  expect(password, 'SAMPLE_USER_PASSWORD must be set').not.toBe('');
});

test('the administrator gives student4 a new advisor, and both are notified', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Advisors' }).click();
  await expect(page.getByRole('heading', { name: 'Advisor assignments' })).toBeVisible();
  await page.getByRole('checkbox', { name: /Choose Elif Arslan/ }).check();
  await page.getByTestId('advisor-select').selectOption('teacher2');
  await page.getByRole('button', { name: 'Assign advisor' }).click();
  await expect(page.getByTestId('advisor-of-student4')).toHaveText('Mehmet Kaya');

  await login(page, 'student4');
  await page.goto('/profile');
  await expect(page.getByTestId('profile-advisor')).toHaveText('Mehmet Kaya');
  await page.getByTestId('notification-bell').click();
  await expect(page.getByRole('dialog', { name: 'Notifications' })).toContainText('Your advisor is now Mehmet Kaya.');

  // Back to teacher1, as in the sample data.
  await login(page, 'admin');
  await page.goto('/admin/advisors');
  await page.getByRole('checkbox', { name: /Choose Elif Arslan/ }).check();
  await page.getByTestId('advisor-select').selectOption('teacher1');
  await page.getByRole('button', { name: 'Assign advisor' }).click();
  await expect(page.getByTestId('advisor-of-student4')).toHaveText('Ayse Yilmaz');
});

test('the teacher adds a page and a quiz with the chooser; student3 takes the quiz and is graded', async ({ page }) => {
  const pageName = `Lab rules ${run}`;
  const quizName = `Quiz ${run}`;
  await login(page, 'teacher1');
  await page.goto('/courses/CS101');
  await page.getByTestId('add-activity-0').first().click();
  await expect(page.getByRole('dialog', { name: 'Add an activity or resource' })).toBeVisible();
  await page.getByTestId('choose-PAGE').click();
  await page.getByLabel('Name').fill(pageName);
  await page.getByLabel('Content', { exact: true }).fill('Bring your laptop.\nBe on time.');
  await page.getByRole('button', { name: 'Save and display' }).click();
  await expect(page.getByRole('heading', { name: pageName })).toBeVisible();

  await page.goto('/courses/CS101');
  await page.getByTestId('add-activity-0').first().click();
  await page.getByTestId('choose-QUIZ').click();
  await page.getByLabel('Name').fill(quizName);
  await page.getByRole('button', { name: 'Save and display' }).click();
  await expect(page.getByRole('heading', { name: quizName })).toBeVisible();
  await page.getByRole('button', { name: '+ True/false' }).click();
  await page.getByLabel('Question text').fill('Java runs on the JVM.');
  await page.getByTestId('save-questions').click();
  await expect(page.getByRole('status')).toContainText('The questions were saved.');

  await login(page, 'student3');
  await page.goto('/courses/CS101');
  await page.getByRole('link', { name: quizName }).click();
  await page.getByTestId('start-attempt').click();
  await page.getByRole('radio', { name: 'True' }).check();
  await expect(page.getByText('Answers saved')).toBeVisible();
  await page.getByTestId('finish-attempt').click();
  await page.getByTestId('confirm-finish').click();
  await expect(page.getByTestId('attempt-grade')).toContainText('10 / 10');
  await expect(page.getByText('Correct', { exact: true }).first()).toBeVisible();
});

test('student4 starts a forum discussion and the teacher’s reply reaches them', async ({ page }) => {
  const forum = `Questions ${run}`;
  await login(page, 'teacher1');
  await page.goto(`/courses/CS101/activities/new?type=FORUM&section=1`);
  await page.getByLabel('Name').fill(forum);
  await page.getByRole('button', { name: 'Save and display' }).click();
  await expect(page.getByRole('heading', { name: forum })).toBeVisible();

  await login(page, 'student4');
  await page.goto('/courses/CS101');
  await page.getByRole('link', { name: forum }).click();
  await page.getByText('Add a new discussion topic').click();
  await page.getByLabel('Subject').fill(`Office hours ${run}`);
  await page.getByLabel('Message').fill('When can we come by?');
  await page.getByRole('button', { name: 'Post to forum' }).click();
  await expect(page.getByRole('heading', { name: `Office hours ${run}` })).toBeVisible();

  await login(page, 'teacher1');
  await page.getByTestId('notification-bell').click();
  await page.getByRole('dialog', { name: 'Notifications' }).getByText(`Office hours ${run}`).first().click();
  await page.getByRole('button', { name: 'Reply' }).first().click();
  await page.getByLabel('Your reply').fill('Tuesdays 14:00.');
  await page.getByRole('button', { name: 'Post reply' }).click();
  await expect(page.getByText('Tuesdays 14:00.')).toBeVisible();

  await login(page, 'student4');
  await page.goto('/notifications');
  await expect(page.getByTestId('notification-list')).toContainText(`Ayse Yilmaz replied in “Office hours ${run}”`);
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByTestId('unread-total')).toHaveText('Everything is read.');
});

test('a teacher puts a file from private files into a file resource; a student downloads it', async ({ page }) => {
  const resource = `Slides ${run}`;
  const file = `slides-${run}.txt`;
  await login(page, 'teacher1');
  await page.goto('/files');
  await page.getByTestId('private-upload').setInputFiles({ name: file, mimeType: 'text/plain', buffer: Buffer.from('Week 1 slides') });
  await expect(page.getByTestId(`file-${file}`)).toBeVisible();

  await page.goto(`/courses/CS101/activities/new?type=RESOURCE&section=1`);
  await page.getByLabel('Name').fill(resource);
  await page.getByRole('button', { name: 'Save and display' }).click();
  await page.getByTestId('pick-private').click();
  await page.getByRole('checkbox', { name: new RegExp(file) }).check();
  await page.getByTestId('add-private').click();
  await expect(page.getByTestId('resource-file-list')).toContainText(file);

  await login(page, 'student3');
  await page.goto('/courses/CS101');
  await page.getByRole('link', { name: resource }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: file }).click();
  expect((await download).suggestedFilename()).toBe(file);
});

test('a teacher adds a course event; student3 sees it and adds an own weekly event', async ({ page }) => {
  const event = `Review session ${run}`;
  await login(page, 'teacher1');
  await page.goto('/calendar');
  await page.getByTestId('new-event').click();
  await page.getByLabel('Type of event').selectOption('COURSE');
  await page.getByRole('combobox', { name: /^Course/ }).selectOption('CS101');
  await page.getByLabel('Event title').fill(event);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('calendar-list')).toContainText(event);

  await login(page, 'student3');
  await page.goto('/calendar');
  await expect(page.getByTestId('calendar-list')).toContainText(event);
  await page.getByTestId('new-event').click();
  await page.getByLabel('Event title').fill(`Study ${run}`);
  await page.getByLabel('Repeat weekly').check();
  await page.getByLabel('Events in all').fill('3');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toContainText('3 weekly events were added.');
  await page.getByTestId('calendar-list').getByRole('button', { name: `Study ${run}` }).first().click();
  await expect(page.getByTestId('event-details')).toContainText('One of 3 weekly events');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete the whole series' }).click();
  await expect(page.getByRole('status')).toContainText('The event was deleted.');
});
