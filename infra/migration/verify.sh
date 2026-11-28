#!/usr/bin/env bash
# Checks the migration end to end, against the running Moodle of infra/ (see README.md in this folder):
#
# 1. starts a throwaway database and the new system on it (Flyway creates the schema and the sample data),
# 2. migrates the Moodle data, then runs the migration again and fails if that would add or update anything,
# 3. compares every migrated row with Moodle (Verify: counts, ten sample rows, every difference),
# 4. runs all golden master tests against the new system with the migrated data.
#
# Needs Java 21, Docker and the Moodle stack of infra/ with its sample data. Windows: Git Bash or WSL.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FIG_MIGRATE_FROM_MOODLE=1 "$root/tests/golden-master/run-prerequisite-golden-master.sh" --all
