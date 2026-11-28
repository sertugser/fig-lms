#!/usr/bin/env bash
# Copies the Moodle data into the new system's database (see README.md in this folder).
#
#   ./migrate.sh                       migrate
#   ./migrate.sh --dry-run             show what would change, save nothing
#   ./migrate.sh --expect-no-changes   fail if running it again would add or update anything
#
# Connection settings come from the environment or infra/.env (MOODLE_DB_*, POSTGRES_*). Needs Java 21.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
./mvnw -B -q compile exec:java -Dexec.mainClass=com.figlms.migration.Migrate -Dexec.args="$*"
