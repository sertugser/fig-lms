#!/usr/bin/env bash
# Entry point of the fig-migration service of infra/docker-compose.yml (Moodle and the new system's database are
# reached by their service names there).
#   (no argument), --dry-run, --expect-no-changes   run the migration (Migrate)
#   verify                                           compare every migrated row with Moodle (Verify)
set -euo pipefail
mkdir -p /tmp/work
tar -C /src --exclude=./target -cf - . | tar -C /tmp/work -xf -
cd /tmp/work
if [[ "${1:-}" == verify ]]; then
    exec ./mvnw -B -q compile exec:java -Dexec.mainClass=com.figlms.migration.Verify
fi
exec ./mvnw -B -q compile exec:java -Dexec.mainClass=com.figlms.migration.Migrate -Dexec.args="$*"
