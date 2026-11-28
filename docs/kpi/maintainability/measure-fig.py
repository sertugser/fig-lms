#!/usr/bin/env python3
"""Maintainability KPIs of the new system, measured the same way as Moodle's (measure.py).

Usage (from the repository root, after `cd backend && ./mvnw verify`, which writes the JaCoCo report):
    python docs/kpi/maintainability/measure-fig.py [output-dir] [--check]

Needs: Python 3.9+, `pip install lizard`, and `cloc` on the PATH (the same tools as measure.py).
Writes into output-dir (default: docs/kpi/maintainability/results/fig):
    modules.csv      one row per module (lines, tests, complexity, coverage), plus the frontend
    top5.csv         the 5 most complex functions per module
    functions.csv    every function (module, file, name, ccn, nloc)
and prints the tables as Markdown.

--check exits with 1 when a KPI target of docs/kpi/maintainability.md is missed where CI can hold it:
    MAINT-02  a function or method with CCN above 15 (backend and frontend)
    MAINT-05  a backend module below 80% line coverage
"""
import csv
import json
import os
import statistics
import subprocess
import sys

import lizard

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
BACKEND_MAIN = "backend/src/main/java/com/figlms"
BACKEND_TEST = "backend/src/test/java/com/figlms"
JACOCO_CSV = "backend/target/site/jacoco/jacoco.csv"
# The six modules (package com.figlms.<module>, with its api and internal packages). The few classes directly in
# com.figlms (application, error handler) are shared, like Moodle's core libraries, and not assigned to a module.
MODULES = ["identity", "course", "advising", "assignment", "grading", "planning"]
# Files belong to the course module's file storage in Moodle terms; here it is a module of its own. It is measured
# but has no Moodle baseline row.
EXTRA_MODULES = ["files"]
FRONTEND = "frontend/src"
CCN_LIMIT = 10      # MAINT-03: a function above this counts as "complex" (same as measure.py)
CCN_MAX = 15        # MAINT-02 target
COVERAGE_MIN = 80.0  # MAINT-05 target, per module


def files_under(rel_dir, suffixes):
    full = os.path.join(ROOT, rel_dir)
    for dirpath, dirs, files in os.walk(full):
        dirs[:] = sorted(d for d in dirs if d not in {"node_modules", "dist"})
        for f in sorted(files):
            if f.endswith(suffixes):
                yield os.path.relpath(os.path.join(dirpath, f), ROOT).replace("\\", "/")


def cloc_lines(rels):
    """cloc code lines per file (no blank lines, no comments)."""
    if not rels:
        return {}
    raw = subprocess.run(["cloc", "--json", "--by-file", "--quiet", *[os.path.join(ROOT, r) for r in rels]],
                         capture_output=True, text=True, check=True).stdout
    data = json.loads(raw) if raw.strip() else {}
    return {r: data[os.path.join(ROOT, r)]["code"] for r in rels if os.path.join(ROOT, r) in data}


def functions(rels):
    out = []
    for rel in rels:
        for f in lizard.analyze_file(os.path.join(ROOT, rel)).function_list:
            out.append((rel, (f.long_name.split("(")[0].split() or ["<anonymous>"])[-1], f.cyclomatic_complexity,
                        f.nloc, f.start_line))
    return out


