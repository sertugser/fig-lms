#!/usr/bin/env bash
# All golden master tests in one command: the 44 preserved rules, both bug fixes and #13, Moodle vs new system.
#
#   ./run-all.sh                  (in tests/golden-master) everything, then target/golden-master/summary.md
#   ./run-all.sh --prerequisite   only #13, the prerequisite check (PrerequisiteGoldenMasterTest)
#
# 1. Starts a throwaway PostgreSQL 17 in Docker (container fig-golden-master-db, port 55432), unless POSTGRES_HOST is set.
# 2. Builds the backend and starts it on port 18080 with the sample data (Flyway) and its files in target/files.
# 3. With FIG_MIGRATE_FROM_MOODLE=1 (infra/migration/verify.sh sets it): migrates the data of the running Moodle into
#    that database, checks that a second run changes nothing, and compares every migrated row with Moodle.
# 4. Runs the golden master tests. Moodle's answers come from snapshots/ (refresh them from a running Moodle with
#    FetchRules and FetchSnapshots, see README.md); #13 asks Moodle live if it runs and MOODLE_WS_TOKEN is set.
# 5. Restarts the backend with FIG_COURSE_BROWSE_ALL_COURSES=false, the setup of MDL-85503, and runs the bug fixes.
# 6. Stops the backend and the database again, and writes and prints the summary.
#
# Needs Java 21 and, without POSTGRES_HOST, Docker. Windows: run it in Git Bash or WSL.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
out="$here/target/golden-master"

port="${FIG_BACKEND_PORT:-18080}"
export SAMPLE_USER_PASSWORD="${SAMPLE_USER_PASSWORD:-golden-master-pass}"
export FIG_BACKEND_URL="http://localhost:$port"
# The files rules look at the stored contents; the backend and the tests share this folder.
export FIG_FILES_ROOT="$here/target/files"

db_container=""
backend_pid=""
stop_backend() {
    if [[ -n "$backend_pid" ]]; then kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; fi
    backend_pid=""
}
cleanup() {
    stop_backend
    if [[ -n "$db_container" ]]; then docker rm -f "$db_container" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT

if [[ -z "${POSTGRES_HOST:-}" ]]; then
    db_container="fig-golden-master-db"
    export POSTGRES_HOST=localhost POSTGRES_PORT=55432 POSTGRES_DB=fig POSTGRES_USER=fig POSTGRES_PASSWORD=golden-master-db
    echo "Starting PostgreSQL 17 ($db_container, port $POSTGRES_PORT)..."
    docker rm -f "$db_container" >/dev/null 2>&1 || true
    docker run -d --name "$db_container" -p "$POSTGRES_PORT:5432" \
        -e POSTGRES_DB="$POSTGRES_DB" -e POSTGRES_USER="$POSTGRES_USER" -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
        postgres:17 >/dev/null
    for _ in $(seq 1 60); do
        docker exec "$db_container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1 && break
        sleep 1
    done
fi

echo "Building the backend..."
(cd "$root/backend" && ./mvnw -B -q package -DskipTests)
jar="$(ls "$root"/backend/target/fig-lms-backend-*.jar | grep -v plain | head -n 1)"

rm -rf "$FIG_FILES_ROOT"
if [[ "${1:-}" != "--prerequisite" ]]; then rm -rf "$out"; fi
mkdir -p "$out"

# start_backend <log name> [VAR=value ...]: starts the backend with the extra settings and waits until it is up.
start_backend() {
    local log="$here/target/$1.log"
    shift
    echo "Starting the backend on port $port${*:+ with $*}..."
    env "$@" SERVER_PORT="$port" java -jar "$jar" >"$log" 2>&1 &
    backend_pid=$!
    for _ in $(seq 1 90); do
        if curl -fsS -o /dev/null "$FIG_BACKEND_URL/actuator/health" 2>/dev/null; then return 0; fi
        if ! kill -0 "$backend_pid" 2>/dev/null; then
            echo "The backend stopped. Log: $log" >&2
            tail -n 40 "$log" >&2
            exit 1
        fi
        sleep 1
    done
    echo "The backend did not start in 90 seconds. Log: $log" >&2
    exit 1
}

start_backend backend

if [[ "${FIG_MIGRATE_FROM_MOODLE:-}" == "1" ]]; then
    migration="$root/infra/migration"
    echo "Migrating the Moodle data into the new system..."
    "$migration/migrate.sh"
    echo "Running the migration again (must change nothing)..."
    "$migration/migrate.sh" --expect-no-changes
    echo "Comparing every migrated row with Moodle..."
    (cd "$migration" && ./mvnw -B -q compile exec:java -Dexec.mainClass=com.figlms.migration.Verify) | tee "$out/migration.md"
fi

cd "$here"
if [[ "${1:-}" == "--prerequisite" ]]; then
    ./mvnw -B test -Dtest=PrerequisiteGoldenMasterTest -Dgolden.requireBackend=true
    exit 0
fi

status=0
./mvnw -B test -Dgolden.requireBackend=true || status=1

stop_backend
start_backend backend-bugfixes FIG_COURSE_BROWSE_ALL_COURSES=false
./mvnw -B -q test -Dtest=BugFixGoldenMasterTest -Dgolden.requireBackend=true || status=1
stop_backend

./summary.sh "$out" | tee "$out/summary.md"
exit "$status"
