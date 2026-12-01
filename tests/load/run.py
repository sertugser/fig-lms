"""Load tests of Moodle and the new system: creates the test users and runs the same flows on both with k6.

    python tests/load/run.py seed                 create the users in both systems (again after ./reset.sh)
    python tests/load/run.py test                 every flow at 20, 50 and 100 users, Moodle and the new system
    python tests/load/run.py test --flows login --vus 5 --duration 30s

Both systems must be running with the sample data (./demo.sh). Settings come from infra/.env.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SYSTEMS = ("moodle", "fig")
# The flows that both scripts have, so that every row has its counterpart.
FLOWS = ("login", "grade")
HEADER = (
    "| Flow | Users at once | System | Flows done | Median (ms) | p95 (ms) | Errors (%) | Requests/s |\n"
    "|---|---:|---|---:|---:|---:|---:|---:|"
)


def parse_env(text):
    pairs = (line.split("=", 1) for line in text.splitlines() if "=" in line and not line.startswith("#"))
    return {key.strip(): value.strip() for key, value in pairs}


def row(flow, vus, system, exit_code, metrics):
    """One line of the result table. Numbers of a broken run are never shown."""
    problem = None
    if exit_code != 0 or metrics is None:
        problem = f"k6 exit {exit_code}"
    elif "flow_time" not in metrics:
        problem = "no flow completed"
    if problem:
        return f"| {flow} | {vus} | {system} | FAILED ({problem}) | – | – | – | – |"
    times = metrics["flow_time"]
    return (
        f"| {flow} | {vus} | {system} | {metrics['flows']['count']} | {times['med']:.1f} | {times['p(95)']:.1f} "
        f"| {metrics['flow_failed']['rate'] * 100:.2f} | {metrics['http_reqs']['rate']:.1f} |"
    )


def load_env():
    env_file = ROOT / "infra" / ".env"
    if not env_file.exists():
        sys.exit("infra/.env is missing. Start the systems first: ./demo.sh (Git Bash).")
    return parse_env(env_file.read_text(encoding="utf-8"))


def find_k6():
    k6 = shutil.which("k6") or r"C:\Program Files\k6\k6.exe"
    if not Path(k6).exists():
        sys.exit("k6 is not installed: winget install -e --id GrafanaLabs.k6")
    return k6


def k6_run(script, settings, env):
    """Runs one k6 script. Settings and passwords go in as environment variables, not on the command line."""
    return subprocess.run([find_k6(), "run", "-q", str(HERE / script)], env={**os.environ, **env, **settings}).returncode


def urls(env):
    return {
        "moodle": f"http://localhost:{env.get('MOODLE_PORT', '8000')}",
        "fig": f"http://localhost:{env.get('FIG_PORT', '8081')}",
    }


def seed(users):
    env = load_env()
    print(f"== Moodle: {users} test users", flush=True)
    with open(HERE / "seed-moodle.php", "rb") as script:
        moodle = subprocess.run(
            ["docker", "compose", "-f", str(ROOT / "infra" / "docker-compose.yml"), "exec", "-T", "-u", "www-data",
             "moodle", "php", "--", str(users)],
            stdin=script,
        )
    if moodle.returncode != 0:
        sys.exit("Creating the Moodle users failed (see above). Is Moodle running?")
    print(f"== New system: {users} test users", flush=True)
    if k6_run("seed-fig.js", {"USERS": str(users), "BASE_URL": urls(env)["fig"]}, env) != 0:
        sys.exit("Creating the users of the new system failed (see above). Is it running?")


def test(flows, levels, duration, users, pause):
    env = load_env()
    out = HERE / "results" / datetime.now().strftime("%Y-%m-%d_%H%M%S")
    out.mkdir(parents=True)
    rows = []
    for flow in flows:
        for vus in levels:
            for system in SYSTEMS:
                print(f"\n== {flow}, {vus} users at once, {system}", flush=True)
                result = out / f"{flow}-{vus}-{system}.json"
                code = k6_run(
                    f"{system}.js",
                    {"FLOW": flow, "VUS": str(vus), "DURATION": duration, "USERS": str(users),
                     "BASE_URL": urls(env)[system], "OUT": result.as_posix()},
                    env,
                )
                metrics = json.loads(result.read_text(encoding="utf-8")) if result.exists() else None
                rows.append(row(flow, vus, system, code, metrics))
                time.sleep(pause)
    report = (
        f"# Load test {out.name}\n\nUsers in each system: {users}. Duration of each run: {duration}.\n"
        "Time = server time of the requests of one flow, without static files and browser rendering.\n\n"
        + "\n".join([HEADER, *rows])
        + "\n"
    )
    (out / "summary.md").write_text(report, encoding="utf-8")
    print(f"\n{report}\nSaved: {out / 'summary.md'}")
    return 1 if any("FAILED" in line for line in rows) else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["seed", "test"])
    parser.add_argument("--users", type=int, default=100, help="test users in each system (default 100)")
    parser.add_argument("--flows", default=",".join(FLOWS), help="comma separated: " + ", ".join(FLOWS))
    parser.add_argument("--vus", default="20,50,100", help="users at once, comma separated (default 20,50,100)")
    parser.add_argument("--duration", default="2m", help="length of each run (default 2m)")
    parser.add_argument("--pause", type=int, default=10, help="seconds between runs (default 10)")
    args = parser.parse_args()
    if args.command == "seed":
        seed(args.users)
        return 0
    flows = args.flows.split(",")
    unknown = [flow for flow in flows if flow not in FLOWS]
    if unknown:
        parser.error(f"unknown flow for the comparison: {', '.join(unknown)}")
    return test(flows, [int(v) for v in args.vus.split(",")], args.duration, args.users, args.pause)


if __name__ == "__main__":
    sys.exit(main())
