// What a real user does on the screens of both systems: Artillery runs one function per browser user.
// Both systems have the same steps with the same names. A step is the wait the user sees: from the click until the
// result is on the screen; typing and thinking are outside the steps.
//
// Environment (run_ui.py sets it): SAMPLE_USER_PASSWORD, USER_OFFSET, ITERATIONS, THINK_MS.
const PASSWORD = process.env.SAMPLE_USER_PASSWORD;
const OFFSET = Number(process.env.USER_OFFSET || 0);
const ITERATIONS = Number(process.env.ITERATIONS || 3);
const THINK_MS = Number(process.env.THINK_MS || 1000);
const KEY_DELAY_MS = 50; // typing speed

const COURSE = 'Introduction to Programming'; // CS101: every test user is a student
const ENROL_COURSE = 'Discrete Mathematics'; // MATH101: self enrolment, no prerequisite

// Artillery runs all users of an arrivalCount phase in one worker, so this gives every user another account.
let started = 0;
function nextUser() {
  started += 1;
  return `loaduser${String(OFFSET + started).padStart(4, '0')}`;
}

const think = (page) => page.waitForTimeout(THINK_MS);

async function type(field, text) {
  await field.click();
  await field.pressSequentially(text, { delay: KEY_DELAY_MS });
}

/** Clicks, then waits until the result shows. */
async function wait(test, name, click, result) {
  if (await result.isVisible()) throw new Error(`${name}: the result is on the screen before the click`);
  await test.step(name, async () => {
    await click.click();
    await result.waitFor({ state: 'visible' });
  });
}

// ---- the new system -------------------------------------------------------------------------------------------

async function figSignIn(page, test, user) {
  await page.goto('/login');
  await type(page.getByLabel('Username'), user);
  await type(page.getByLabel('Password'), PASSWORD);
  await wait(test, 'login', page.getByRole('button', { name: 'Log in' }), page.getByTestId('current-user'));
}

async function fig_login(page, vu, events, test) {
  const user = nextUser();
  for (let i = 0; i < ITERATIONS; i++) {
    await figSignIn(page, test, user);
    await think(page);
    await page.getByRole('button', { name: 'Log out' }).click();
    await page.getByRole('heading', { name: 'Log in' }).waitFor();
  }
}

async function fig_grade(page, vu, events, test) {
  await figSignIn(page, test, nextUser());
  for (let i = 0; i < ITERATIONS; i++) {
    await think(page);
    await wait(test, 'open_course', page.getByRole('link', { name: COURSE }),
      page.getByRole('link', { name: 'Grades' }));
    await think(page);
    await wait(test, 'open_grades', page.getByRole('link', { name: 'Grades' }),
      page.getByTestId('user-report').getByText('Assignment 1'));
    await think(page);
    await page.getByRole('link', { name: 'My courses' }).click();
  }
}

async function fig_enrol(page, vu, events, test) {
  await figSignIn(page, test, nextUser());
  await think(page);
  await wait(test, 'open_catalogue', page.getByRole('link', { name: 'Course categories' }),
    page.getByRole('link', { name: ENROL_COURSE }));
  await think(page);
  await wait(test, 'open_enrol_page', page.getByRole('link', { name: ENROL_COURSE }),
    page.getByRole('button', { name: 'Enrol me' }));
  await think(page);
  await wait(test, 'enrol', page.getByRole('button', { name: 'Enrol me' }),
    page.getByText('You are enrolled in MATH101'));
  await think(page);
  await wait(test, 'see_my_course', page.getByRole('link', { name: 'My courses' }),
    page.getByRole('link', { name: ENROL_COURSE }));
  await think(page);
}

// ---- Moodle ---------------------------------------------------------------------------------------------------

const dashboard = (page) => page.getByRole('menuitem', { name: 'Dashboard' });
// The course list of the dashboard.
const myCourse = (page, name) => page.locator('[data-region="myoverview"]').getByRole('link', { name }).first();
// The tab of a course page; the entry of the closed user menu with the same name is hidden.
const gradesTab = (page) => page.getByRole('menuitem', { name: 'Grades' });

async function moodleSignIn(page, test, user) {
  await page.goto('/login/index.php');
  // Moodle's scripts replace the password field after the page shows: what is typed before that is lost.
  await page.waitForFunction(() => window.M?.util?.pending_js?.length === 0);
  await page.locator('#username').fill(''); // filled in with the last username after a log out
  await type(page.locator('#username'), user);
  await type(page.locator('#password'), PASSWORD);
  await wait(test, 'login', page.locator('#loginbtn'), page.locator('#user-menu-toggle'));
}

async function moodle_login(page, vu, events, test) {
  const user = nextUser();
  for (let i = 0; i < ITERATIONS; i++) {
    await moodleSignIn(page, test, user);
    await think(page);
    // Log out through the user menu, as a user does.
    await page.locator('#user-menu-toggle').click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await page.locator('#loginbtn').waitFor();
  }
}

async function moodle_grade(page, vu, events, test) {
  await moodleSignIn(page, test, nextUser());
  for (let i = 0; i < ITERATIONS; i++) {
    await think(page);
    await wait(test, 'open_course', myCourse(page, COURSE), gradesTab(page));
    await think(page);
    await wait(test, 'open_grades', gradesTab(page), page.getByRole('table').getByText('Assignment 1').first());
    await think(page);
    await dashboard(page).click();
  }
}

async function moodle_enrol(page, vu, events, test) {
  await moodleSignIn(page, test, nextUser());
  await think(page);
  // Moodle lists only the categories first: reaching the course takes a second click, which is part of this step.
  await test.step('open_catalogue', async () => {
    await page.goto('/course/index.php');
    await page.getByRole('link', { name: 'Engineering' }).click();
    await page.getByRole('link', { name: ENROL_COURSE }).first().waitFor();
  });
  await think(page);
  await wait(test, 'open_enrol_page', page.getByRole('link', { name: ENROL_COURSE }).first(),
    page.getByRole('button', { name: 'Enrol me' }));
  await think(page);
  await wait(test, 'enrol', page.getByRole('button', { name: 'Enrol me' }),
    page.getByText('You are enrolled in the course'));
  await think(page);
  await wait(test, 'see_my_course', dashboard(page), myCourse(page, ENROL_COURSE));
  await think(page);
}

module.exports = {
  fig_login, fig_grade, fig_enrol, moodle_login, moodle_grade, moodle_enrol,
  figSignIn, moodleSignIn, // record_modules.js
  wait, // test_flows.js
};
