| KPI | What | Runs | Moodle median (ms) | Moodle p95 (ms) | New median (ms) | New p95 (ms) | New p95 ≤ Moodle p95 |
|---|---|---:|---:|---:|---:|---:|---|
| PERF-01 | Login (POST + redirect to dashboard) | 3 + 3 | 198.0 | 240.8 | **86.8** | **99.9** | yes |
| PERF-02 | Course page (CS101, student) | 3 + 3 | 87.3 | 112.0 | **10.8** | **13.7** | yes |
| PERF-03 | Assignment page (submission status, student) | 3 + 3 | 129.9 | 150.8 | **15.8** | **22.1** | yes |
| PERF-04 | Gradebook (grader report, teacher) | 3 + 3 | 124.5 | 141.7 | **14.9** | **18.3** | yes |
| PERF-05 | REST core_course_get_courses | 3 + 3 | 34.6 | 41.5 | **2.4** | **3.2** | yes |
| PERF-06 | Course page, 20 concurrent users | 3 + 3 | 105.3 | 150.8 | **12.4** | **21.5** | yes |

- Highest error rate in any run: Moodle 0.00%, new system 0.00%.
- Moodle, load run 1: 1063 course page loads (17.4/s), failed HTTP requests 0.00%
- Moodle, load run 2: 1067 course page loads (17.5/s), failed HTTP requests 0.00%
- Moodle, load run 3: 1060 course page loads (17.3/s), failed HTTP requests 0.00%
- New system, load run 1: 1180 course page loads (19.4/s), failed HTTP requests 0.00%
- New system, load run 2: 1180 course page loads (19.5/s), failed HTTP requests 0.00%
- New system, load run 3: 1180 course page loads (19.5/s), failed HTTP requests 0.00%
