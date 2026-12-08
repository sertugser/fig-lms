"""Real browser tests of Moodle and the new system: Artillery starts Chrome users that walk through the screens.

    python tests/load/ui/run_ui.py record                      one visible user per flow and system, saved as video
    python tests/load/ui/run_ui.py test                        1, 5 and 10 browser users (step A)
    python tests/load/ui/run_ui.py test --background 0,50,100  the same, again with k6 load behind them (step C)
    python tests/load/ui/run_ui.py test --flows login --users 1

Both systems must be running with the sample data and the test users (python tests/load/run.py seed).
The enrol flow uses every test user once: run ./reset.sh and seed again before repeating it.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from collections import namedtuple
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import run as load  # noqa: E402  (the k6 runner: settings, addresses, k6)

FLOWS = ("login", "grade", "enrol")
STEPS = ("login", "open_course", "open_grades", "open_catalogue", "open_enrol_page", "enrol", "see_my_course")
K6_ADDRESS = "localhost:6565"
K6_API = f"http://{K6_ADDRESS}/v1/status"
HEADER = (
    "| Flow | Browser users | Background users | System | Step | Times | Median wait (ms) | p95 wait (ms) "
    "| Failed users |\n|---|---:|---:|---|---|---:|---:|---:|---:|"
)

Run = namedtuple("Run", "flow users background system offset")


def plan(flows, users, backgrounds):
    """Every run in order. An enrol run starts after the test users that earlier enrol runs of the system used."""
    runs = []
    used = {system: 0 for system in load.SYSTEMS}
    for flow in flows:
        for background in backgrounds:
            for level in users:
                for system in load.SYSTEMS:
                    offset = 0
                    if flow == "enrol":
                        offset = used[system]
                        used[system] += level
                    runs.append(Run(flow, level, background, system, offset))
    return runs


def config(run, target, video_dir, show):
    # The new system shows the browser's language; the flows click on the English labels.
    context = {"viewport": {"width": 1440, "height": 900}, "locale": "en-US"}
    if video_dir:
        context["recordVideo"] = {"dir": video_dir, "size": {"width": 1440, "height": 900}}
    return {
        "config": {
            "target": target,
            "processor": (HERE / "flows.js").as_posix(),
            # arrivalCount: exactly this many users, all started in the first second.
            "phases": [{"duration": 1, "arrivalCount": run.users}],
            "engines": {"playwright": {
                "launchOptions": {"headless": not show},
                "contextOptions": context,
                "defaultTimeout": 60,
                "defaultNavigationTimeout": 60,
            }},
        },
        "scenarios": [{"name": f"{run.system} {run.flow}", "engine": "playwright",
                       "testFunction": f"{run.system}_{run.flow}"}],
    }


def rows(run, exit_code, report, background):
    """Table lines of one run, one per step. A broken run, or one without its background load, shows no numbers."""
    start = f"| {run.flow} | {run.users} | {run.background} | {run.system} |"
    problem = background
    steps, failed = {}, 0
    if exit_code != 0 or report is None:
        problem = f"artillery exit {exit_code}"
    elif not problem:
        failed = report["aggregate"]["counters"].get("vusers.failed", 0)
        steps = {name.removeprefix("browser.step."): values
                 for name, values in report["aggregate"]["summaries"].items() if name.startswith("browser.step.")}
        if not steps:
            problem = f"no step finished, {failed} users failed"
    if problem:
        return [f"{start} FAILED ({problem}) | – | – | – | – |"]
    order = sorted(steps, key=lambda name: (STEPS.index(name) if name in STEPS else len(STEPS), name))
    return [f"{start} {name} | {steps[name]['count']} | {steps[name]['median']:.0f} | {steps[name]['p95']:.0f} "
            f"| {failed} |" for name in order]


def background_problem(alive, summary):
    """Why the k6 load behind a browser run cannot be trusted, or None."""
    if not alive:
        return "background load stopped early"
    if not summary or "flows" not in summary:
        return "background load left no numbers"
    errors = summary["flow_failed"]["rate"]
    if errors > 0.01:
        return f"background load had {errors * 100:.0f} % errors"
    return None


def background_command(k6, system):
    # k6 serves its API only when --address is given.
    return [k6, "run", "-q", "--address", K6_ADDRESS, str(HERE.parent / f"{system}.js")]


def start_background(run, target, env, users, flow, result):
    settings = {"FLOW": flow, "VUS": str(run.background), "DURATION": "30m", "USERS": str(users),
                "BASE_URL": target, "OUT": result.as_posix()}
    return subprocess.Popen(background_command(load.find_k6(), run.system), env={**os.environ, **env, **settings})


def stop_background(process, result):
    """Ends k6 through its local API so that it still writes its numbers. Returns what background_problem needs."""
    alive = process.poll() is None
    if alive:
        body = {"data": {"type": "status", "id": "default", "attributes": {"stopped": True}}}
        request = urllib.request.Request(K6_API, data=json.dumps(body).encode(), method="PATCH",
                                         headers={"Content-Type": "application/json"})
        try:
            urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=10).close()
            process.wait(timeout=60)
        except (OSError, subprocess.TimeoutExpired):
            process.kill()
            process.wait()
    summary = json.loads(result.read_text(encoding="utf-8")) if result.exists() else None
    return alive, summary


def artillery(run, target, env, folder, video_dir, show, iterations, think_ms):
    name = f"{run.flow}-{run.users}-bg{run.background}-{run.system}"
    config_file, report_file = folder / f"{name}.config.json", folder / f"{name}.json"
    config_file.write_text(json.dumps(config(run, target, video_dir, show), indent=2), encoding="utf-8")
    entry = HERE / "node_modules" / "artillery" / "bin" / "run"
    if not entry.exists():
        sys.exit("Artillery is not installed: run npm ci in tests/load/ui")
    code = subprocess.run(
        [shutil.which("node"), str(entry), "run", str(config_file), "--output", str(report_file)],
        cwd=HERE,
        env={**os.environ, **env, "ARTILLERY_DISABLE_TELEMETRY": "true", "USER_OFFSET": str(run.offset),
             "ITERATIONS": str(iterations), "THINK_MS": str(think_ms)},
    ).returncode
    return code, json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else None


def new_folder():
    folder = HERE.parent / "results" / f"ui-{datetime.now():%Y-%m-%d_%H%M%S}"
    folder.mkdir(parents=True)
    return folder


def test(args, flows):
    env = load.load_env()
    runs = plan(flows, args.users, args.background)
    needed = max(r.offset + r.users for r in runs)
    if needed > args.seeded_users:
        sys.exit(f"These runs need {needed} test users, {args.seeded_users} are seeded. "
                 "Seed more (run.py seed --users N) and pass --seeded-users N.")
    folder = new_folder()
    lines = []
    for run in runs:
        target = load.urls(env)[run.system]
        print(f"\n== {run.flow}: {run.users} browser user(s), {run.background} background, {run.system}", flush=True)
        problem = None
        if run.background:
            result = folder / f"{run.flow}-{run.users}-bg{run.background}-{run.system}.k6.json"
            process = start_background(run, target, env, args.seeded_users, args.background_flow, result)
            try:
                time.sleep(args.warmup)
                code, report = artillery(run, target, env, folder, None, False, args.iterations, args.think)
            finally:
                alive, summary = stop_background(process, result)
            problem = background_problem(alive, summary)
        else:
            code, report = artillery(run, target, env, folder, None, False, args.iterations, args.think)
        lines += rows(run, code, report, problem)
        time.sleep(args.pause)
    text = (
        f"# Real browser test {folder.name}\n\nWait = from the click until the result is on the screen. "
        f"Each login and grade user repeats the flow {args.iterations} times. "
        f"Background load: k6 flow `{args.background_flow}`.\n\n" + "\n".join([HEADER, *lines]) + "\n"
    )
    (folder / "summary.md").write_text(text, encoding="utf-8")
    print(f"\n{text}\nSaved: {folder / 'summary.md'}")
    return 1 if any("FAILED" in line for line in lines) else 0


def record(args, flows):
    """One user per flow and system in a visible Chrome window, saved as video. Not a measurement."""
    env = load.load_env()
    folder = new_folder()
    bad = 0
    for run in plan(flows, [1], [0]):
        videos = folder / "video" / f"{run.system}-{run.flow}"
        print(f"\n== recording {run.flow}, {run.system}", flush=True)
        # The enrol recordings take the last test users, so that the test runs keep theirs.
        if run.flow == "enrol":
            run = run._replace(offset=args.seeded_users - 1)
        code, report = artillery(run, load.urls(env)[run.system], env, folder, videos.as_posix(), True, 1, args.think)
        saved = list(videos.glob("*.webm"))
        finished = report is not None and report["aggregate"]["counters"].get("vusers.completed", 0) == 1
        ok = code == 0 and finished and bool(saved)
        bad += not ok
        print(f"{'Saved' if ok else 'FAILED'}: {', '.join(str(v) for v in saved) or 'no video'}")
    return 1 if bad else 0


def numbers(text):
    return [int(value) for value in text.split(",")]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["test", "record"])
    parser.add_argument("--flows", default=",".join(FLOWS), help="comma separated: " + ", ".join(FLOWS))
    parser.add_argument("--users", type=numbers, default=[1, 5, 10], help="browser users at once (default 1,5,10)")
    parser.add_argument("--background", type=numbers, default=[0], help="k6 users behind them (default 0; C: 0,50,100)")
    parser.add_argument("--background-flow", choices=load.FLOWS, default="grade")
    parser.add_argument("--iterations", type=int, default=3, help="repeats per login and grade user (default 3)")
    parser.add_argument("--think", type=int, default=1000, help="pause between steps in ms (default 1000)")
    parser.add_argument("--seeded-users", type=int, default=100, help="test users in each system (default 100)")
    parser.add_argument("--warmup", type=int, default=20, help="seconds of background load before the browsers start")
    parser.add_argument("--pause", type=int, default=10, help="seconds between runs (default 10)")
    args = parser.parse_args()
    flows = args.flows.split(",")
    unknown = [flow for flow in flows if flow not in FLOWS]
    if unknown:
        parser.error(f"unknown flow: {', '.join(unknown)}")
    return record(args, flows) if args.command == "record" else test(args, flows)


if __name__ == "__main__":
    sys.exit(main())
