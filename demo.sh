#!/usr/bin/env bash
# The side-by-side demo: Moodle 5.3.1 and the new system on this machine, with the same sample data.
#
#   ./demo.sh              start both systems and prepare them for the demo (the first time also builds the images
#                          and installs Moodle: about 10 minutes, needs internet; later starts work offline)
#   ./demo.sh migrate      step 0: copy the Moodle data into the new system and compare every row
#   ./demo.sh browse-off   step 8: course browsing off in both systems (MDL-85503); browse-on turns it back on
#   ./demo.sh snapshot     save the current Moodle state as the demo start (reset.sh goes back to it)
#   ./demo.sh stop         stop both systems, keep the data
#
# ./reset.sh puts both systems back to the demo start. Needs Docker (Docker Desktop on macOS and Windows) and bash
# (on Windows: Git Bash or WSL). Settings are in infra/.env, which is created on the first run.
set -euo pipefail
# Git Bash on Windows: pass container paths such as /var/www to docker unchanged.
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
# Without that conversion, a Windows program such as Git Bash's curl gets /dev/null literally and cannot write to it.
null_device=/dev/null
case "$(uname -s)" in MINGW*) null_device=NUL ;; esac  # Git Bash; MSYS2 and Cygwin curl know /dev/null
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$root"
compose=(docker compose -f infra/docker-compose.yml)
env_file=infra/.env
snapshots=infra/.demo

say() { printf '\n== %s\n' "$*"; }

ensure_env() {
    [[ -f "$env_file" ]] && return
    say "Creating $env_file (local settings, never committed)"
    random() { od -An -N16 -tx1 /dev/urandom | tr -d ' \n'; }
    sed -e "s/^MOODLE_DB_PASSWORD=.*/MOODLE_DB_PASSWORD=$(random)/" \
        -e "s/^FIG_DB_PASSWORD=.*/FIG_DB_PASSWORD=$(random)/" \
        -e "s/^MOODLE_WS_TOKEN=.*/MOODLE_WS_TOKEN=$(random)/" \
        infra/.env.example >"$env_file"
    chmod 600 "$env_file"
}

load_env() { set -a; . "$env_file"; set +a; }

# wait_for <name> <url> <expected HTTP status> <seconds>
wait_for() {
    local i
    for ((i = 0; i < $4; i += 5)); do
        [[ "$(curl -s --max-time 10 -o "$null_device" -w '%{http_code}' "$2" || true)" == "$3" ]] && return 0
        sleep 5
    done
    echo "$1 did not answer at $2 within $4 seconds. Logs: docker compose -f infra/docker-compose.yml logs" >&2
    exit 1
}

moodle_url() { echo "http://localhost:${MOODLE_PORT:-8000}"; }
fig_url() { echo "http://localhost:${FIG_PORT:-8081}"; }
wait_moodle() { wait_for Moodle "$(moodle_url)/login/index.php" 200 900; }
wait_fig() { wait_for "The new system" "$(fig_url)/api/identity/me" 401 300; }

moodle_demo() { "${compose[@]}" exec -T -u www-data moodle php -- "$1" <infra/demo/moodle-demo.php; }

# fig_admin <method> <path> [json]: a call as the new system's administrator (sample password).
fig_admin() {
    # The password goes in on stdin, not on the command line (where ps would show it).
    curl -fsS --max-time 30 -o "$null_device" -K - -X "$1" -H 'Content-Type: application/json' \
        ${3:+-d "$3"} "$(fig_url)$2" <<<"user = \"admin:$SAMPLE_USER_PASSWORD\""
}

prepare_fig() {
    fig_admin PUT /api/course/courses/CS201/self-enrolment '{"enabled":true}'
    echo "New system: self enrolment in CS201 on (lockout after 5 failures in 15 minutes is its default)."
}

