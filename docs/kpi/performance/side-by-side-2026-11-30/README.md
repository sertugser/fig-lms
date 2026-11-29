# Moodle 5.3.1 and the new system side by side: browser tests, 2026-11-30

Run on one Windows 11 machine (12 logical CPUs, 31 GB RAM): both systems in Docker Desktop, the browsers and k6 on the
host. Code: [`tests/load`](../../../../tests/load/README.md). All data is synthetic: the sample data plus 100 generated
users (`loaduser0001`..) per system. No production or real user data.

Wait = from the click until the result is on the screen, in a real Chrome driven by Artillery + Playwright.

## A: browser users only (1, 5, 10)

18 runs, 96 browser users, 0 failed.

| Flow | Browser users | Background users | System | Step | Times | Median wait (ms) | p95 wait (ms) | Failed users |
|---|---:|---:|---|---|---:|---:|---:|---:|
| login | 1 | 0 | moodle | login | 3 | 284 | 284 | 0 |
| login | 1 | 0 | fig | login | 3 | 113 | 113 | 0 |
| login | 5 | 0 | moodle | login | 15 | 257 | 334 | 0 |
| login | 5 | 0 | fig | login | 15 | 109 | 202 | 0 |
| login | 10 | 0 | moodle | login | 30 | 308 | 469 | 0 |
| login | 10 | 0 | fig | login | 30 | 123 | 202 | 0 |
| grade | 1 | 0 | moodle | login | 1 | 268 | 268 | 0 |
| grade | 1 | 0 | moodle | open_course | 3 | 162 | 162 | 0 |
| grade | 1 | 0 | moodle | open_grades | 3 | 166 | 166 | 0 |
| grade | 1 | 0 | fig | login | 1 | 109 | 109 | 0 |
| grade | 1 | 0 | fig | open_course | 3 | 109 | 109 | 0 |
| grade | 1 | 0 | fig | open_grades | 3 | 109 | 109 | 0 |
| grade | 5 | 0 | moodle | login | 5 | 296 | 302 | 0 |
| grade | 5 | 0 | moodle | open_course | 15 | 156 | 172 | 0 |
| grade | 5 | 0 | moodle | open_grades | 15 | 176 | 233 | 0 |
| grade | 5 | 0 | fig | login | 5 | 116 | 123 | 0 |
| grade | 5 | 0 | fig | open_course | 15 | 93 | 109 | 0 |
| grade | 5 | 0 | fig | open_grades | 15 | 93 | 109 | 0 |
| grade | 10 | 0 | moodle | login | 10 | 354 | 584 | 0 |
| grade | 10 | 0 | moodle | open_course | 30 | 172 | 321 | 0 |
| grade | 10 | 0 | moodle | open_grades | 30 | 176 | 228 | 0 |
| grade | 10 | 0 | fig | login | 10 | 111 | 194 | 0 |
| grade | 10 | 0 | fig | open_course | 30 | 95 | 109 | 0 |
| grade | 10 | 0 | fig | open_grades | 30 | 95 | 109 | 0 |
| enrol | 1 | 0 | moodle | login | 1 | 279 | 279 | 0 |
| enrol | 1 | 0 | moodle | open_catalogue | 1 | 321 | 321 | 0 |
| enrol | 1 | 0 | moodle | open_enrol_page | 1 | 194 | 194 | 0 |
| enrol | 1 | 0 | moodle | enrol | 1 | 202 | 202 | 0 |
| enrol | 1 | 0 | moodle | see_my_course | 1 | 376 | 376 | 0 |
| enrol | 1 | 0 | fig | login | 1 | 109 | 109 | 0 |
| enrol | 1 | 0 | fig | open_catalogue | 1 | 46 | 46 | 0 |
| enrol | 1 | 0 | fig | open_enrol_page | 1 | 48 | 48 | 0 |
| enrol | 1 | 0 | fig | enrol | 1 | 47 | 47 | 0 |
| enrol | 1 | 0 | fig | see_my_course | 1 | 48 | 48 | 0 |
| enrol | 5 | 0 | moodle | login | 5 | 279 | 279 | 0 |
| enrol | 5 | 0 | moodle | open_catalogue | 5 | 347 | 347 | 0 |
| enrol | 5 | 0 | moodle | open_enrol_page | 5 | 187 | 194 | 0 |
| enrol | 5 | 0 | moodle | enrol | 5 | 233 | 247 | 0 |
| enrol | 5 | 0 | moodle | see_my_course | 5 | 529 | 1002 | 0 |
| enrol | 5 | 0 | fig | login | 5 | 111 | 111 | 0 |
| enrol | 5 | 0 | fig | open_catalogue | 5 | 48 | 48 | 0 |
| enrol | 5 | 0 | fig | open_enrol_page | 5 | 47 | 48 | 0 |
| enrol | 5 | 0 | fig | enrol | 5 | 46 | 47 | 0 |
| enrol | 5 | 0 | fig | see_my_course | 5 | 48 | 48 | 0 |
| enrol | 10 | 0 | moodle | login | 10 | 392 | 573 | 0 |
| enrol | 10 | 0 | moodle | open_catalogue | 10 | 433 | 539 | 0 |
| enrol | 10 | 0 | moodle | open_enrol_page | 10 | 150 | 233 | 0 |
| enrol | 10 | 0 | moodle | enrol | 10 | 211 | 224 | 0 |
| enrol | 10 | 0 | moodle | see_my_course | 10 | 450 | 488 | 0 |
| enrol | 10 | 0 | fig | login | 10 | 111 | 125 | 0 |
| enrol | 10 | 0 | fig | open_catalogue | 10 | 47 | 50 | 0 |
| enrol | 10 | 0 | fig | open_enrol_page | 10 | 48 | 49 | 0 |
| enrol | 10 | 0 | fig | enrol | 10 | 46 | 47 | 0 |
| enrol | 10 | 0 | fig | see_my_course | 10 | 47 | 48 | 0 |

