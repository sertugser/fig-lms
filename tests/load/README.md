# Load tests: Moodle vs the new system

The same user flows on both systems under load, with [k6](https://grafana.com/docs/k6/) (used here: 2.4.0) and the same test users.

**Status:** written without running systems. Nothing here has been run against Moodle or the new system yet.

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

## Tests of the runner
```bash
python -m unittest discover -s tests/load -p "test_*.py"
```
