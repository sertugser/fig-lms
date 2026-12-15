import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// The screens added after the demo: course announcements (REQ-CRS-11), advisor approval (REQ-ADV-10), the calendar,
// the profile and settings pages, and the Turkish interface. Runs after demo.spec.ts and leaves CS101, CS201 and the
// students of the demo alone: the approval flow uses MATH101 and student2.

const backend = process.env.FIG_BACKEND_URL ?? 'http://localhost:8080';
const password = process.env.SAMPLE_USER_PASSWORD ?? '';
const run = Date.now().toString(36);

test.describe.configure({ mode: 'serial' });

async function login(page: Page, username: string) {
  // Log out whoever is logged in: the login page sends a logged-in user to their dashboard.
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

/** The main menu: other links on a page may have the same name (an empty dashboard links to the categories too). */
const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' });

async function asAdmin(request: APIRequestContext, path: string, data: object) {
  const response = await request.fetch(`${backend}${path}`, {
    method: 'PUT',
    data,
    headers: { Authorization: 'Basic ' + Buffer.from(`admin:${password}`).toString('base64') },
  });
  expect(response.ok(), `PUT ${path}: ${response.status()}`).toBeTruthy();
}

test.beforeAll(() => {
  expect(password, 'SAMPLE_USER_PASSWORD must be set').not.toBe('');
});

test('the teacher posts an announcement; the student reads it on the course page and the dashboard', async ({ page }) => {
  const subject = `Room change ${run}`;
  await login(page, 'teacher1');
  await page.goto('/courses/CS101');
  await page.getByText('New announcement').click();
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Message').fill('The lab is in room C3 this week.');
  await page.getByRole('button', { name: 'Post announcement' }).click();
  await expect(page.getByRole('status')).toContainText('The announcement was posted.');

  await login(page, 'student1');
  await expect(page.getByRole('heading', { name: 'Latest announcements' })).toBeVisible();
  await expect(page.getByRole('heading', { name: subject })).toBeVisible();
  await page.goto('/courses/CS101');
  await expect(page.getByRole('heading', { name: subject })).toBeVisible();
  await expect(page.getByText('New announcement')).toHaveCount(0);
});

test('a course that needs approval: the student asks, the advisor approves, then the student enrols', async ({ page, request }) => {
  await asAdmin(request, '/api/course/courses/MATH101/self-enrolment', { enabled: true });
  await asAdmin(request, '/api/advising/courses/MATH101/approval', { required: true });

  await login(page, 'student2');
  await page.goto('/courses/MATH101');
  await expect(page.getByText('needs your advisor’s approval')).toBeVisible();
  await page.getByRole('button', { name: 'Ask my advisor' }).click();
  await expect(page.getByTestId('approval-state')).toHaveText('Your request is waiting for your advisor.');

  await login(page, 'teacher1');
  await expect(page.getByText(/approval requests? (is|are) waiting for your decision/)).toBeVisible();
  await page.getByRole('link', { name: 'Open approvals' }).click();
  const request2 = page.locator('article', { hasText: 'student2 asks to enrol in MATH101' });
  await request2.getByLabel('Note for the student (optional)').fill('Approved for this term.');
  await request2.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status')).toContainText('The request was approved.');

  await login(page, 'student2');
  await page.goto('/courses/MATH101');
  await expect(page.getByTestId('approval-state')).toContainText('approved');
  await page.getByRole('button', { name: 'Enrol me' }).click();
  await expect(page.getByRole('status')).toContainText('You are enrolled in MATH101');

  await asAdmin(request, '/api/advising/courses/MATH101/approval', { required: false });
});

test('the calendar, the profile and the settings open from the menu', async ({ page }) => {
  await login(page, 'student3');
  await menu(page).getByRole('link', { name: 'Calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: 'Today' }).click();

  await page.getByTestId('current-user').click();
  await expect(page.getByTestId('profile-username')).toHaveText('student3');
  await page.getByRole('link', { name: /^Settings/ }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
});

test('the study plan shows the completed terms and the whole curriculum', async ({ page }) => {
  await login(page, 'student1');
  await menu(page).getByRole('link', { name: 'My study plan' }).click();
  await expect(page.getByTestId('curriculum-progress')).toContainText('6 of 54 credits completed');
  await expect(page.getByTestId('past-2026-FALL')).toContainText('CS101');
  const cs101 = page.getByTestId('curriculum').getByRole('row', { name: /^CS101 / });
  await expect(cs101).toContainText('Completed');
  await expect(cs101).toContainText('grade 85');
  await expect(page.getByTestId('curriculum').getByRole('row')).toHaveCount(11);
});

test('the interface switches to Turkish and back, and keeps the choice', async ({ page }) => {
  await login(page, 'student3');
  await page.goto('/settings');
  await page.getByText('Türkçe', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Derslerim' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('tr');

  await page.reload();
  await expect(page.getByRole('link', { name: 'Ders planım', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Ders planım', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ders planım' })).toBeVisible();

  await page.goto('/settings');
  await page.getByText('English', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
});

test('the admin adds a course, assigns a teacher and a student, and sets its prerequisites and credits', async ({ page }) => {
  const code = `NEW${run}`.toUpperCase();
  await login(page, 'admin');
  await menu(page).getByRole('link', { name: 'Course categories' }).click();
  await page.getByRole('link', { name: 'Add a course' }).click();
  await page.getByLabel('Full name').fill(`New course ${run}`);
  await page.getByLabel('Short name').fill(code);
  await page.getByRole('button', { name: 'Create course' }).click();
  await expect(page.getByRole('heading', { name: 'Participants', level: 1 })).toBeVisible();

  await page.getByLabel('Username').fill('teacher2');
  await page.getByLabel('Role').selectOption('EDITING_TEACHER');
  await page.getByRole('button', { name: 'Enrol', exact: true }).click();
  await expect(page.getByTestId('participant-teacher2')).toContainText('Teacher');
  await page.getByLabel('Username').fill('student3');
  await page.getByLabel('Role').selectOption('STUDENT');
  await page.getByRole('button', { name: 'Enrol', exact: true }).click();
  const student = page.getByTestId('participant-student3');
  await expect(student).toContainText('Active');
  await student.getByRole('button', { name: 'Suspend' }).click();
  await expect(student).toContainText('Suspended');
  await student.getByRole('button', { name: 'Reactivate' }).click();
  await expect(student).toContainText('Active');

  await page.getByRole('link', { name: code }).click();
  await page.getByRole('link', { name: 'Course settings' }).click();
  await page.getByRole('checkbox', { name: /CS101/ }).check();
  await page.getByRole('button', { name: 'Save prerequisites' }).click();
  await expect(page.getByText('The prerequisites are saved.')).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Credits' }).fill('5');
  await page.getByRole('button', { name: 'Save credits' }).click();
  await expect(page.getByText('The credits are saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('checkbox', { name: /CS101/ })).toBeChecked();
  await expect(page.getByRole('spinbutton', { name: 'Credits' })).toHaveValue('5');

  await login(page, 'teacher2');
  await page.goto(`/courses/${code}`);
  await expect(page.getByRole('link', { name: 'Participants' })).toBeVisible();
});

test('the admin adds a user and suspends them, and the user can no longer log in', async ({ page }) => {
  const username = `user${run}`;
  const newPassword = 'Fig-Users-2026!';
  await login(page, 'admin');
  await menu(page).getByRole('link', { name: 'Users' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(newPassword);
  await page.getByLabel('First name').fill('New');
  await page.getByLabel('Last name').fill('User');
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByRole('button', { name: 'Create user' }).click();
  const row = page.getByTestId(`user-${username}`);
  await expect(row).toContainText('Active');
  await row.getByRole('button', { name: 'Suspend' }).click();
  await expect(row).toContainText('Suspended');

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(newPassword);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid login');
});

/** A moment {@code days} from now as the value of a datetime-local input. */
function localInput(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const newCourse = () => `NEW${run}`.toUpperCase();

test('the teacher edits an assignment and gives one student an extension, a lock and own dates', async ({ page }) => {
  const code = newCourse();
  await login(page, 'teacher2');
  await page.goto(`/courses/${code}/assignments/new`);
  await page.getByLabel('Assignment name').fill(`Essay ${run}`);
  await page.getByRole('button', { name: 'Save and display' }).click();
  await page.getByRole('link', { name: 'Edit settings' }).click();
  await page.getByLabel('Assignment name').fill(`Essay ${run} v2`);
  await page.getByRole('button', { name: 'Save and display' }).click();
  await expect(page.getByRole('heading', { name: `Essay ${run} v2`, level: 1 })).toBeVisible();

  await page.goto(`${page.url()}/submissions/student3`);
  const settings = page.getByRole('region', { name: 'This student only' });
  await settings.getByLabel('Extension until').fill(localInput(14));
  await settings.getByRole('button', { name: 'Grant extension' }).click();
  await expect(page.getByText('The extension is saved.')).toBeVisible();
  await settings.getByLabel('Prevent submission changes').check();
  await expect(page.getByText('The submission is locked.')).toBeVisible();
  await settings.getByLabel('Due date').fill(localInput(3));
  await settings.getByRole('button', { name: 'Save own dates' }).click();
  await expect(page.getByText('The student’s own dates are saved.')).toBeVisible();
});

test('the gradebook: a category, a manual item with its weight, and one student’s grade', async ({ page }) => {
  const code = newCourse();
  await login(page, 'teacher2');
  await page.goto(`/courses/${code}/grades`);
  await page.getByRole('link', { name: 'Gradebook setup' }).click();

  const category = page.getByRole('form', { name: 'Add category' });
  await category.getByLabel('New category').fill('Labs');
  await category.getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByText('The category is added.')).toBeVisible();

  const item = page.getByRole('form', { name: 'Add grade item' });
  await item.getByLabel('New grade item').fill('Participation');
  await item.getByLabel('Maximum').fill('10');
  await item.getByRole('button', { name: 'Add grade item' }).click();
  await expect(page.getByText('The grade item is added.')).toBeVisible();

  const row = page.getByTestId('grade-item-Participation');
  await row.getByLabel('Weight').fill('2');
  await row.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('The grade item is saved.')).toBeVisible();

  const one = page.getByRole('form', { name: 'One student’s grade' });
  await one.getByLabel('Grade item').selectOption({ label: 'Participation' });
  await one.getByRole('combobox', { name: /^Student/ }).selectOption('student3');
  await one.getByLabel('Grade', { exact: true }).fill('8');
  await one.getByRole('button', { name: 'Save grade' }).click();
  await expect(page.getByText('The grade is saved.')).toBeVisible();

  await page.goto(`/courses/${code}/grades`);
  await expect(page.getByTestId('grader-report')).toContainText('Participation');
});

test('course completion: the teacher sets self completion, the student completes the course, the report shows it', async ({ page }) => {
  const code = newCourse();
  await login(page, 'teacher2');
  await page.goto(`/courses/${code}/settings`);
  await page.getByLabel('New criterion').selectOption('SELF');
  await page.getByRole('button', { name: 'Add criterion' }).click();
  await page.getByRole('button', { name: 'Save completion' }).click();
  await expect(page.getByText('Course completion is saved.')).toBeVisible();

  await login(page, 'student3');
  await page.goto(`/courses/${code}`);
  await page.getByRole('button', { name: 'I have completed this course' }).click();
  await expect(page.getByRole('heading', { name: 'You completed this course' })).toBeVisible();

  await login(page, 'teacher2');
  await page.goto(`/courses/${code}`);
  await page.getByRole('link', { name: 'Course completion' }).click();
  await expect(page.getByTestId('completion-student3')).toContainText('Complete');
});

test('the admin adds, moves and deletes a category; a student sees the prerequisites before enrolling', async ({ page }) => {
  const name = `Dept ${run}`;
  await login(page, 'admin');
  await menu(page).getByRole('link', { name: 'Course categories' }).click();
  await page.getByRole('link', { name: 'Manage categories' }).click();
  const add = page.getByRole('form', { name: 'Add a category' });
  await add.getByLabel('Category name').fill(name);
  await add.getByRole('button', { name: 'Add a category' }).click();
  await expect(page.getByText(`${name} is added.`)).toBeVisible();

  const row = page.getByTestId(`manage-category-${name}`);
  await row.getByLabel(`New place of ${name}`).selectOption({ label: 'Engineering' });
  await row.getByRole('button', { name: 'Move' }).click();
  await expect(page.getByText(`${name} is moved.`)).toBeVisible();
  await page.getByTestId(`manage-category-${name}`).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(`${name} is deleted.`)).toBeVisible();

  await login(page, 'student4');
  await page.goto('/courses/CS201');
  await expect(page.getByTestId('prerequisite-info')).toContainText('CS101');
  await expect(page.getByTestId('prerequisite-info')).toContainText('not completed yet');
});

test('the admin adds a course with Moodle’s settings; a forced language shows its pages in Turkish', async ({ page }) => {
  const code = `OPT${run}`.toUpperCase();
  await login(page, 'admin');
  await page.goto('/admin/courses/new');
  await page.getByLabel('Full name').fill(`Options ${run}`);
  await page.getByLabel('Short name').fill(code);
  await page.getByLabel('Course summary').fill('A course with every setting.');
  await page.getByRole('combobox', { name: /^Format/ }).selectOption('WEEKS');
  await page.getByLabel('Number of sections').fill('2');
  await page.getByLabel('Force language').selectOption('tr');
  await page.getByLabel('Your word for "Teacher"').fill('Instructor');
  await page.getByLabel('Tags', { exact: false }).fill('ai, data');
  await page.getByRole('button', { name: 'Create course' }).click();

  // The course forces Turkish: its pages are in Turkish although the admin uses English.
  await expect(page.getByRole('heading', { name: 'Katılımcılar', level: 1 })).toBeVisible();
  await page.goto(`/courses/${code}`);
  await expect(page.getByText('A course with every setting.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Etiketler' })).toContainText('ai');
  await expect(page.getByText('Instructor: Admin User')).toBeVisible();
  await expect(page.getByTestId('section-0')).toContainText('Genel');
  await expect(page.locator('[data-testid^="section-"]')).toHaveCount(3);
  // Leaving the course gives the admin's own language back.
  await page.getByRole('banner').getByRole('link', { name: 'Ders planları' }).click();
  await expect(page.getByRole('heading', { name: 'Study plans' })).toBeVisible();
});

test('the teacher names, hides and adds sections, and makes a group that filters the participants', async ({ page }) => {
  const code = newCourse();
  await login(page, 'teacher2');
  await page.goto(`/courses/${code}`);
  await page.getByRole('button', { name: 'Add a section' }).click();
  await expect(page.getByText('A section is added.')).toBeVisible();
  const first = page.getByTestId('section-1');
  await first.getByText('Edit Section 1').click();
  await first.getByLabel('Section name').fill('Week one');
  await first.getByRole('button', { name: 'Save section' }).click();
  await expect(page.getByTestId('section-1')).toContainText('Week one');
  await page.getByTestId('section-1').getByRole('button', { name: 'Hide' }).click();
  await expect(page.getByTestId('section-1')).toContainText('Hidden from students');

  await page.getByRole('link', { name: 'Groups' }).click();
  const add = page.getByRole('form', { name: 'Add a group' });
  await add.getByLabel('Group name').fill('Team A');
  await add.getByRole('button', { name: 'Add a group' }).click();
  const team = page.getByTestId('group-Team A');
  await team.getByRole('checkbox', { name: /student3/ }).check();
  await team.getByRole('button', { name: 'Save members' }).click();
  await expect(page.getByText('The members of Team A are saved.')).toBeVisible();

  await page.goto(`/courses/${code}/participants`);
  await page.getByLabel('Group').selectOption({ label: 'Team A' });
  await expect(page.getByTestId('participants').getByRole('row')).toHaveCount(2);
  await expect(page.getByTestId('participant-student3')).toContainText('Team A');

  await login(page, 'student3');
  await page.goto(`/courses/${code}`);
  await expect(page.getByTestId('section-0')).toBeVisible();
  await expect(page.getByTestId('section-1')).toHaveCount(0);
});
