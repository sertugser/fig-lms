// Load flows of Moodle: the same pages a browser loads (login as in docs/kpi/performance/moodle-perf.js).
//   k6 run -e FLOW=login tests/load/moodle.js        (variables: lib.js)
import http from 'k6/http';
import { checkSetup, iterate, options as loadOptions, PASSWORD, handleSummary } from './lib.js';

export { handleSummary };
export const options = loadOptions();

const BASE = __ENV.BASE_URL || 'http://localhost:8000';
const COURSE_ID = Number(__ENV.COURSE_ID || 2); // CS101 in the sample data

function redirected(res) {
  return res.status === 302 || res.status === 303 ? res.headers.Location || '' : '';
}

const system = {
  /** Open the login form, send it, follow the redirects to the dashboard. Timed: the POST and the redirects. */
  signIn(user) {
    const jar = new http.CookieJar();
    const form = http.get(`${BASE}/login/index.php`, { jar, tags: { name: 'login_form' } });
    const token = String(form.body).match(/name="logintoken" value="([^"]+)"/);
    if (!token) {
      return { ok: false, ms: 0, jar };
    }
    const post = http.post(`${BASE}/login/index.php`,
      { username: user, password: PASSWORD, logintoken: token[1], anchor: '' },
      { jar, redirects: 0, tags: { name: 'login_post' } });
    let ms = post.timings.duration;
    let location = redirected(post);
    let last = post;
    for (let i = 0; location && i < 5; i++) {
      const url = location.startsWith('http') ? location : `${BASE}${location}`;
      last = http.get(url, { jar, redirects: 0, tags: { name: 'login_redirect' } });
      ms += last.timings.duration;
      location = redirected(last);
    }
    const ok = redirected(post) !== '' && last.status === 200 && !last.url.includes('/login/');
    return { ok, ms, jar };
  },

  /** The student's own grades in CS101 (user report). */
  grade({ jar }) {
    const res = http.get(`${BASE}/grade/report/user/index.php?id=${COURSE_ID}`, { jar, tags: { name: 'grade_report' } });
    const ok = res.status === 200 && !res.url.includes('/login/') && String(res.body).includes('Assignment 1');
    return { ok, ms: res.timings.duration };
  },
};

export function setup() {
  checkSetup(system);
}

export default function () {
  iterate(system);
}
