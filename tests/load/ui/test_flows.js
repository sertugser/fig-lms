// node --test tests/load/ui/test_flows.js   (after npm ci in this folder)
const assert = require('node:assert');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
process.env.SAMPLE_USER_PASSWORD = 'test-pass';
const { moodleSignIn, wait } = require('./flows');

const steps = { step: (name, work) => work() };

// What the login page of Moodle does: it fills in the last username (after a log out), and its scripts replace the
// password field a moment after the page shows.
const MOODLE_LOGIN = `<input id="username" value="loaduser0001"><input id="password" type="password">
<button id="loginbtn" onclick="if (username.value === 'loaduser0001'
  && document.querySelector('#password').value === 'test-pass')
  document.body.insertAdjacentHTML('beforeend', '<button id=user-menu-toggle>me</button>')">Log in</button>
<script>
  window.M = { util: { pending_js: ['togglesensitive'] } };
  setTimeout(() => {
    const field = document.createElement('input');
    Object.assign(field, { id: 'password', type: 'password' });
    document.querySelector('#password').replaceWith(field);
    M.util.pending_js.length = 0;
  }, 900);
</script>`;
let browser;
let page;

before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
});
after(() => browser.close());

test('a step ends when the result of the click shows', async () => {
  await page.setContent(`<button onclick="document.body.insertAdjacentHTML('beforeend', '<a href=#>Grades</a>')">
    Open</button>`);

  await wait(steps, 'open_course', page.getByRole('button'), page.getByRole('link', { name: 'Grades' }));

  assert.strictEqual(await page.getByRole('link', { name: 'Grades' }).count(), 1);
});

test('a result that is on the screen before the click is refused: the step would measure no wait', async () => {
  await page.setContent('<button>Open</button><a href="#">Grades</a>');

  await assert.rejects(
    wait(steps, 'open_course', page.getByRole('button'), page.getByRole('link', { name: 'Grades' })),
    /open_course: the result is on the screen before the click/,
  );
});

test('signing in to Moodle works with a filled in username and scripts that are still loading', async () => {
  const context = await browser.newContext({ baseURL: 'http://moodle.test' });
  const login = await context.newPage();
  login.setDefaultTimeout(5000);
  await login.route('**/login/index.php', (route) => route.fulfill({ contentType: 'text/html', body: MOODLE_LOGIN }));

  await moodleSignIn(login, steps, 'loaduser0001');

  await context.close();
});
