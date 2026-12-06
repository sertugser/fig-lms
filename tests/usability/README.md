# Usability flows on the new system

`flows.mjs` measures the usability KPIs (USAB-01..04: clicks, steps, page loads, form fields) of the five flows FLOW-01..05 on the new system, with the counting rules of [docs/kpi/usability.md](../../docs/kpi/usability.md#measurement-methodology). It is the same method as the Moodle assisted runs: Playwright clicks visible controls in headless Chromium at 1440 × 1000, English (`en-GB`), and fills each field in one go without a pointer click. Results: [usability.md](../../docs/kpi/usability.md#fig-lms-results--assisted-observations), action records in [measurements.md](../../docs/kpi/usability/measurements.md#fig-lms-assisted-observations).

## Run
Needs Node.js 22 or newer and the running new system with the sample data (`./demo.sh`), on a fresh database (`./reset.sh`): the fixtures create the course `UX16-BASELINE`, and FLOW-05 enrols `student2` in it.

```bash
cd tests/usability
npm ci
npx playwright install chromium
export SAMPLE_USER_PASSWORD=...       # from infra/.env; never commit it
node flows.mjs                        # all five flows, one run each
node flows.mjs --flows 01,04          # some flows only
node flows.mjs --docs ../../docs/kpi/usability/fig   # also copy the finish screenshots there
```
`FIG_URL` changes the address (default `http://localhost:8081`). `--suffix dbg1` names the fixture course `UX16-BASELINE-dbg1`, to try the driver without a reset. Each run writes `results/<time>/results.json` (git-ignored) and one screenshot per flow. Run `./reset.sh` before the next run and after the last one.

## What one run does
1. **Fixtures** through the REST API with HTTP Basic, not counted (as in Moodle, see [measurements.md](../../docs/kpi/usability/measurements.md#fig-lms-assisted-observations)).
2. **Per flow**, a new browser context: log in through the login page and open `/` (**My courses**, the new system's Dashboard) until the course list is shown. Not counted.
3. **Counting** starts there. Each action is one step; a pointer click adds one click; one field entry (`fill`) adds one step and its field ID once. Page loads are the main-frame document commits that Chromium reports over CDP (`Page.frameNavigated`, back/forward cache restores left out). The app's route changes are same-document (`Page.navigatedWithinDocument`) and are listed, not counted.
4. **Finish**: the first visible proof of completion, then a screenshot.
5. **Cross-checks**, written to `results.json` under `check`: the trusted `click` events the page received must equal the counted clicks, the controls that received trusted `input`/`change` events must equal the counted fields, and a reload after the finish must count as exactly one document (so a count of 0 page loads is not a broken listener).

`docs/kpi/usability/fig/results-run-1.json` and `-2.json` are the raw output of the two recorded runs (2026-12-06). Their state text for FLOW-02 step 2 and FLOW-04 step 5 says "85.00" and "75.00 / 100"; the screens show "85" and "75 / 100", and the driver's wording was corrected after the runs. Counts are not affected.
