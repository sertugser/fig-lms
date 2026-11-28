#!/usr/bin/env bash
# Writes the golden master summary (Markdown) from the reports in target/golden-master: one line per module, then
# every report. run-all.sh calls it; CI adds its output to the job summary.
#
#   ./summary.sh [report folder]      (default target/golden-master)
set -euo pipefail

dir="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/target/golden-master}"
modules=(identity course grading advising assignment files bugfixes)

count() { # count <file> <result>: rows of the report table that end in that result
    grep -c "| $2 |\$" "$1" || true
}

echo "# Golden master: Moodle 5.3.1 vs new system"
echo
echo "| Module | Scenarios | Same as Moodle | Fixed on purpose | Different | Missing or error |"
echo "|---|---:|---:|---:|---:|---:|"
total=0; same=0; fixed=0; diff=0; other=0
for m in "${modules[@]}" prerequisite; do
    f="$dir/rules-$m.md"
    [[ "$m" == prerequisite ]] && f="$dir/prerequisite.md"
    if [[ ! -f "$f" ]]; then
        echo "| $m | – | – | – | – | no report |"
        other=$((other + 1))
        continue
    fi
    title="$(sed -n 's/^## //p' "$f" | head -n 1)"
    s=$(count "$f" SAME)
    x=$(count "$f" FIXED)
    d=$(( $(count "$f" DIFF) + $(count "$f" DIFFERENT) ))
    o=$(( $(count "$f" MISSING) + $(count "$f" ERROR) + $(count "$f" 'NOT FIXED') + $(count "$f" 'BUG NOT SHOWN') ))
    n=$((s + x + d + o))
    echo "| $title | $n | $s | $x | $d | $o |"
    total=$((total + n)); same=$((same + s)); fixed=$((fixed + x)); diff=$((diff + d)); other=$((other + o))
done
echo "| **All** | **$total** | **$same** | **$fixed** | **$diff** | **$other** |"
echo
for m in "${modules[@]}"; do
    [[ -f "$dir/rules-$m.md" ]] && { cat "$dir/rules-$m.md"; echo; }
done
[[ -f "$dir/prerequisite.md" ]] && { cat "$dir/prerequisite.md"; echo; }
[[ -f "$dir/migration.md" ]] && { echo "## Data migration"; echo; cat "$dir/migration.md"; echo; }
exit 0