def coverage_by_module():
    path = os.path.join(ROOT, JACOCO_CSV)
    if not os.path.exists(path):
        return {}
    cov = {}
    with open(path, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            parts = r["PACKAGE"].split(".")
            if len(parts) < 3:
                continue
            missed, covered = cov.get(parts[2], (0, 0))
            cov[parts[2]] = (missed + int(r["LINE_MISSED"]), covered + int(r["LINE_COVERED"]))
    return {m: (c, m_ + c) for m, (m_, c) in cov.items()}


def row(name, src, tests, funcs, coverage):
    src_lines = cloc_lines(src)
    test_lines = cloc_lines(tests)
    ccn = [f[2] for f in funcs]
    over = sum(c > CCN_LIMIT for c in ccn)
    code = sum(src_lines.values())
    tested = sum(test_lines.values())
    covered, executable = coverage if coverage else (None, None)
    return {
        "module": name,
        "src_files": len(src), "src_lines": code,
        "test_files": len(tests), "test_lines": tested,
        "test_to_code_ratio": round(tested / code, 3) if code else 0,
        "functions": len(funcs),
        "ccn_mean": round(statistics.mean(ccn), 2) if ccn else 0,
        "ccn_median": statistics.median(ccn) if ccn else 0,
        "ccn_max": max(ccn) if ccn else 0,
        "functions_over_limit": over,
        "pct_over_limit": round(100 * over / len(ccn), 1) if ccn else 0,
        "executable_lines": executable if executable is not None else "",
        "covered_lines": covered if covered is not None else "",
        "line_coverage_pct": round(100 * covered / executable, 1) if executable else "",
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check = "--check" in sys.argv
    out = args[0] if args else os.path.join(ROOT, "docs/kpi/maintainability/results/fig")
    os.makedirs(out, exist_ok=True)
    coverage = coverage_by_module()
    if check and not coverage:
        sys.exit(f"{JACOCO_CSV} is missing: run `cd backend && ./mvnw verify` first.")

    mod_rows, top_rows, fn_rows = [], [], []
    for mod in MODULES + EXTRA_MODULES + ["frontend"]:
        if mod == "frontend":
            src = [r for r in files_under(FRONTEND, (".ts", ".tsx")) if ".test." not in r]
            tests = [r for r in files_under(FRONTEND, (".ts", ".tsx")) if ".test." in r]
            tests += list(files_under("frontend/e2e", (".ts",)))
        else:
            src = list(files_under(f"{BACKEND_MAIN}/{mod}", (".java",)))
            tests = list(files_under(f"{BACKEND_TEST}/{mod}", (".java",)))
        funcs = functions(src)
        mod_rows.append(row(mod, src, tests, funcs, coverage.get(mod)))
        for rank, f in enumerate(sorted(funcs, key=lambda x: -x[2])[:5], 1):
            top_rows.append({"module": mod, "rank": rank, "function": f[1], "file": f[0], "line": f[4],
                             "ccn": f[2], "nloc": f[3]})
        fn_rows += [{"module": mod, "file": f[0], "function": f[1], "ccn": f[2], "nloc": f[3]} for f in funcs]

    for name, rows in (("modules.csv", mod_rows), ("top5.csv", top_rows), ("functions.csv", fn_rows)):
        with open(os.path.join(out, name), "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)

    print("| Module | Code lines | Test lines | Test/code | Functions | Mean CCN | Max CCN | CCN > 10 | Line coverage |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in mod_rows:
        cov = f"{r['line_coverage_pct']}%" if r["line_coverage_pct"] != "" else "–"
        print(f"| {r['module']} | {r['src_lines']:,} | {r['test_lines']:,} | {r['test_to_code_ratio']:.2f} | "
              f"{r['functions']} | {r['ccn_mean']:.2f} | {r['ccn_max']} | {r['functions_over_limit']} "
              f"({r['pct_over_limit']}%) | {cov} |")

    failures = [f"MAINT-02: {f['file']} {f['function']} has CCN {f['ccn']} (at most {CCN_MAX})"
                for f in fn_rows if f["ccn"] > CCN_MAX]
    failures += [f"MAINT-05: module {r['module']} has {r['line_coverage_pct']}% line coverage (at least {COVERAGE_MIN}%)"
                 for r in mod_rows if r["line_coverage_pct"] != "" and r["line_coverage_pct"] < COVERAGE_MIN]
    if coverage:
        failures += [f"MAINT-05: module {r['module']} is missing from {JACOCO_CSV}"
                     for r in mod_rows if r["module"] != "frontend" and r["line_coverage_pct"] == ""]
    if failures:
        print()
        print("\n".join(failures))
    if check and failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
