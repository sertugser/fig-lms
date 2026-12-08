# Load tests: Moodle vs the new system

The same user flows on both systems under load, with [k6](https://grafana.com/docs/k6/) (used here: 2.4.0) and the same test users.

**Status:** run against both systems on 2026-11-30 and again on 2026-12-08 with the new interface, at 20, 50 and 100 users (login, grade); results in [side-by-side-2026-12-08](../../docs/kpi/performance/side-by-side-2026-12-08/README.md) (latest) and [side-by-side-2026-11-30](../../docs/kpi/performance/side-by-side-2026-11-30/README.md). On 2026-12-08 Moodle had 0.2 to 0.3 % errors in its first `grade` run without a warm-up; the new system had none.

## Run
Needs Docker, Python 3 and k6 (`winget install -e --id GrafanaLabs.k6`).

```bash
./demo.sh                          # Git Bash: both systems with the sample data
python tests/load/run.py seed      # 100 test users (loaduser0001..) in each system
python tests/load/run.py test --flows login --vus 2 --duration 20s    # short trial first
python tests/load/run.py test      # login and grade at 20, 50 and 100 users, 2 minutes each: about 25 minutes
```
`./reset.sh` removes the test users, so run `seed` again after it. The passwords come from `infra/.env`.
Results go to `tests/load/results/<time>/summary.md`, with one JSON file per run.

## Flows
| Flow | What one user does | Moodle | New system |
|---|---|---|---|
| `login` | Log in and reach the dashboard | yes | yes |
| `grade` | Open their own grades in CS101 (logged in once) | yes | yes |
| `enrol` | Register for MATH101 (self enrolment), once per user | **to do** | yes (`fig.js` only) |
| submit an assignment, create an assignment, grade a submission | | to do | to do |

`run.py test` runs only the flows that both systems have.

## Reading the numbers
- Time is the sum of the server response times of a flow's requests. Static files and browser rendering are not included. A Moodle page is one HTML response; a screen of the new system is several API calls.
- Moodle's login time leaves out loading the login form, as `docs/kpi/performance/moodle-perf.js` does.
- k6 runs on the same machine as the systems and uses its CPU. Compare only runs of the same machine and day, with nothing else busy.
- Run these against your own local systems only.

## Real browser users (`ui/`)
[Artillery](https://www.artillery.io/docs/reference/engines/playwright) (2.0.34) starts Chrome users that type, click and wait on the screens like a person. Flows: `login`, `grade`, `enrol`, in [`ui/flows.js`](ui/flows.js).

**Status:** run against both systems on 2026-11-30 and 2026-12-08; numbers in [side-by-side-2026-12-08](../../docs/kpi/performance/side-by-side-2026-12-08/README.md) (latest). The browsers ask for English (`locale: en-US`): the new system shows the browser's language and the flows click on English labels.

Needs Node 22.18 or newer. `npm ci` also downloads Chromium.
```bash
cd tests/load/ui && npm ci && cd ../../..
python tests/load/ui/run_ui.py record                        # 1. watch one user per flow and system, saved as video
./reset.sh && python tests/load/run.py seed                  #    the recording used test users: start again
python tests/load/ui/run_ui.py test                          # 2. A: 1, 5 and 10 browser users
./reset.sh && python tests/load/run.py seed
python tests/load/ui/run_ui.py test --background 50,100      # 3. C: the same with 50 and 100 k6 users behind them
```
- The table (`results/ui-<time>/summary.md`) shows, per step, the wait from the click until the result is on the screen. Typing and the 1 s pause between steps are not counted.
- A run whose k6 load stopped, left no numbers or had more than 1 % errors is shown as `FAILED`, without numbers.
- `enrol` uses every test user once per run of this command; reset and seed before repeating it.
- Videos are saved only by `record`: recording uses CPU and would change the times.
- The browsers, k6 and both systems share one machine. Raise the number of users step by step: when the times of both systems grow together, the machine is the limit, not the systems.
- `seed` also turns off Moodle's guided tours, which would cover the pages of new users. Run it after `./reset.sh` before `record` and `record_modules.js` too.

## JMeter (`jmeter/`)
**Status:** run against both systems on 2026-11-30, same flows and user numbers as k6; no errors after a warm-up.

The `login` and `grade` flows again with [Apache JMeter](https://jmeter.apache.org/) 5.6.3 (needs Java and
`JMETER_HOME`). [`jmeter/moodle.jmx`](jmeter/moodle.jmx) and [`jmeter/fig.jmx`](jmeter/fig.jmx) open in the JMeter window.
```bash
python tests/load/jmeter/run_jmeter.py --flows login --vus 2 --duration 20   # short trial first
python tests/load/jmeter/run_jmeter.py                                       # 20, 50 and 100 users: about 25 minutes
```

## Module recordings
**Status:** run on 2026-11-30. One example video each of assignment (with file upload), advising (prerequisite) and
planning; login, enrolment and grades come from `run_ui.py record`.
```bash
node tests/load/ui/record_modules.js tests/load/results/modules   # changes the sample data: ./reset.sh afterwards
```

## Tests of the runners
```bash
python -m unittest discover -s tests/load -p "test_*.py"
python -m unittest discover -s tests/load/ui -p "test_*.py"
python -m unittest discover -s tests/load/jmeter -p "test_*.py"
node --test tests/load/ui/test_flows.js
```
