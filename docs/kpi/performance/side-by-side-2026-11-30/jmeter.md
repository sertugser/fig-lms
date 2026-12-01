# JMeter load test jmeter-2026-11-30_090904

Users in each system: 100. Duration of each run: 120 s.
Time = elapsed time of the requests of one flow, without think time. A request with its redirects counts once.

| Flow | Users at once | System | Flows done | Median (ms) | p95 (ms) | Errors (%) | Requests/s |
|---|---:|---|---:|---:|---:|---:|---:|
| login | 20 | moodle | 1972 | 167.0 | 216.0 | 0.00 | 82.2 |
| login | 20 | fig | 2202 | 74.0 | 93.0 | 0.00 | 55.1 |
| login | 50 | moodle | 4600 | 215.0 | 277.0 | 0.00 | 191.7 |
| login | 50 | fig | 5503 | 77.0 | 94.0 | 0.00 | 137.6 |
| login | 100 | moodle | 5099 | 1074.0 | 1720.0 | 0.00 | 212.5 |
| login | 100 | fig | 10877 | 83.0 | 109.0 | 0.00 | 272.0 |
| grade | 20 | moodle | 2181 | 77.0 | 95.0 | 0.00 | 19.0 |
| grade | 20 | fig | 2320 | 24.0 | 27.0 | 0.00 | 39.2 |
| grade | 50 | moodle | 5324 | 78.0 | 101.0 | 0.00 | 46.5 |
| grade | 50 | fig | 5786 | 24.0 | 28.0 | 0.00 | 97.7 |
| grade | 100 | moodle | 10203 | 102.0 | 179.0 | 0.00 | 89.2 |
| grade | 100 | fig | 11500 | 24.0 | 28.0 | 0.00 | 194.2 |
