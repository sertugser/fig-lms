#!/usr/bin/env bash
# Load the Fig LMS sample data into the running Moodle container.
# Usage (from the repository root): ./infra/sample-data/load.sh
set -euo pipefail
# Git Bash on Windows: pass container paths such as /var/www to docker unchanged.
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
cd "$(dirname "$0")/.."
docker compose -f docker-compose.yml exec -T -u www-data moodle php /opt/fig/sample-data/load.php
