// Performance KPIs of the new system, the counterpart of moodle-perf.js (same KPIs, users, data and sample sizes).
// k6 script; see docs/kpi/performance.md for how to run it.
//
//   k6 run -e MODE=baseline -e RUN=1 docs/kpi/performance/fig-perf.js
//   k6 run -e MODE=load     -e RUN=1 docs/kpi/performance/fig-perf.js
//
// Environment variables:
//   BASE_URL              default http://localhost:8081 (the fig-frontend nginx of infra/docker-compose.yml)
//   SAMPLE_USER_PASSWORD  password of the sample users (infra/.env)
//   MODE                  baseline | load
//   RUN                   run label used in the result file name
//   OUT_DIR               default docs/kpi/performance/results/fig
//
// A Moodle page is one HTML response. The new system's screen is static files (cached by the browser after the
// first visit) plus the API calls the screen makes, so a "page" here is those API calls, in the order and with the
// parallelism of frontend/src/pages/*.tsx: calls the screen makes one after the other add up, calls it makes at the
// same time (Promise.all) count with the slower one. Every call goes through nginx, as in the browser.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:8081';
const PASSWORD = __ENV.SAMPLE_USER_PASSWORD;
const MODE = __ENV.MODE || 'baseline';
const RUN = __ENV.RUN || '1';
const OUT_DIR = __ENV.OUT_DIR || 'docs/kpi/performance/results/fig';

// Sample data (the same as infra/sample-data in Moodle).
const COURSE = 'CS101';
const ASSIGNMENT_ID = 1;      // "Assignment 1" in CS101
const WARMUP = 5;
const SAMPLES = 30;

const tLogin = new Trend('perf_login', true);
const tCourse = new Trend('perf_course_page', true);
const tAssign = new Trend('perf_assign_page', true);
const tGrader = new Trend('perf_gradebook', true);
const tRest = new Trend('perf_rest_get_courses', true);
const tLoadCourse = new Trend('perf_load_course_page', true);
const errors = new Rate('perf_errors');
const loadRequests = new Counter('perf_load_requests');

export const options = MODE === 'load'
  ? {
      scenarios: {
        load: { executor: 'constant-vus', vus: 20, duration: '60s', gracefulStop: '10s' },
      },
      summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max', 'count'],
    }
  : {
      scenarios: {
        baseline: { executor: 'shared-iterations', vus: 1, iterations: 1, maxDuration: '15m' },
      },
      summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max', 'count'],
    };

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export function setup() {
  if (!PASSWORD) {
    fail('Set SAMPLE_USER_PASSWORD (see docs/kpi/performance.md).');
  }
  // Without a session the answer is 401; k6 must not count this expected answer as a failed request.
  const res = http.get(`${BASE}/api/identity/me`, { responseCallback: http.expectedStatuses(401) });
  if (res.status !== 401) {
    fail(`New system not reachable at ${BASE} (HTTP ${res.status}, expected 401 without a session).`);
  }
}

function ok(res, name, mustContain) {
  const passed = check(res, {
    [`${name} 200`]: (r) => r.status === 200,
    [`${name} contains "${mustContain}"`]: (r) => mustContain === undefined || (r.body || '').includes(mustContain),
  });
  errors.add(!passed);
  if (!passed) {
    console.warn(`${name}: HTTP ${res.status} ${(res.body || '').slice(0, 200)}`);
  }
  return res.timings.duration;
}

function get(jar, path, name, mustContain) {
  return ok(http.get(`${BASE}${path}`, { jar, headers: { Accept: 'application/json' }, tags: { name } }), name, mustContain);
}

/** Calls made at the same time: the page waits for the slower one. */
function parallel(jar, calls) {
  const responses = http.batch(calls.map(([path, name]) => ({
    method: 'GET', url: `${BASE}${path}`, params: { jar, headers: { Accept: 'application/json' }, tags: { name } },
  })));
  return Math.max(...responses.map((r, i) => ok(r, calls[i][1], calls[i][2])));
}

/**
 * Log in with a fresh cookie jar, as the login screen does: POST /api/identity/login, then /api/identity/me (the
 * session), then the dashboard's /api/course/my-courses. Returns {jar, ms}.
 */
function login(username) {
  const jar = new http.CookieJar();
  const post = http.post(`${BASE}/api/identity/login`, JSON.stringify({ username, password: PASSWORD }),
    { jar, headers: JSON_HEADERS, tags: { name: 'login_post' } });
  if (post.status !== 200) {
    errors.add(true);
    fail(`login failed for ${username} (HTTP ${post.status})`);
  }
  let ms = ok(post, 'login_post');
  ms += get(jar, '/api/identity/me', 'login_me', username);
  ms += get(jar, '/api/course/my-courses', 'login_dashboard');
  return { jar, ms };
}

