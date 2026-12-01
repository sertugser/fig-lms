# Real browser test ui-2026-11-30_000814

Wait = from the click until the result is on the screen. Each login and grade user repeats the flow 3 times. Background load: k6 flow `grade`.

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
