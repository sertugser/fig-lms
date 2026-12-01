"""The login and grade flows of tests/load/run.py, measured with Apache JMeter instead of k6.

    python tests/load/jmeter/run_jmeter.py                     login and grade at 20, 50 and 100 users
    python tests/load/jmeter/run_jmeter.py --flows login --vus 2 --duration 20

Needs the running systems with the test users (python tests/load/run.py seed), Java and JMeter. JMeter is found
through JMETER_HOME or the PATH. The plans moodle.jmx and fig.jmx also open in the JMeter window.
"""

import argparse
import csv
import os
import shutil
import statistics
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import run as load  # noqa: E402  (the k6 runner: settings, ports, result table)

FLOW_LABEL = "flow"  # the Transaction Controller around the requests of one flow


def percentile(ordered, share):
    """Linear interpolation between the closest ranks, as k6 computes its percentiles."""
    position = share * (len(ordered) - 1)
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (position - low) * (ordered[high] - ordered[low])


def metrics(samples, seconds):
    """The numbers of one run in the shape that run.row prints, from the lines of a JMeter result file."""
    flows = [s for s in samples if s["label"] == FLOW_LABEL]
    if not flows:
        return None
    times = sorted(int(s["elapsed"]) for s in flows if s["success"] == "true")
    values = {
        "flows": {"count": len(times)},
        "flow_failed": {"rate": (len(flows) - len(times)) / len(flows)},
        "http_reqs": {"rate": (len(samples) - len(flows)) / seconds},
    }
    if times:
        values["flow_time"] = {"med": statistics.median(times), "p(95)": percentile(times, 0.95)}
    return values


def find_jmeter():
    home = os.environ.get("JMETER_HOME")
    found = shutil.which("jmeter.bat" if os.name == "nt" else "jmeter")
    if home:
        found = str(Path(home) / "bin" / ("jmeter.bat" if os.name == "nt" else "jmeter"))
    if not found or not Path(found).exists():
        sys.exit("JMeter is not found: set JMETER_HOME to its folder")
    return found


def jmeter_run(system, flow, vus, duration, users, env, out):
    result = out / f"{flow}-{vus}-{system}.jtl"
    port = env.get("MOODLE_PORT", "8000") if system == "moodle" else env.get("FIG_PORT", "8081")
    # The password goes in through the environment (the plan reads it there), not on the command line.
    code = subprocess.run(
        [find_jmeter(), "-n", "-t", str(HERE / f"{system}.jmx"), "-l", str(result),
         "-j", str(out / f"{flow}-{vus}-{system}.log"),
         f"-J{flow}_vus={vus}", f"-Jduration={duration}", f"-Jusers={users}", f"-Jport={port}"],
        env={**os.environ, **env},
        stdout=subprocess.DEVNULL,
    ).returncode
    if not result.exists():
        return code, None
    with open(result, newline="", encoding="utf-8") as lines:
        return code, metrics(list(csv.DictReader(lines)), duration)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--flows", default=",".join(load.FLOWS), help="comma separated: " + ", ".join(load.FLOWS))
    parser.add_argument("--vus", default="20,50,100", help="users at once, comma separated (default 20,50,100)")
    parser.add_argument("--duration", type=int, default=120, help="seconds per run (default 120)")
    parser.add_argument("--users", type=int, default=100, help="test users in each system (default 100)")
    parser.add_argument("--pause", type=int, default=10, help="seconds between runs (default 10)")
    args = parser.parse_args()
    flows = args.flows.split(",")
    unknown = [flow for flow in flows if flow not in load.FLOWS]
    if unknown:
        parser.error(f"unknown flow: {', '.join(unknown)}")
    env = load.load_env()
    out = HERE.parent / "results" / f"jmeter-{datetime.now():%Y-%m-%d_%H%M%S}"
    out.mkdir(parents=True)
    rows = []
    for flow in flows:
        for vus in (int(v) for v in args.vus.split(",")):
            for system in load.SYSTEMS:
                print(f"\n== {flow}, {vus} users at once, {system}", flush=True)
                code, values = jmeter_run(system, flow, vus, args.duration, args.users, env, out)
                rows.append(load.row(flow, vus, system, code, values).replace("k6 exit", "jmeter exit"))
                print(rows[-1], flush=True)
                time.sleep(args.pause)
    report = (
        f"# JMeter load test {out.name}\n\nUsers in each system: {args.users}. Duration of each run: "
        f"{args.duration} s.\nTime = elapsed time of the requests of one flow, without think time. A request with its "
        "redirects counts once.\n\n" + "\n".join([load.HEADER, *rows]) + "\n"
    )
    (out / "summary.md").write_text(report, encoding="utf-8")
    print(f"\n{report}\nSaved: {out / 'summary.md'}")
    return 1 if any("FAILED" in line for line in rows) else 0


if __name__ == "__main__":
    sys.exit(main())
