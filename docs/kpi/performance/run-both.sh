#!/usr/bin/env bash
# Measures both systems on this machine, one after the other, in three rounds (Moodle, then the new system, in
# each round), and prints the comparison. Both must run with the sample data:
#   Moodle:     docker compose -f infra/docker-compose.yml up -d moodle  (+ infra/sample-data/load.sh), port 8000
#   New system: docker compose -f infra/docker-compose.yml up -d fig-frontend, port 8081
#
#   ./docs/kpi/performance/run-both.sh [results folder]     (default docs/kpi/performance/results/<today>)
#
# Reads SAMPLE_USER_PASSWORD and MOODLE_WS_TOKEN from infra/.env. One round takes about 5 minutes.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$root"
out="${1:-docs/kpi/performance/results/$(date +%F)}"
set -a; . infra/.env; set +a
mkdir -p "$out/moodle" "$out/fig"
for r in 1 2 3; do
    for mode in baseline load; do
        k6 run -q -e MODE=$mode -e RUN=$r -e OUT_DIR="$out/moodle" -e BASE_URL="${MOODLE_URL:-http://localhost:8000}" \
            docs/kpi/performance/moodle-perf.js
        sleep 10
        k6 run -q -e MODE=$mode -e RUN=$r -e OUT_DIR="$out/fig" -e BASE_URL="${FIG_URL:-http://localhost:8081}" \
            docs/kpi/performance/fig-perf.js
        sleep 10
    done
done
python3 docs/kpi/performance/compare.py "$out/moodle" "$out/fig" | tee "$out/summary.md"