/** Course screen (Course.tsx): course and access at the same time, then the assignment list. */
function coursePage(jar, name) {
  return parallel(jar, [[`/api/course/courses/${COURSE}`, `${name}_course`, COURSE],
    [`/api/course/courses/${COURSE}/access`, `${name}_access`, 'capabilities']])
    + get(jar, `/api/assignment/courses/${COURSE}/assignments`, `${name}_assignments`, 'Assignment 1');
}

/** Assignment screen for a student (AssignmentPage.tsx): assignment, access, then the submission status. */
function assignPage(jar) {
  return get(jar, `/api/assignment/assignments/${ASSIGNMENT_ID}`, 'assign_assignment', 'Assignment 1')
    + get(jar, `/api/course/courses/${COURSE}/access`, 'assign_access', 'capabilities')
    + get(jar, `/api/assignment/assignments/${ASSIGNMENT_ID}/submission`, 'assign_submission', 'status');
}

/** Grader report screen (Grades.tsx): access, then the report. */
function gradebook(jar) {
  return get(jar, `/api/course/courses/${COURSE}/access`, 'gradebook_access', 'capabilities')
    + get(jar, `/api/grading/courses/${COURSE}/report`, 'gradebook_report', 'Zeynep');
}

/**
 * PERF-05: the list of all courses. Moodle's core_course_get_courses with a token; here the category view, which
 * lists every course for the administrator, with an administrator session (the session cookie is the token).
 */
function rest(jar) {
  const res = http.get(`${BASE}/api/course/categories`, { jar, headers: { Accept: 'application/json' },
    tags: { name: 'rest_get_courses' } });
  const passed = check(res, {
    'rest 200': (r) => r.status === 200,
    // Moodle's answer has the 3 courses and the site course; the new system has no site course.
    'rest returns courses': (r) => r.json().reduce((n, c) => n + c.courses.length, 0) >= 3,
  });
  errors.add(!passed);
  return res.timings.duration;
}

function measure(trend, fn) {
  for (let i = 0; i < WARMUP; i++) fn();
  for (let i = 0; i < SAMPLES; i++) trend.add(fn());
}

let vuJar = null;

export default function () {
  if (MODE === 'load') {
    if (!vuJar) {
      vuJar = login(`student${((__VU - 1) % 5) + 1}`).jar;
    }
    tLoadCourse.add(coursePage(vuJar, 'load'));
    loadRequests.add(1);
    sleep(1);
    return;
  }

  measure(tLogin, () => login('student1').ms);
  const student = login('student1').jar;
  const teacher = login('teacher1').jar;
  const admin = login('admin').jar;
  measure(tCourse, () => coursePage(student, 'course'));
  measure(tAssign, () => assignPage(student));
  measure(tGrader, () => gradebook(teacher));
  measure(tRest, () => rest(admin));
}

export function handleSummary(data) {
  const pick = (name) => {
    const m = data.metrics[name];
    return m ? m.values : null;
  };
  const out = {
    system: 'fig',
    mode: MODE,
    run: RUN,
    finished: new Date().toISOString(),
    base_url: BASE,
    metrics: {
      perf_login: pick('perf_login'),
      perf_course_page: pick('perf_course_page'),
      perf_assign_page: pick('perf_assign_page'),
      perf_gradebook: pick('perf_gradebook'),
      perf_rest_get_courses: pick('perf_rest_get_courses'),
      perf_load_course_page: pick('perf_load_course_page'),
      perf_load_requests: pick('perf_load_requests'),
      perf_errors: pick('perf_errors'),
      http_req_failed: pick('http_req_failed'),
    },
  };
  const file = `${OUT_DIR}/${MODE}-run${RUN}.json`;
  const lines = Object.entries(out.metrics)
    .filter(([, v]) => v && v.med !== undefined)
    .map(([k, v]) => `${k.padEnd(24)} med ${v.med.toFixed(1)} ms   p95 ${v['p(95)'].toFixed(1)} ms   n=${v.count}`);
  return {
    [file]: JSON.stringify(out, null, 2),
    stdout: `\n${MODE} run ${RUN} -> ${file}\n${lines.join('\n')}\n` +
      `errors: ${out.metrics.perf_errors ? (out.metrics.perf_errors.rate * 100).toFixed(2) : 0}%\n`,
  };
}