# fig_browse true|false: restarts the backend with FIG_COURSE_BROWSE_ALL_COURSES (sessions end: log in again).
fig_browse() {
    FIG_COURSE_BROWSE_ALL_COURSES="$1" "${compose[@]}" up -d --no-deps fig-backend >/dev/null
    sleep 5
    wait_fig
}

snapshot() {
    say "Saving the Moodle demo start ($snapshots/)"
    mkdir -p "$snapshots"
    # Moodle and its cron are stopped, so the database and the files are saved at the same moment and nothing
    # changes while they are read. The files are moved into place only when both are complete.
    "${compose[@]}" stop moodle moodle-cron >/dev/null
    "${compose[@]}" exec -T moodle-db pg_dump -U moodle -Fc moodle >"$snapshots/moodle-db.dump.tmp"
    "${compose[@]}" run -T --rm --no-deps --entrypoint tar moodle -C /var/www/moodledata -czf - . \
        >"$snapshots/moodledata.tar.gz.tmp"
    mv "$snapshots/moodle-db.dump.tmp" "$snapshots/moodle-db.dump"
    mv "$snapshots/moodledata.tar.gz.tmp" "$snapshots/moodledata.tar.gz"
    "${compose[@]}" up -d --no-build moodle moodle-cron >/dev/null
    wait_moodle
    echo "Saved. ./reset.sh goes back to this state."
}

start() {
    ensure_env
    load_env
    say "Starting Moodle and the new system"
    if [[ "${DEMO_NO_BUILD:-}" == 1 ]]; then "${compose[@]}" up -d; else "${compose[@]}" up -d --build; fi
    say "Waiting for Moodle (the first start installs it: up to 10 minutes)"
    wait_moodle
    say "Waiting for the new system"
    wait_fig
    say "Sample data"
    ./infra/sample-data/load.sh
    echo "New system: the same sample data comes with its database (Flyway)."
    say "Demo settings"
    moodle_demo prepare
    prepare_fig
    # The image of step 0 (./demo.sh migrate), so that the demo does not wait for a download.
    docker image inspect eclipse-temurin:21-jdk >/dev/null 2>&1 || "${compose[@]}" --profile tools pull fig-migration
    [[ -f "$snapshots/moodle-db.dump" && -f "$snapshots/moodledata.tar.gz" ]] || snapshot
    ready
}

ready() {
    cat <<EOF

Ready.
  Moodle 5.3.1   $(moodle_url)   admin / MOODLE_ADMIN_PASSWORD, users teacher1, student1..5 / SAMPLE_USER_PASSWORD
  New system     $(fig_url)   admin, teacher1, student1..5 / SAMPLE_USER_PASSWORD
  (passwords: $env_file)

Step 0: ./demo.sh migrate      Step 8: ./demo.sh browse-off      Before every run-through: ./reset.sh
EOF
}

migrate() {
    load_env
    say "Step 0: copying the Moodle data into the new system"
    "${compose[@]}" --profile tools run --rm fig-migration
    say "Running it again: nothing may change"
    "${compose[@]}" --profile tools run --rm fig-migration --expect-no-changes
    say "Comparing every migrated row with Moodle"
    "${compose[@]}" --profile tools run --rm fig-migration verify
}

case "${1:-start}" in
    start) start ;;
    migrate) migrate ;;
    browse-off)
        load_env
        moodle_demo browse-off
        fig_browse false
        echo "New system: course browsing off (only enrolled courses and their categories). Log in again."
        ;;
    browse-on)
        load_env
        moodle_demo browse-on
        fig_browse true
        echo "New system: course browsing on. Log in again."
        ;;
    snapshot) load_env; snapshot ;;
    _after-reset)
        # Called by reset.sh once it has put the data back.
        load_env
        wait_moodle
        wait_fig
        moodle_demo prepare
        prepare_fig
        ready
        ;;
    stop) "${compose[@]}" stop ;;
    *) sed -n '2,13p' "$0"; exit 1 ;;
esac
