# AI log: load and browser tests, Moodle and the new system side by side

| Date | Member | Module | Task | AI used | Model/version | Context | Outcome | Changes | Time (h) | Review defects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-29 | HasanBasriEngin | infra | PERF — same user flows on both systems under load: k6 scripts and runner, Artillery + Playwright browser tests, JMeter plans, module recording script, results of 2026-11-30 | yes | Claude Sonnet 5.5 (claude-sonnet-5-5, Claude Code) | `demo.sh`, sample data, `frontend/src/pages`, `docs/kpi/performance` | pending | AI wrote the code and ran the browser tests. The first runs against Moodle failed on guessed selectors, on a user name typed twice and on a password field that Moodle replaces while loading; all three were fixed in the test code before the saved runs. Numbers come from the actual runs. JMeter plans and module recordings are not run yet. No linked issue yet. | pending | pending |
