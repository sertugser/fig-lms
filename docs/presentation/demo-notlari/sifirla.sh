#!/usr/bin/env bash
# Kişisel demo notu: Akış 2 ve 5'i (derse kayıt, ön koşul) yeniden denemeden önce iki öğrenciyi başlangıç hâline
# döndürür. Eski sistemde student1, yeni sistemde student2. İki sistem ./demo.sh ile çalışıyor olmalı.
#
#   bash docs/presentation/demo-notlari/sifirla.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'   # Git Bash: container paths stay as they are
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
cd "$root"
set -a; . infra/.env; set +a                        # the same settings and project name as demo.sh
# A relative path, as in demo.sh: with path conversion off, Git Bash would pass /c/Users/... to docker unchanged,
# and docker would read it as C:\c\Users\...
compose=(docker compose -f infra/docker-compose.yml)
"${compose[@]}" exec -T -u www-data moodle php -- <"$here/sifirla-moodle.php"
"${compose[@]}" exec -T fig-db sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <"$here/sifirla-fig.sql"
echo "Hazır. Eski: http://localhost:8000 (student1)   Yeni: http://localhost:8081 (student2)"
