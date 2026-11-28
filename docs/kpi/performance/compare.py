"""Compares the k6 results of Moodle (moodle-perf.js) and the new system (fig-perf.js) measured on the same machine.

Usage: python3 docs/kpi/performance/compare.py <moodle results folder> <new system results folder>
Prints a Markdown table: per KPI the median and p95 of both systems (median over the runs, as summarize.py), the
target of docs/kpi/performance.md, and whether the new system meets it on this machine (p95 not above Moodle's).
"""
import json
import statistics
import sys
from pathlib import Path

from summarize import KPIS


def load(folder):
    runs = {"baseline": [], "load": []}
    for f in sorted(Path(folder).glob("*-run*.json")):
        data = json.loads(f.read_text())
        runs[data["mode"]].append(data)
    return runs


def values(runs, mode, metric):
    vals = [r["metrics"][metric] for r in runs[mode] if r["metrics"].get(metric)]
    if not vals:
        return None
    return (len(vals), statistics.median(v["med"] for v in vals), statistics.median(v["p(95)"] for v in vals))


def errors(runs):
    return max((r["metrics"]["perf_errors"]["rate"] for m in runs.values() for r in m if r["metrics"].get("perf_errors")),
               default=0.0)


def main() -> None:
    moodle, fig = load(sys.argv[1]), load(sys.argv[2])
    print("| KPI | What | Runs | Moodle median (ms) | Moodle p95 (ms) | New median (ms) | New p95 (ms) | "
          "New p95 ≤ Moodle p95 |")
    print("|---|---|---:|---:|---:|---:|---:|---|")
    for kpi, mode, metric, label in KPIS:
        m, f = values(moodle, mode, metric), values(fig, mode, metric)
        if not m or not f:
            continue
        verdict = "yes" if f[2] <= m[2] else "no"
        print(f"| {kpi} | {label} | {m[0]} + {f[0]} | {m[1]:.1f} | {m[2]:.1f} | **{f[1]:.1f}** | **{f[2]:.1f}** | "
              f"{verdict} |")
    print()
    print(f"- Highest error rate in any run: Moodle {errors(moodle) * 100:.2f}%, new system {errors(fig) * 100:.2f}%.")
    for name, runs in (("Moodle", moodle), ("New system", fig)):
        for r in runs["load"]:
            m = r["metrics"]
            print(f"- {name}, load run {r['run']}: {m['perf_load_requests']['count']} course page loads "
                  f"({m['perf_load_requests']['rate']:.1f}/s), failed HTTP requests {m['http_req_failed']['rate'] * 100:.2f}%")


if __name__ == "__main__":
    main()
