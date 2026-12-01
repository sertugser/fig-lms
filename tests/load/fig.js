// Load flows of the new system: the API calls its screens make (frontend/src/pages/*.tsx).
//   k6 run -e FLOW=login tests/load/fig.js        (variables: lib.js)
import http from 'k6/http';
import { checkSetup, iterate, options as loadOptions, PASSWORD, handleSummary } from './lib.js';

export { handleSummary };
export const options = loadOptions();

const BASE = __ENV.BASE_URL || 'http://localhost:8081';
const COURSE = 'CS101'; // every test user is a student here
const ENROL_COURSE = 'MATH101'; // no prerequisite; self enrolment is turned on by seed-fig.js

/** Sends one request and adds its time to the flow. */
function call(flow, method, path, name, body, headers, expected = 200, mustContain = '') {
  const res = http.request(method, `${BASE}${path}`, body, {
    jar: flow.jar,
    headers: { Accept: 'application/json', ...headers },
    tags: { name },
  });
  flow.ms += res.timings.duration;
  flow.ok = flow.ok && res.status === expected && String(res.body).includes(mustContain);
  return res;
}

const system = {
  /** As the login screen: log in, read the session, load "My courses". */
  signIn(user) {
    const flow = { ok: true, ms: 0, jar: new http.CookieJar() };
    call(flow, 'POST', '/api/identity/login', 'login_post', JSON.stringify({ username: user, password: PASSWORD }),
      { 'Content-Type': 'application/json' });
    if (flow.ok) {
      call(flow, 'GET', '/api/identity/me', 'login_me', null, {}, 200, user);
      call(flow, 'GET', '/api/course/my-courses', 'login_dashboard', null, {});
    }
    return flow;
  },

  /** The student's own grades in CS101. */
  grade({ jar, user }) {
    const flow = { ok: true, ms: 0, jar };
    call(flow, 'GET', `/api/course/courses/${COURSE}/access`, 'grade_access', null, {}, 200, 'capabilities');
    call(flow, 'GET', `/api/grading/courses/${COURSE}/users/${user}`, 'grade_report', null, {}, 200, 'Assignment 1');
    return flow;
  },

  /** Course registration: open the course, enrol, see it in "My courses". */
  enrol({ jar }) {
    const flow = { ok: true, ms: 0, jar };
    call(flow, 'GET', `/api/course/courses/${ENROL_COURSE}`, 'enrol_course', null, {}, 200, ENROL_COURSE);
    const token = (jar.cookiesForURL(BASE)['XSRF-TOKEN'] || [''])[0];
    call(flow, 'POST', `/api/course/courses/${ENROL_COURSE}/self-enrolment`, 'enrol_post', '{}',
      { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token) }, 201);
    call(flow, 'GET', '/api/course/my-courses', 'enrol_dashboard', null, {}, 200, ENROL_COURSE);
    return flow;
  },
};

export function setup() {
  checkSetup(system);
}

export default function () {
  iterate(system);
}
