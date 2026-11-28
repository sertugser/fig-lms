#!/usr/bin/env bash
# Golden master #13 (prerequisite check) in one command; run-all.sh does the work.
#
#   ./run-prerequisite-golden-master.sh          only #13
#   ./run-prerequisite-golden-master.sh --all    every golden master test, the same as ./run-all.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ "${1:-}" == "--all" ]]; then
    exec "$here/run-all.sh"
fi
exec "$here/run-all.sh" --prerequisite
