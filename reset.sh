#!/usr/bin/env bash
# Puts both systems back to the demo start, so the demo can be run again (about 2 minutes, works offline):
#   Moodle:     the database and moodledata saved by demo.sh (infra/.demo/), then the demo settings again
#   New system: a new empty database (Flyway loads the sample data again) and no stored files
#
#   ./reset.sh
set -euo pipefail
# Git Bash on Windows: pass container paths such as /var/www to docker unchanged.
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$root"
compose=(docker compose -f infra/docker-compose.yml)
snapshots=infra/.demo

if [[ ! -f infra/.env || ! -f "$snapshots/moodle-db.dump" || ! -f "$snapshots/moodledata.tar.gz" ]]; then
    echo "No demo start saved yet. Run ./demo.sh first." >&2
    exit 1
fi
set -a; . infra/.env; set +a
project="${COMPOSE_PROJECT_NAME:-fig-lms}"   # the name: of infra/docker-compose.yml

echo "== Moodle: back to the saved demo start"
# Works whether the systems are running, stopped (./demo.sh stop) or removed.
"${compose[@]}" up -d --no-build --wait moodle-db >/dev/null
"${compose[@]}" stop moodle moodle-cron >/dev/null
"${compose[@]}" exec -T moodle-db pg_restore -U moodle -d moodle --clean --if-exists --no-owner \
    <"$snapshots/moodle-db.dump"
"${compose[@]}" run -T --rm --no-deps --entrypoint sh moodle -c \
    'find /var/www/moodledata -mindepth 1 -delete && tar -C /var/www/moodledata -xzf -' <"$snapshots/moodledata.tar.gz"
"${compose[@]}" up -d --no-build moodle moodle-cron >/dev/null

echo "== New system: new database with the sample data"
"${compose[@]}" rm -sf fig-frontend fig-backend fig-db >/dev/null
docker volume rm -f "${project}_fig-db" "${project}_fig-files" >/dev/null
"${compose[@]}" up -d --no-build fig-frontend >/dev/null

# The same waiting and demo settings as demo.sh (the settings are also in the Moodle snapshot; applying them again
# costs nothing and covers a snapshot taken before a change of infra/demo/moodle-demo.php).
DEMO_NO_BUILD=1 exec ./demo.sh _after-reset
