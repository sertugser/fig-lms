# Real browser test ui-2026-12-08_222542

Wait = from the click until the result is on the screen. Each login and grade user repeats the flow 3 times. Background load: k6 flow `grade`.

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
