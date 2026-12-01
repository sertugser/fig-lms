// Shared by moodle.js and fig.js, so that both systems get the same users, load and numbers.
//
// Environment variables (run.py sets them):
//   FLOW                  login | grade | enrol (enrol: fig.js only so far)
//   VUS                   users at once, default 20
//   DURATION              length of a login or grade run, default 2m
//   USERS                 test users in the system, default 100 (run.py seed creates them)
//   BASE_URL              the system's address
//   OUT                   file for the numbers of the run (optional)
//   SAMPLE_USER_PASSWORD  password of the test users (infra/.env)
import { fail, sleep } from 'k6';
import exec from 'k6/execution';
import { Trend, Rate, Counter } from 'k6/metrics';

export const PASSWORD = __ENV.SAMPLE_USER_PASSWORD;
export const USERS = Number(__ENV.USERS || 100);
const FLOW = __ENV.FLOW || 'login';
const VUS = Number(__ENV.VUS || 20);

const flowTime = new Trend('flow_time', true);
const flowFailed = new Rate('flow_failed');
const flows = new Counter('flows');

export function username(index) {
  return `loaduser${String(index + 1).padStart(4, '0')}`;
}

/** Login and grade: VUS users for DURATION. Enrol: a user can enrol once, so every user does it exactly once. */
export function options() {
  const scenario = FLOW === 'enrol'
    ? { executor: 'shared-iterations', vus: VUS, iterations: USERS, maxDuration: '10m' }
    : { executor: 'constant-vus', vus: VUS, duration: __ENV.DURATION || '2m', gracefulStop: '30s' };
  return { scenarios: { flow: scenario }, summaryTrendStats: ['min', 'med', 'avg', 'p(95)', 'max', 'count'] };
}

function record(result) {
  flowFailed.add(!result.ok);
  if (result.ok) {
    flowTime.add(result.ms);
    flows.add(1);
  }
}

/** Stops before the load starts when the system or the test users are missing. */
export function checkSetup(system) {
  if (!PASSWORD) {
    fail('Set SAMPLE_USER_PASSWORD (infra/.env).');
  }
  // The login flow is signIn on its own.
  const available = ['login', ...Object.keys(system).filter((name) => name !== 'signIn')];
  if (!available.includes(FLOW)) {
    fail(`Flow "${FLOW}" is not available here. Available: ${available.join(', ')}`);
  }
  if (!system.signIn(username(0)).ok || !system.signIn(username(USERS - 1)).ok) {
    fail('A test user cannot log in. Start the systems and run: python tests/load/run.py seed');
  }
}

let session = null; // the logged-in user of this virtual user (grade flow)

/** One iteration of FLOW. system = { signIn(user) -> {ok, ms, jar}, grade(session), enrol(session) }. */
export function iterate(system) {
  if (FLOW === 'login') {
    record(system.signIn(username(Math.floor(Math.random() * USERS))));
  } else if (FLOW === 'grade') {
    if (!session) {
      const user = username((exec.vu.idInTest - 1) % USERS);
      const login = system.signIn(user);
      if (!login.ok) {
        record(login);
        sleep(1);
        return;
      }
      session = { jar: login.jar, user };
    }
    record(system.grade(session));
  } else {
    const user = username(exec.scenario.iterationInTest);
    const login = system.signIn(user);
    if (!login.ok) {
      record(login);
    } else {
      record(system.enrol({ jar: login.jar, user }));
    }
  }
  sleep(1); // think time
}

export function handleSummary(data) {
  const values = {};
  for (const name of ['flow_time', 'flow_failed', 'flows', 'http_reqs']) {
    if (data.metrics[name]) {
      values[name] = data.metrics[name].values;
    }
  }
  const times = values.flow_time;
  const text = `${FLOW}, ${VUS} users: ` + (times
    ? `${values.flows.count} flows, median ${times.med.toFixed(1)} ms, p95 ${times['p(95)'].toFixed(1)} ms, `
      + `errors ${(values.flow_failed.rate * 100).toFixed(2)} %\n`
    : 'no flow completed\n');
  const out = { stdout: text };
  if (__ENV.OUT) {
    out[__ENV.OUT] = JSON.stringify(values, null, 2);
  }
  return out;
}