## C: the same with 50 and 100 k6 users behind them (flow `grade`)

36 runs, 192 browser users, 0 failed; the k6 background load had 0 errors in all 36 runs.

| Flow | Browser users | Background users | System | Step | Times | Median wait (ms) | p95 wait (ms) | Failed users |
|---|---:|---:|---|---|---:|---:|---:|---:|
| login | 1 | 50 | moodle | login | 3 | 290 | 290 | 0 |
| login | 1 | 50 | fig | login | 3 | 111 | 111 | 0 |
| login | 5 | 50 | moodle | login | 15 | 314 | 384 | 0 |
| login | 5 | 50 | fig | login | 15 | 109 | 125 | 0 |
| login | 10 | 50 | moodle | login | 30 | 478 | 1300 | 0 |
| login | 10 | 50 | fig | login | 30 | 109 | 206 | 0 |
| login | 1 | 100 | moodle | login | 3 | 369 | 369 | 0 |
| login | 1 | 100 | fig | login | 3 | 109 | 109 | 0 |
| login | 5 | 100 | moodle | login | 15 | 460 | 1023 | 0 |
| login | 5 | 100 | fig | login | 15 | 123 | 202 | 0 |
| login | 10 | 100 | moodle | login | 30 | 699 | 2019 | 0 |
| login | 10 | 100 | fig | login | 30 | 123 | 198 | 0 |
| grade | 1 | 50 | moodle | login | 1 | 334 | 334 | 0 |
| grade | 1 | 50 | moodle | open_course | 3 | 202 | 202 | 0 |
| grade | 1 | 50 | moodle | open_grades | 3 | 198 | 198 | 0 |
| grade | 1 | 50 | fig | login | 1 | 109 | 109 | 0 |
| grade | 1 | 50 | fig | open_course | 3 | 36 | 36 | 0 |
| grade | 1 | 50 | fig | open_grades | 3 | 95 | 95 | 0 |
| grade | 5 | 50 | moodle | login | 5 | 400 | 408 | 0 |
| grade | 5 | 50 | moodle | open_course | 15 | 187 | 268 | 0 |
| grade | 5 | 50 | moodle | open_grades | 15 | 202 | 279 | 0 |
| grade | 5 | 50 | fig | login | 5 | 116 | 125 | 0 |
| grade | 5 | 50 | fig | open_course | 15 | 52 | 109 | 0 |
| grade | 5 | 50 | fig | open_grades | 15 | 93 | 109 | 0 |
| grade | 10 | 50 | moodle | login | 10 | 561 | 1064 | 0 |
| grade | 10 | 50 | moodle | open_course | 30 | 215 | 1002 | 0 |
| grade | 10 | 50 | moodle | open_grades | 30 | 247 | 433 | 0 |
| grade | 10 | 50 | fig | login | 10 | 116 | 128 | 0 |
| grade | 10 | 50 | fig | open_course | 30 | 44 | 109 | 0 |
| grade | 10 | 50 | fig | open_grades | 30 | 100 | 109 | 0 |
| grade | 1 | 100 | moodle | login | 1 | 369 | 369 | 0 |
| grade | 1 | 100 | moodle | open_course | 3 | 198 | 198 | 0 |
| grade | 1 | 100 | moodle | open_grades | 3 | 233 | 233 | 0 |
| grade | 1 | 100 | fig | login | 1 | 111 | 111 | 0 |
| grade | 1 | 100 | fig | open_course | 3 | 49 | 49 | 0 |
| grade | 1 | 100 | fig | open_grades | 3 | 95 | 95 | 0 |
| grade | 5 | 100 | moodle | login | 5 | 804 | 889 | 0 |
| grade | 5 | 100 | moodle | open_course | 15 | 354 | 561 | 0 |
| grade | 5 | 100 | moodle | open_grades | 15 | 347 | 804 | 0 |
| grade | 5 | 100 | fig | login | 5 | 113 | 120 | 0 |
| grade | 5 | 100 | fig | open_course | 15 | 95 | 109 | 0 |
| grade | 5 | 100 | fig | open_grades | 15 | 95 | 109 | 0 |
| grade | 10 | 100 | moodle | login | 10 | 1043 | 1326 | 0 |
| grade | 10 | 100 | moodle | open_course | 30 | 728 | 1526 | 0 |
| grade | 10 | 100 | moodle | open_grades | 30 | 596 | 1176 | 0 |
| grade | 10 | 100 | fig | login | 10 | 128 | 198 | 0 |
| grade | 10 | 100 | fig | open_course | 30 | 55 | 111 | 0 |
| grade | 10 | 100 | fig | open_grades | 30 | 95 | 109 | 0 |
| enrol | 1 | 50 | moodle | login | 1 | 290 | 290 | 0 |
| enrol | 1 | 50 | moodle | open_catalogue | 1 | 392 | 392 | 0 |
| enrol | 1 | 50 | moodle | open_enrol_page | 1 | 191 | 191 | 0 |
| enrol | 1 | 50 | moodle | enrol | 1 | 268 | 268 | 0 |
| enrol | 1 | 50 | moodle | see_my_course | 1 | 518 | 518 | 0 |
| enrol | 1 | 50 | fig | login | 1 | 107 | 107 | 0 |
| enrol | 1 | 50 | fig | open_catalogue | 1 | 47 | 47 | 0 |
| enrol | 1 | 50 | fig | open_enrol_page | 1 | 49 | 49 | 0 |
| enrol | 1 | 50 | fig | enrol | 1 | 46 | 46 | 0 |
| enrol | 1 | 50 | fig | see_my_course | 1 | 33 | 33 | 0 |
| enrol | 5 | 50 | moodle | login | 5 | 362 | 433 | 0 |
| enrol | 5 | 50 | moodle | open_catalogue | 5 | 384 | 416 | 0 |
| enrol | 5 | 50 | moodle | open_enrol_page | 5 | 183 | 198 | 0 |
| enrol | 5 | 50 | moodle | enrol | 5 | 219 | 238 | 0 |
| enrol | 5 | 50 | moodle | see_my_course | 5 | 518 | 529 | 0 |
| enrol | 5 | 50 | fig | login | 5 | 111 | 116 | 0 |
| enrol | 5 | 50 | fig | open_catalogue | 5 | 47 | 49 | 0 |
| enrol | 5 | 50 | fig | open_enrol_page | 5 | 47 | 47 | 0 |
| enrol | 5 | 50 | fig | enrol | 5 | 46 | 47 | 0 |
| enrol | 5 | 50 | fig | see_my_course | 5 | 47 | 47 | 0 |
| enrol | 10 | 50 | moodle | login | 10 | 773 | 1064 | 0 |
| enrol | 10 | 50 | moodle | open_catalogue | 10 | 854 | 1153 | 0 |
| enrol | 10 | 50 | moodle | open_enrol_page | 10 | 469 | 699 | 0 |
| enrol | 10 | 50 | moodle | enrol | 10 | 469 | 699 | 0 |
| enrol | 10 | 50 | moodle | see_my_course | 10 | 596 | 1153 | 0 |
| enrol | 10 | 50 | fig | login | 10 | 113 | 128 | 0 |
| enrol | 10 | 50 | fig | open_catalogue | 10 | 47 | 62 | 0 |
| enrol | 10 | 50 | fig | open_enrol_page | 10 | 47 | 48 | 0 |
| enrol | 10 | 50 | fig | enrol | 10 | 46 | 47 | 0 |
| enrol | 10 | 50 | fig | see_my_course | 10 | 48 | 49 | 0 |
| enrol | 1 | 100 | moodle | login | 1 | 498 | 498 | 0 |
| enrol | 1 | 100 | moodle | open_catalogue | 1 | 376 | 376 | 0 |
| enrol | 1 | 100 | moodle | open_enrol_page | 1 | 183 | 183 | 0 |
| enrol | 1 | 100 | moodle | enrol | 1 | 321 | 321 | 0 |
| enrol | 1 | 100 | moodle | see_my_course | 1 | 672 | 672 | 0 |
| enrol | 1 | 100 | fig | login | 1 | 123 | 123 | 0 |
| enrol | 1 | 100 | fig | open_catalogue | 1 | 47 | 47 | 0 |
| enrol | 1 | 100 | fig | open_enrol_page | 1 | 46 | 46 | 0 |
| enrol | 1 | 100 | fig | enrol | 1 | 47 | 47 | 0 |
| enrol | 1 | 100 | fig | see_my_course | 1 | 46 | 46 | 0 |
| enrol | 5 | 100 | moodle | login | 5 | 821 | 1526 | 0 |
| enrol | 5 | 100 | moodle | open_catalogue | 5 | 743 | 1086 | 0 |
| enrol | 5 | 100 | moodle | open_enrol_page | 5 | 450 | 508 | 0 |
| enrol | 5 | 100 | moodle | enrol | 5 | 433 | 478 | 0 |
| enrol | 5 | 100 | moodle | see_my_course | 5 | 1108 | 1108 | 0 |
| enrol | 5 | 100 | fig | login | 5 | 125 | 125 | 0 |
| enrol | 5 | 100 | fig | open_catalogue | 5 | 51 | 61 | 0 |
| enrol | 5 | 100 | fig | open_enrol_page | 5 | 47 | 48 | 0 |
| enrol | 5 | 100 | fig | enrol | 5 | 59 | 59 | 0 |
| enrol | 5 | 100 | fig | see_my_course | 5 | 47 | 60 | 0 |
| enrol | 10 | 100 | moodle | login | 10 | 907 | 1979 | 0 |
| enrol | 10 | 100 | moodle | open_catalogue | 10 | 1940 | 2322 | 0 |
| enrol | 10 | 100 | moodle | open_enrol_page | 10 | 573 | 1176 | 0 |
| enrol | 10 | 100 | moodle | enrol | 10 | 714 | 1043 | 0 |
| enrol | 10 | 100 | moodle | see_my_course | 10 | 1827 | 2101 | 0 |
| enrol | 10 | 100 | fig | login | 10 | 118 | 198 | 0 |
| enrol | 10 | 100 | fig | open_catalogue | 10 | 53 | 62 | 0 |
| enrol | 10 | 100 | fig | open_enrol_page | 10 | 48 | 62 | 0 |
| enrol | 10 | 100 | fig | enrol | 10 | 48 | 61 | 0 |
| enrol | 10 | 100 | fig | see_my_course | 10 | 47 | 63 | 0 |

## Limits of these numbers
- One run of each case. With 1 browser user a step has 1 to 3 samples, so its median and p95 say little.
- Waits of the new system sit near 47, 95 and 109 ms: Playwright checks the screen in steps, so differences of a few
  tens of milliseconds are below what this measures.
- Both systems, the browsers and the load share one machine.
- The new system covers selected subsystems of Moodle, not all of it: its pages do less work than Moodle's.
- Moodle's `open_catalogue` includes a second click (category, then course); the new system lists the courses at once.

## Faults of the test scripts found and fixed before these runs
- Moodle fills in the last username after a log out; the script typed it a second time.
- Moodle's scripts replace the password field after the page shows; characters typed before that were lost.
- In one trial run of 5 users after the fixes, 1 Moodle user timed out; 120 further log-ins did not repeat it.

## Not done yet
- k6 load test (`run.py test`: login and grade at 20, 50, 100 users): started, stopped before it finished.
- JMeter (`jmeter/run_jmeter.py`): plans and runner written, never run against the systems.
- Module recordings (`ui/record_modules.js`: assignment, advising, planning): written, never run.
- Demonstration video under background load, presentation with videos, PDF.
