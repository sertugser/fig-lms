// One example screen recording per module that the load tests do not cover: assignment (with files), advising and
// planning. Login, enrolment and grades are recorded by `run_ui.py record`. A demonstration, not a measurement.
//
//   node tests/load/ui/record_modules.js <output folder> [scenario ...]
//
// Needs both running systems with the sample data; changes them (run ./reset.sh afterwards).
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../../..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, 'infra/.env'), 'utf8').split(/\r?\n/)
  .filter((line) => line.includes('=') && !line.startsWith('#'))
  .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]));
process.env.SAMPLE_USER_PASSWORD = env.SAMPLE_USER_PASSWORD;
const { figSignIn, moodleSignIn } = require('./flows');

const BASE = {
  moodle: `http://localhost:${env.MOODLE_PORT || 8000}`,
  fig: `http://localhost:${env.FIG_PORT || 8081}`,
};
const SIZE = { width: 1440, height: 900 };
const ASSIGNMENT = 'Recorded assignment';
const FILE = { name: 'program.txt', mimeType: 'text/plain', buffer: Buffer.from('print("hello")\n') };
const steps = { step: (name, work) => work() };
const pause = (page, ms = 1200) => page.waitForTimeout(ms);

// A ring where the pointer clicks, so that a viewer of the video can follow.
function showClicks() {
  document.addEventListener('mousedown', (event) => {
    const ring = document.createElement('div');
    ring.style.cssText = `position:fixed;left:${event.clientX - 22}px;top:${event.clientY - 22}px;width:36px;`
      + 'height:36px;border:5px solid #e11d48;border-radius:50%;pointer-events:none;z-index:2147483647';
    document.documentElement.appendChild(ring);
    setTimeout(() => ring.remove(), 700);
  }, true);
}

async function typeSlowly(field, text) {
  await field.click();
  await field.pressSequentially(text, { delay: 50 });
}

async function moodleLogOut(page) {
  await page.locator('#user-menu-toggle').click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await page.locator('#loginbtn').waitFor();
}

const scenarios = {
  // Teacher adds an assignment, a student submits a file.
  assignment: {
    async fig(page) {
      await figSignIn(page, steps, 'teacher1');
      await pause(page);
      await page.getByRole('link', { name: 'Introduction to Programming' }).click();
      await pause(page);
      await page.getByRole('link', { name: 'Add an assignment' }).click();
      await typeSlowly(page.getByLabel('Assignment name'), ASSIGNMENT);
      await pause(page);
      await page.getByRole('button', { name: 'Save and display' }).click();
      await page.getByRole('heading', { name: ASSIGNMENT }).waitFor();
      await pause(page, 2000);
      await page.getByRole('button', { name: 'Log out' }).click();
      await figSignIn(page, steps, 'student1');
      await pause(page);
      await page.getByRole('link', { name: 'Introduction to Programming' }).click();
      await pause(page);
      // The course page lists a coming assignment twice: in the card on top and in its section.
      await page.getByRole('link', { name: ASSIGNMENT }).first().click();
      await pause(page);
      await page.getByRole('button', { name: 'Add submission' }).click();
      await page.getByLabel('File submissions').setInputFiles(FILE);
      await pause(page);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByTestId('status').getByText('Submitted for grading').waitFor();
    },
    async moodle(page) {
      await moodleSignIn(page, steps, 'teacher1');
      await pause(page);
      // The form that "Add an activity > Assignment" of CS101 opens.
      await page.goto('/course/modedit.php?add=assign&course=2&section=1&return=0&sr=0');
      await typeSlowly(page.locator('#id_name'), ASSIGNMENT);
      await pause(page);
      await page.locator('#id_submitbutton').click();
      await page.getByRole('heading', { name: ASSIGNMENT }).waitFor();
      await pause(page, 2000);
      await moodleLogOut(page);
      await moodleSignIn(page, steps, 'student1');
      await pause(page);
      await page.locator('[data-region="myoverview"]').getByRole('link', { name: 'Introduction to Programming' })
        .first().click();
      await pause(page);
      await page.getByRole('main').getByRole('link', { name: ASSIGNMENT }).first().click();
      await pause(page);
      await page.getByRole('button', { name: 'Add submission' }).click();
      await page.locator('.filemanager .fp-btn-add').first().click();
      await page.locator('.file-picker').getByText('Upload a file').first().click();
      await page.locator('.file-picker input[type="file"]').setInputFiles(FILE);
      await pause(page);
      await page.getByRole('button', { name: 'Upload this file' }).click();
      await page.locator('.filemanager').getByText(FILE.name).first().waitFor();
      await pause(page);
      await page.locator('#id_submitbutton').click();
      await page.getByText('Submitted for grading').first().waitFor();
    },
  },
  // A student who has not completed CS101 tries to enrol in CS201, which requires it (MDL-22648).
  advising: {
    async fig(page) {
      await figSignIn(page, steps, 'student4');
      await pause(page);
      await page.getByRole('link', { name: 'Course categories' }).click();
      await pause(page);
      await page.getByRole('link', { name: 'Data Structures' }).click();
      await pause(page);
      await page.getByRole('button', { name: 'Enrol me' }).click();
      await page.getByRole('alert').getByText('PREREQUISITES_MISSING').waitFor();
    },
    async moodle(page) {
      await moodleSignIn(page, steps, 'student4');
      await pause(page);
      await page.goto('/course/index.php');
      await page.getByRole('link', { name: 'Engineering' }).click();
      await pause(page);
      await page.getByRole('link', { name: 'Data Structures' }).first().click();
      await pause(page);
      await page.getByRole('button', { name: 'Enrol me' }).click();
      await page.getByText('You are enrolled in the course').waitFor();
    },
  },
  // The study planner is new: Moodle has no such screen.
  planning: {
    async fig(page) {
      await figSignIn(page, steps, 'student3');
      await pause(page);
      await page.getByRole('link', { name: 'My study plan' }).click();
      await page.locator('[data-testid^="term-"]').first().waitFor();
      await pause(page, 2000);
      await page.mouse.wheel(0, 600);
    },
  },
};

async function main() {
  const [out, ...wanted] = process.argv.slice(2);
  if (!out) throw new Error('usage: node record_modules.js <output folder> [scenario ...]');
  const browser = await chromium.launch();
  let failed = 0;
  for (const name of wanted.length ? wanted : Object.keys(scenarios)) {
    for (const [system, run] of Object.entries(scenarios[name])) {
      const folder = path.join(out, `${system}-${name}`);
      const context = await browser.newContext({
        baseURL: BASE[system], viewport: SIZE, recordVideo: { dir: folder, size: SIZE }, locale: 'en-US',
      });
      await context.addInitScript(showClicks);
      const page = await context.newPage();
      page.setDefaultTimeout(60000);
      try {
        await run(page);
        await pause(page, 3000);
        await page.screenshot({ path: path.join(folder, 'end.png') });
        console.log(`Saved: ${system}-${name}`);
      } catch (error) {
        failed += 1;
        await page.screenshot({ path: path.join(folder, 'failed.png') });
        console.log(`FAILED: ${system}-${name} at ${page.url()}\n${error.message.slice(0, 600)}`);
      }
      await context.close();
    }
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
}

main();
