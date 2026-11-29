// Creates the test users of the load tests in the new system through its API, as the site administrator:
// accounts loaduser0001.. (password SAMPLE_USER_PASSWORD), students in CS101, self enrolment in MATH101 on.
// Running it again changes nothing.
//   k6 run -e USERS=100 tests/load/seed-fig.js
import http from 'k6/http';
import { check, fail } from 'k6';
import exec from 'k6/execution';
import encoding from 'k6/encoding';
import { PASSWORD, USERS, username } from './lib.js';

const BASE = __ENV.BASE_URL || 'http://localhost:8081';

export const options = {
  scenarios: { seed: { executor: 'shared-iterations', vus: 5, iterations: USERS, maxDuration: '15m' } },
  thresholds: { checks: ['rate==1'] }, // any failed user makes k6 exit with an error
};

function admin(method, path, body, expected) {
  return http.request(method, `${BASE}${path}`, JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${encoding.b64encode(`admin:${PASSWORD}`)}`,
    },
    responseCallback: http.expectedStatuses(...expected),
  });
}

export function setup() {
  if (!PASSWORD) {
    fail('Set SAMPLE_USER_PASSWORD (infra/.env).');
  }
  const res = admin('PUT', '/api/course/courses/MATH101/self-enrolment', { enabled: true }, [200]);
  if (res.status !== 200) {
    fail(`Cannot turn on self enrolment in MATH101 at ${BASE}: HTTP ${res.status} ${res.body}`);
  }
}

export default function () {
  const index = exec.scenario.iterationInTest;
  const user = username(index);
  const created = admin('POST', '/api/identity/users', {
    username: user, password: PASSWORD, firstname: 'Load', lastname: `User ${index + 1}`,
    email: `${user}@example.com`,
  }, [201, 409]);
  const exists = created.status === 409 && String(created.body).includes('USERNAME_TAKEN');
  const enrolled = admin('POST', '/api/course/courses/CS101/enrolments', { username: user }, [201, 409]);
  const ok = check(null, {
    'user created or present': () => created.status === 201 || exists,
    // 409 is accepted only for a user of an earlier run, who is already enrolled.
    'student in CS101': () => enrolled.status === 201 || (exists && enrolled.status === 409),
  });
  if (!ok) {
    console.error(`${user}: create HTTP ${created.status} ${created.body}; enrol HTTP ${enrolled.status} ${enrolled.body}`);
  }
}
