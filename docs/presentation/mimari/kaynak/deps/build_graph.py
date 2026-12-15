"""Build v3/graph.json: the layered backend graph of both systems for the four measured screens.

    python deps/build_graph.py --moodle <moodle v5.3.1>/public --backend ../../../../backend/src/main/java \
        --trace v2/trace.json --out v3/graph.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from graph_deps import fig_graph, moodle_graph

FLOW_NAMES = {"login": "Giriş", "course": "Ders sayfası", "assignment": "Ödev sayfası", "grader": "Not defteri"}


def flows_from_trace(trace: dict, side: str) -> dict[str, list[str]]:
    return {k: [f"{r['method']} {r['path']}" for r in trace[k][side]["requests"]] for k in FLOW_NAMES}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--moodle", required=True)
    ap.add_argument("--backend", required=True)
    ap.add_argument("--trace", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    trace = json.loads(Path(a.trace).read_text(encoding="utf-8"))
    out = {
        "flows": FLOW_NAMES,
        "moodle": moodle_graph(Path(a.moodle), flows_from_trace(trace, "moodle")),
        "fig": fig_graph(Path(a.backend), flows_from_trace(trace, "fig")),
        "source": {"moodle": "v5.3.1 (git tag)", "fig": "backend/src/main/java",
                   "requests": "v2/trace.json (" + trace["_meta"]["date"] + ")"},
    }
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    for s in ("moodle", "fig"):
        print(s, out[s]["stats"])


if __name__ == "__main__":
    main()
