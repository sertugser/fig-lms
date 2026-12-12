# Moodle 5.3.1 and the new system side by side, again with the new interface: 2026-12-08

The same tests as on [2026-11-30](../side-by-side-2026-11-30/README.md), run again because the new system's interface
was redesigned (pull request #56) and `main` had changed since (#58: Turkish interface, approval, announcements and
calendar screens; #61: course settings, sections and groups). Both systems were built from `main` at `b6e95b3`.

Same machine as before (Windows 11, 12 logical CPUs, 31 GB RAM): both systems in Docker Desktop, the browsers and k6
on the host. Code: [`tests/load`](../../../../tests/load/README.md). All data is synthetic: the sample data plus 100
generated users (`loaduser0001`..) per system. No production or real user data. Before each of the four groups (A, C,
k6, JMeter) both systems were reset and the test users seeded again. Unlike 2026-11-30, there was no warm-up run before
the k6 and JMeter groups.

Wait = from the click until the result is on the screen, in a real Chrome driven by Artillery + Playwright.

## What changed against 2026-11-30

10 browser users, median wait in ms (A: no background load; C: 100 k6 users behind them):

| Step | Moodle 11-30 | New 11-30 | Moodle 12-08 | New 12-08 |
|---|---:|---:|---:|---:|
| A login | 308 | 123 | 302 | 247 |
| A open grades | 176 | 95 | 224 | 107 |
| A enrol | 211 | 46 | 273 | 47 |
| C login | 699 | 123 | 1720 | 302 |
| C open grades | 596 | 95 | 773 | 109 |
| C enrol | 714 | 48 | 788 | 59 |

100 users, p95 server time in ms:

| Flow and tool | Moodle 11-30 | New 11-30 | Moodle 12-08 | New 12-08 |
|---|---:|---:|---:|---:|
| login, k6 | 2705 | 489 | 1797 | 121 |
| login, JMeter | 1720 | 109 | 1660 | 115 |
| grade, k6 | 145 | 26 | 221 | 34 |
| grade, JMeter | 179 | 28 | 199 | 32 |

- The new system was faster than Moodle in every measured case again.
- **The login wait of the new system in the browser doubled** (about 120 to about 250 ms with 10 users). Its server
  time did not grow: k6 and JMeter measured 75 to 86 ms median at every user number. A trace of one user (not a
  measurement under load) shows that after the login request the new interface waits for `GET /api/identity/me`, then
  for `my-courses`, `approvals` and `announcements` (the last two came with #58) and draws the new dashboard before the
  user's name shows: about 200 ms from the click for one user. Grades and enrolment kept their waits.
- Moodle's numbers moved in both directions between the two days (login under 100 k6 users: 699 then 1720 ms median in
  the browser, 2705 then 1797 ms p95 in k6). One run per case on a shared machine: compare the two systems of the same
  day, not the same system across days.

## A: browser users only (1, 5, 10)

18 runs, 96 browser users, 0 failed.

| Flow | Browser users | Background users | System | Step | Times | Median wait (ms) | p95 wait (ms) | Failed users |
|---|---:|---:|---|---|---:|---:|---:|---:|
| login | 1 | 0 | moodle | login | 3 | 247 | 247 | 0 |
| login | 1 | 0 | fig | login | 3 | 102 | 102 | 0 |
| login | 5 | 0 | moodle | login | 15 | 279 | 340 | 0 |
| login | 5 | 0 | fig | login | 15 | 153 | 224 | 0 |
| login | 10 | 0 | moodle | login | 30 | 302 | 518 | 0 |
| login | 10 | 0 | fig | login | 30 | 247 | 321 | 0 |
| grade | 1 | 0 | moodle | login | 1 | 257 | 257 | 0 |
| grade | 1 | 0 | moodle | open_course | 3 | 187 | 187 | 0 |
| grade | 1 | 0 | moodle | open_grades | 3 | 194 | 194 | 0 |
| grade | 1 | 0 | fig | login | 1 | 125 | 125 | 0 |
| grade | 1 | 0 | fig | open_course | 3 | 116 | 116 | 0 |
| grade | 1 | 0 | fig | open_grades | 3 | 93 | 93 | 0 |
| grade | 5 | 0 | moodle | login | 5 | 308 | 308 | 0 |
| grade | 5 | 0 | moodle | open_course | 15 | 166 | 273 | 0 |
| grade | 5 | 0 | moodle | open_grades | 15 | 191 | 211 | 0 |
| grade | 5 | 0 | fig | login | 5 | 138 | 156 | 0 |
| grade | 5 | 0 | fig | open_course | 15 | 109 | 111 | 0 |
| grade | 5 | 0 | fig | open_grades | 15 | 109 | 109 | 0 |
| grade | 10 | 0 | moodle | login | 10 | 400 | 450 | 0 |
| grade | 10 | 0 | moodle | open_course | 30 | 198 | 433 | 0 |
| grade | 10 | 0 | moodle | open_grades | 30 | 224 | 714 | 0 |
| grade | 10 | 0 | fig | login | 10 | 308 | 327 | 0 |
| grade | 10 | 0 | fig | open_course | 30 | 109 | 125 | 0 |
| grade | 10 | 0 | fig | open_grades | 30 | 107 | 111 | 0 |
| enrol | 1 | 0 | moodle | login | 1 | 392 | 392 | 0 |
| enrol | 1 | 0 | moodle | open_catalogue | 1 | 376 | 376 | 0 |
| enrol | 1 | 0 | moodle | open_enrol_page | 1 | 187 | 187 | 0 |
| enrol | 1 | 0 | moodle | enrol | 1 | 242 | 242 | 0 |
| enrol | 1 | 0 | moodle | see_my_course | 1 | 433 | 433 | 0 |
| enrol | 1 | 0 | fig | login | 1 | 113 | 113 | 0 |
| enrol | 1 | 0 | fig | open_catalogue | 1 | 62 | 62 | 0 |
| enrol | 1 | 0 | fig | open_enrol_page | 1 | 46 | 46 | 0 |
| enrol | 1 | 0 | fig | enrol | 1 | 47 | 47 | 0 |
| enrol | 1 | 0 | fig | see_my_course | 1 | 50 | 50 | 0 |
| enrol | 5 | 0 | moodle | login | 5 | 308 | 321 | 0 |
| enrol | 5 | 0 | moodle | open_catalogue | 5 | 376 | 408 | 0 |
| enrol | 5 | 0 | moodle | open_enrol_page | 5 | 166 | 187 | 0 |
| enrol | 5 | 0 | moodle | enrol | 5 | 224 | 228 | 0 |
| enrol | 5 | 0 | moodle | see_my_course | 5 | 983 | 1002 | 0 |
| enrol | 5 | 0 | fig | login | 5 | 211 | 238 | 0 |
| enrol | 5 | 0 | fig | open_catalogue | 5 | 53 | 61 | 0 |
| enrol | 5 | 0 | fig | open_enrol_page | 5 | 48 | 48 | 0 |
| enrol | 5 | 0 | fig | enrol | 5 | 42 | 47 | 0 |
| enrol | 5 | 0 | fig | see_my_course | 5 | 49 | 49 | 0 |
| enrol | 10 | 0 | moodle | login | 10 | 518 | 659 | 0 |
| enrol | 10 | 0 | moodle | open_catalogue | 10 | 608 | 837 | 0 |
| enrol | 10 | 0 | moodle | open_enrol_page | 10 | 228 | 268 | 0 |
| enrol | 10 | 0 | moodle | enrol | 10 | 273 | 296 | 0 |
| enrol | 10 | 0 | moodle | see_my_course | 10 | 1002 | 1043 | 0 |
| enrol | 10 | 0 | fig | login | 10 | 284 | 321 | 0 |
| enrol | 10 | 0 | fig | open_catalogue | 10 | 49 | 59 | 0 |
| enrol | 10 | 0 | fig | open_enrol_page | 10 | 48 | 63 | 0 |
| enrol | 10 | 0 | fig | enrol | 10 | 47 | 60 | 0 |
| enrol | 10 | 0 | fig | see_my_course | 10 | 59 | 84 | 0 |

## C: the same with 50 and 100 k6 users behind them (flow `grade`)

36 runs, 192 browser users, 0 failed; the k6 background load had 0 errors in all 36 runs.

| Flow | Browser users | Background users | System | Step | Times | Median wait (ms) | p95 wait (ms) | Failed users |
|---|---:|---:|---|---|---:|---:|---:|---:|
| login | 1 | 50 | moodle | login | 3 | 302 | 302 | 0 |
| login | 1 | 50 | fig | login | 3 | 130 | 130 | 0 |
| login | 5 | 50 | moodle | login | 15 | 400 | 659 | 0 |
| login | 5 | 50 | fig | login | 15 | 219 | 257 | 0 |
| login | 10 | 50 | moodle | login | 30 | 550 | 1466 | 0 |
| login | 10 | 50 | fig | login | 30 | 273 | 362 | 0 |
| login | 1 | 100 | moodle | login | 3 | 488 | 488 | 0 |
| login | 1 | 100 | fig | login | 3 | 113 | 113 | 0 |
| login | 5 | 100 | moodle | login | 15 | 944 | 1864 | 0 |
| login | 5 | 100 | fig | login | 15 | 252 | 273 | 0 |
| login | 10 | 100 | moodle | login | 30 | 1720 | 2780 | 0 |
| login | 10 | 100 | fig | login | 30 | 302 | 369 | 0 |
| grade | 1 | 50 | moodle | login | 1 | 369 | 369 | 0 |
| grade | 1 | 50 | moodle | open_course | 3 | 247 | 247 | 0 |
| grade | 1 | 50 | moodle | open_grades | 3 | 242 | 242 | 0 |
| grade | 1 | 50 | fig | login | 1 | 120 | 120 | 0 |
| grade | 1 | 50 | fig | open_course | 3 | 111 | 111 | 0 |
| grade | 1 | 50 | fig | open_grades | 3 | 109 | 109 | 0 |
| grade | 5 | 50 | moodle | login | 5 | 469 | 488 | 0 |
| grade | 5 | 50 | moodle | open_course | 15 | 257 | 408 | 0 |
| grade | 5 | 50 | moodle | open_grades | 15 | 247 | 334 | 0 |
| grade | 5 | 50 | fig | login | 5 | 247 | 262 | 0 |
| grade | 5 | 50 | fig | open_course | 15 | 109 | 111 | 0 |
| grade | 5 | 50 | fig | open_grades | 15 | 95 | 109 | 0 |
| grade | 10 | 50 | moodle | login | 10 | 944 | 1437 | 0 |
| grade | 10 | 50 | moodle | open_course | 30 | 384 | 1496 | 0 |
| grade | 10 | 50 | moodle | open_grades | 30 | 369 | 728 | 0 |
| grade | 10 | 50 | fig | login | 10 | 302 | 340 | 0 |
| grade | 10 | 50 | fig | open_course | 30 | 109 | 120 | 0 |
| grade | 10 | 50 | fig | open_grades | 30 | 105 | 118 | 0 |
| grade | 1 | 100 | moodle | login | 1 | 686 | 686 | 0 |
| grade | 1 | 100 | moodle | open_course | 3 | 347 | 347 | 0 |
| grade | 1 | 100 | moodle | open_grades | 3 | 460 | 460 | 0 |
| grade | 1 | 100 | fig | login | 1 | 128 | 128 | 0 |
| grade | 1 | 100 | fig | open_course | 3 | 109 | 109 | 0 |
| grade | 1 | 100 | fig | open_grades | 3 | 93 | 93 | 0 |
| grade | 5 | 100 | moodle | login | 5 | 1130 | 1249 | 0 |
| grade | 5 | 100 | moodle | open_course | 15 | 821 | 1653 | 0 |
| grade | 5 | 100 | moodle | open_grades | 15 | 561 | 773 | 0 |
| grade | 5 | 100 | fig | login | 5 | 228 | 247 | 0 |
| grade | 5 | 100 | fig | open_course | 15 | 109 | 125 | 0 |
| grade | 5 | 100 | fig | open_grades | 15 | 109 | 111 | 0 |
| grade | 10 | 100 | moodle | login | 10 | 1686 | 2417 | 0 |
| grade | 10 | 100 | moodle | open_course | 30 | 1043 | 2618 | 0 |
| grade | 10 | 100 | moodle | open_grades | 30 | 773 | 1901 | 0 |
| grade | 10 | 100 | fig | login | 10 | 273 | 340 | 0 |
| grade | 10 | 100 | fig | open_course | 30 | 111 | 125 | 0 |
| grade | 10 | 100 | fig | open_grades | 30 | 109 | 125 | 0 |
| enrol | 1 | 50 | moodle | login | 1 | 327 | 327 | 0 |
| enrol | 1 | 50 | moodle | open_catalogue | 1 | 362 | 362 | 0 |
| enrol | 1 | 50 | moodle | open_enrol_page | 1 | 162 | 162 | 0 |
| enrol | 1 | 50 | moodle | enrol | 1 | 268 | 268 | 0 |
| enrol | 1 | 50 | moodle | see_my_course | 1 | 1064 | 1064 | 0 |
| enrol | 1 | 50 | fig | login | 1 | 125 | 125 | 0 |
| enrol | 1 | 50 | fig | open_catalogue | 1 | 51 | 51 | 0 |
| enrol | 1 | 50 | fig | open_enrol_page | 1 | 49 | 49 | 0 |
| enrol | 1 | 50 | fig | enrol | 1 | 47 | 47 | 0 |
| enrol | 1 | 50 | fig | see_my_course | 1 | 50 | 50 | 0 |
| enrol | 5 | 50 | moodle | login | 5 | 400 | 620 | 0 |
| enrol | 5 | 50 | moodle | open_catalogue | 5 | 659 | 699 | 0 |
| enrol | 5 | 50 | moodle | open_enrol_page | 5 | 478 | 573 | 0 |
| enrol | 5 | 50 | moodle | enrol | 5 | 788 | 872 | 0 |
| enrol | 5 | 50 | moodle | see_my_course | 5 | 584 | 584 | 0 |
| enrol | 5 | 50 | fig | login | 5 | 233 | 252 | 0 |
| enrol | 5 | 50 | fig | open_catalogue | 5 | 48 | 60 | 0 |
| enrol | 5 | 50 | fig | open_enrol_page | 5 | 49 | 63 | 0 |
| enrol | 5 | 50 | fig | enrol | 5 | 48 | 50 | 0 |
| enrol | 5 | 50 | fig | see_my_course | 5 | 51 | 59 | 0 |
| enrol | 10 | 50 | moodle | login | 10 | 1274 | 1408 | 0 |
| enrol | 10 | 50 | moodle | open_catalogue | 10 | 1466 | 1720 | 0 |
| enrol | 10 | 50 | moodle | open_enrol_page | 10 | 596 | 1108 | 0 |
| enrol | 10 | 50 | moodle | enrol | 10 | 728 | 1086 | 0 |
| enrol | 10 | 50 | moodle | see_my_course | 10 | 1326 | 1526 | 0 |
| enrol | 10 | 50 | fig | login | 10 | 257 | 273 | 0 |
| enrol | 10 | 50 | fig | open_catalogue | 10 | 62 | 67 | 0 |
| enrol | 10 | 50 | fig | open_enrol_page | 10 | 59 | 61 | 0 |
| enrol | 10 | 50 | fig | enrol | 10 | 52 | 62 | 0 |
| enrol | 10 | 50 | fig | see_my_course | 10 | 63 | 67 | 0 |
| enrol | 1 | 100 | moodle | login | 1 | 416 | 416 | 0 |
| enrol | 1 | 100 | moodle | open_catalogue | 1 | 620 | 620 | 0 |
| enrol | 1 | 100 | moodle | open_enrol_page | 1 | 206 | 206 | 0 |
| enrol | 1 | 100 | moodle | enrol | 1 | 369 | 369 | 0 |
| enrol | 1 | 100 | moodle | see_my_course | 1 | 1086 | 1086 | 0 |
| enrol | 1 | 100 | fig | login | 1 | 128 | 128 | 0 |
| enrol | 1 | 100 | fig | open_catalogue | 1 | 66 | 66 | 0 |
| enrol | 1 | 100 | fig | open_enrol_page | 1 | 82 | 82 | 0 |
| enrol | 1 | 100 | fig | enrol | 1 | 46 | 46 | 0 |
| enrol | 1 | 100 | fig | see_my_course | 1 | 52 | 52 | 0 |
| enrol | 5 | 100 | moodle | login | 5 | 1466 | 2369 | 0 |
| enrol | 5 | 100 | moodle | open_catalogue | 5 | 2231 | 2466 | 0 |
| enrol | 5 | 100 | moodle | open_enrol_page | 5 | 854 | 925 | 0 |
| enrol | 5 | 100 | moodle | enrol | 5 | 728 | 1300 | 0 |
| enrol | 5 | 100 | moodle | see_my_course | 5 | 1588 | 1588 | 0 |
| enrol | 5 | 100 | fig | login | 5 | 242 | 247 | 0 |
| enrol | 5 | 100 | fig | open_catalogue | 5 | 49 | 62 | 0 |
| enrol | 5 | 100 | fig | open_enrol_page | 5 | 47 | 48 | 0 |
| enrol | 5 | 100 | fig | enrol | 5 | 61 | 62 | 0 |
| enrol | 5 | 100 | fig | see_my_course | 5 | 51 | 63 | 0 |
| enrol | 10 | 100 | moodle | login | 10 | 963 | 1437 | 0 |
| enrol | 10 | 100 | moodle | open_catalogue | 10 | 1249 | 1686 | 0 |
| enrol | 10 | 100 | moodle | open_enrol_page | 10 | 686 | 1023 | 0 |
| enrol | 10 | 100 | moodle | enrol | 10 | 788 | 1043 | 0 |
| enrol | 10 | 100 | moodle | see_my_course | 10 | 1380 | 2060 | 0 |
| enrol | 10 | 100 | fig | login | 10 | 273 | 296 | 0 |
| enrol | 10 | 100 | fig | open_catalogue | 10 | 51 | 67 | 0 |
| enrol | 10 | 100 | fig | open_enrol_page | 10 | 51 | 62 | 0 |
| enrol | 10 | 100 | fig | enrol | 10 | 59 | 62 | 0 |
| enrol | 10 | 100 | fig | see_my_course | 10 | 51 | 69 | 0 |

## k6 load test (2 minutes per run)

Time = server time of the requests of one flow.

| Flow | Users at once | System | Flows done | Median (ms) | p95 (ms) | Errors (%) | Requests/s |
|---|---:|---|---:|---:|---:|---:|---:|
| login | 20 | moodle | 1991 | 159.0 | 250.2 | 0.00 | 65.1 |
| login | 20 | fig | 2220 | 83.2 | 97.7 | 0.00 | 55.2 |
| login | 50 | moodle | 4661 | 211.9 | 273.9 | 0.00 | 153.3 |
| login | 50 | fig | 5573 | 76.7 | 87.3 | 0.00 | 138.0 |
| login | 100 | moodle | 5049 | 1085.3 | 1796.7 | 0.00 | 165.4 |
| login | 100 | fig | 10988 | 85.6 | 121.4 | 0.00 | 272.0 |
| grade | 20 | moodle | 2191 | 81.6 | 101.9 | 0.32 | 18.8 |
| grade | 20 | fig | 2340 | 27.4 | 32.9 | 0.00 | 39.3 |
| grade | 50 | moodle | 5355 | 86.7 | 113.4 | 0.00 | 45.8 |
| grade | 50 | fig | 5850 | 27.3 | 31.5 | 0.00 | 97.9 |
| grade | 100 | moodle | 10195 | 109.3 | 220.8 | 0.00 | 87.3 |
| grade | 100 | fig | 11630 | 28.0 | 33.9 | 0.00 | 194.5 |

## JMeter load test (2 minutes per run)

The same flows with Apache JMeter 5.6.3. Its elapsed time includes connecting, and a request with redirects counts once.

| Flow | Users at once | System | Flows done | Median (ms) | p95 (ms) | Errors (%) | Requests/s |
|---|---:|---|---:|---:|---:|---:|---:|
| login | 20 | moodle | 1930 | 175.0 | 226.0 | 0.00 | 80.4 |
| login | 20 | fig | 2200 | 75.0 | 116.0 | 0.00 | 55.0 |
| login | 50 | moodle | 4622 | 203.0 | 315.0 | 0.00 | 192.6 |
| login | 50 | fig | 5500 | 76.0 | 87.0 | 0.00 | 137.5 |
| login | 100 | moodle | 5237 | 996.0 | 1660.2 | 0.00 | 218.3 |
| login | 100 | fig | 10861 | 84.0 | 115.0 | 0.00 | 271.6 |
| grade | 20 | moodle | 2169 | 79.0 | 100.0 | 0.23 | 18.9 |
| grade | 20 | fig | 2320 | 27.0 | 34.0 | 0.00 | 39.2 |
| grade | 50 | moodle | 5329 | 85.0 | 105.0 | 0.00 | 46.5 |
| grade | 50 | fig | 5768 | 27.0 | 30.0 | 0.00 | 97.5 |
| grade | 100 | moodle | 10107 | 107.0 | 199.0 | 0.00 | 88.4 |
| grade | 100 | fig | 11500 | 27.0 | 32.0 | 0.00 | 194.2 |

## Limits of these numbers
- One run of each case. With 1 browser user a step has 1 to 3 samples, so its median and p95 say little.
- Waits of the new system sit near 47, 95 and 109 ms: Playwright checks the screen in steps, so differences of a few
  tens of milliseconds are below what this measures.
- Both systems, the browsers and the load share one machine.
- The new system covers selected subsystems of Moodle, not all of it: its pages do less work than Moodle's.
- Moodle's `open_catalogue` includes a second click (category, then course); the new system lists the courses at once.
- The only errors were Moodle's, in the first `grade` run of each load tool right after a reset (20 users): 0.32 % in
  k6 and 0.23 % in JMeter. In JMeter they were 5 requests in the first 0.3 s, answered with HTTP 404. On 2026-11-30 a
  warm-up run came first and these runs had no errors. The new system had no errors.

## Changes to the test scripts before these runs
- The browsers now ask for English (`locale: en-US`). Since #58 the new system shows the browser's language, and Chrome
  on this machine asks for Turkish first: in the first run of A every new-system user waited for the English label
  "Username" and failed. That run was thrown away; the tables above come from the run after the change.
- `record_modules.js`: the new course page lists a coming assignment twice (a card on top and its section), so the
  recording clicks the first link.
- Moodle's guided tours covered two recordings made right after a reset without `seed`; they were recorded again after
  `seed`, which turns the tours off.

## Screen recordings and presentation
[`docs/presentation/eski-yeni-moodle-test-karsilastirmasi.pptx`](../../../presentation/eski-yeni-moodle-test-karsilastirmasi.pptx)
(videos inside) and the [PDF](../../../presentation/eski-yeni-moodle-test-karsilastirmasi.pdf) now show these numbers
and recordings of the new interface; only the six videos, their cover pictures, the charts of slides 4 and 5 and the
numbers in their text changed. The recordings are demonstrations; no number above was measured while recording.
