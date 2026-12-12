# JMeter load test jmeter-2026-12-08_233444

Users in each system: 100. Duration of each run: 120 s.
Time = elapsed time of the requests of one flow, without think time. A request with its redirects counts once.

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
