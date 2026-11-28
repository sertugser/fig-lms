#!/usr/bin/env bash
# Security KPIs SEC-01..11 of the new system (docs/kpi/security.md), the counterpart of the Moodle checks there.
# Runs against the running new system with the sample data, through the UI's origin (nginx), as a browser would.
#
#   ./docs/kpi/security/measure-fig.sh [base URL]      (default http://localhost:8081)
#
# Reads SAMPLE_USER_PASSWORD from infra/.env. Needs curl and jq. Writes docs/kpi/security/results-fig.json and
# prints a Markdown table. Exit code 1 if a check misses its target.
#
# It creates two throwaway accounts (secmanager-<time>, seclock-<time>): one is made manager of CS101 for SEC-04..06
# (Moodle's check used a temporary manager role), the other is locked by SEC-08. Run it only on a test database.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
base="${1:-http://localhost:8081}"
set -a; . "$root/infra/.env"; set +a
pw="$SAMPLE_USER_PASSWORD"
out="$root/docs/kpi/security/results-fig.json"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
stamp="$(date +%s)"
throwaway_pw="Sec-Measure-$stamp-x"

rows=()
failed=0
# result <KPI> <OWASP> <check> <expected> <actual>
result() {
    local pass=yes
    [[ "$4" == "$5" ]] || { pass=no; failed=1; }
    rows+=("$(jq -cn --arg k "$1" --arg o "$2" --arg c "$3" --arg e "$4" --arg a "$5" --arg p "$pass" \
        '{kpi:$k, owasp:$o, check:$c, expected:$e, actual:$a, pass:$p}')")
}

# status <user> <method> <path> [json body]: HTTP status of a call with HTTP Basic (no session, no CSRF needed).
status() {
    local args=(-s -o "$work/body" -w '%{http_code}' -u "$1:$pw" -X "$2")
    [[ $# -ge 4 ]] && args+=(-H 'Content-Type: application/json' -d "$4")
    curl "${args[@]}" "$base$3"
}
# login <user> <password> <jar>: session login as the login screen does; prints the HTTP status.
login() {
    curl -s -o "$work/body" -w '%{http_code}' -c "$3" -b "$3" -H 'Content-Type: application/json' \
        -d "$(jq -cn --arg u "$1" --arg p "$2" '{username:$u, password:$p}')" "$base/api/identity/login"
}
# caps <user>: the user's capabilities in CS101, one per line (empty without access).
caps() {
    [[ "$(status "$1" GET /api/course/courses/CS101/access)" == 200 ]] && jq -r '.capabilities[]' "$work/body" || true
}
has_cap() { if caps "$1" | grep -qx "$2"; then echo true; else echo false; fi; }

# Throwaway manager of CS101 (SEC-04..06), created by the administrator.
mgr="secmanager-$stamp"
# setup <what> <status>: stops the script when setting up a throwaway account failed.
setup() { [[ "$2" == 201 ]] || { echo "Setup failed: $1 (HTTP $2): $(cat "$work/body")" >&2; exit 2; }; }
setup "create $mgr" "$(status admin POST /api/identity/users "$(jq -cn --arg u "$mgr" --arg p "$throwaway_pw" \
    '{username:$u, password:$p, firstname:"Security", lastname:"Manager", email:($u + "@example.invalid")}')")"
setup "enrol $mgr as manager in CS101" \
    "$(status admin POST /api/course/courses/CS101/enrolments "$(jq -cn --arg u "$mgr" '{username:$u, role:"MANAGER"}')")"
mgr_status() { curl -s -o "$work/body" -w '%{http_code}' -u "$mgr:$throwaway_pw" "$base$1"; }
mgr_has_cap() {
    if [[ "$(mgr_status /api/course/courses/CS101/access)" == 200 ]] && jq -r '.capabilities[]' "$work/body" | grep -qx "$1"
    then echo true; else echo false; fi
}

# SEC-01 / SEC-02: course content only for enrolled users, whatever the URL.
result SEC-01 A01 "student5 opens CS201 (not enrolled): course access" 403 "$(status student5 GET /api/course/courses/CS201/access)"
result SEC-01 A01 "student5 opens CS201 (not enrolled): assignment list" 403 \
    "$(status student5 GET /api/assignment/courses/CS201/assignments)"
result SEC-01 A01 "student5 opens CS201 (not enrolled): participants" 403 \
    "$(status student5 GET /api/course/courses/CS201/participants)"
result SEC-01 A01 "student5 opens CS201 (not enrolled): own grades" 403 \
    "$(status student5 GET /api/grading/courses/CS201/users/student5)"
result SEC-02 A01 "student1 opens enrolled CS101: assignment list" 200 \
    "$(status student1 GET /api/assignment/courses/CS101/assignments)"

# SEC-03 / SEC-04: the grading list of assignment 1.
result SEC-03 A01 "student1 opens the grading list of assignment 1" 403 \
    "$(status student1 GET /api/assignment/assignments/1/submissions)"
result SEC-03 A01 "student1 has mod/assign:grade" false "$(has_cap student1 mod/assign:grade)"
result SEC-03 A01 "student1 grades student2 directly" 403 \
    "$(status student1 PUT /api/assignment/assignments/1/submissions/student2/grade '{"grade":100}')"
result SEC-04 A01 "teacher1 opens the grading list" 200 "$(status teacher1 GET /api/assignment/assignments/1/submissions)"
result SEC-04 A01 "course manager opens the grading list" 200 "$(mgr_status /api/assignment/assignments/1/submissions)"

# SEC-05 / SEC-06: the role matrix for two capabilities.
for cap in moodle/course:manageactivities enrol/manual:enrol; do
    kpi=SEC-05; [[ "$cap" == enrol/manual:enrol ]] && kpi=SEC-06
    result $kpi A01 "$cap: student" false "$(has_cap student1 "$cap")"
    result $kpi A01 "$cap: editing teacher" true "$(has_cap teacher1 "$cap")"
    result $kpi A01 "$cap: course manager" true "$(mgr_has_cap "$cap")"
    result $kpi A01 "$cap: site admin" true "$(has_cap admin "$cap")"
done
result SEC-05 A01 "student1 creates an assignment directly" 403 \
    "$(status student1 POST /api/assignment/courses/CS101/assignments '{"name":"Not allowed"}')"
result SEC-06 A01 "student1 enrols student5 directly" 403 \
    "$(status student1 POST /api/course/courses/CS101/enrolments '{"username":"student5","role":"STUDENT"}')"

# SEC-07: a wrong password gives no session.
jar="$work/sec07"
result SEC-07 A07 "login with a wrong password" 401 "$(login student1 "wrong-$stamp" "$jar")"
result SEC-07 A07 "the same cookie session afterwards (/me)" 401 \
    "$(curl -s -o /dev/null -w '%{http_code}' -b "$jar" "$base/api/identity/me")"

# SEC-08: lockout after 5 failures, on a throwaway account.
lock="seclock-$stamp"
setup "create $lock" "$(status admin POST /api/identity/users "$(jq -cn --arg u "$lock" --arg p "$throwaway_pw" \
    '{username:$u, password:$p, firstname:"Security", lastname:"Lockout", email:($u + "@example.invalid")}')")"
for _ in 1 2 3 4; do login "$lock" "wrong-$stamp" "$work/lock" >/dev/null; done
result SEC-08 A07 "right password after 4 failures" 200 "$(login "$lock" "$throwaway_pw" "$work/lock")"
for _ in 1 2 3 4 5; do login "$lock" "wrong-$stamp" "$work/lock" >/dev/null; done
result SEC-08 A07 "right password after 5 failures (locked)" 401 "$(login "$lock" "$throwaway_pw" "$work/lock")"

# SEC-09: password policy, read from the API and tried on a new account.
[[ "$(status admin GET /api/identity/password-policy)" == 200 ]] && cp "$work/body" "$work/policy"
result SEC-09 A07 "minimum password length" 12 "$(jq -r '.minLength' "$work/policy")"
result SEC-09 A07 "digit, lowercase, uppercase, other character required" "1 1 1 1" \
    "$(jq -r '"\(.minDigits) \(.minLower) \(.minUpper) \(.minNonAlphanumeric)"' "$work/policy")"
code="$(status admin POST /api/identity/users "$(jq -cn --arg u "secshort-$stamp" \
    '{username:$u, password:"Short-pw-1!", firstname:"S", lastname:"P", email:($u + "@example.invalid")}')")"
result SEC-09 A07 "new account with an 11-character password: status, error" "400 PASSWORD_POLICY" \
    "$code $(jq -r '.error' "$work/body")"

# SEC-10: inactive session timeout, as the login answer states it.
login student1 "$pw" "$work/sec10" >/dev/null
result SEC-10 A05 "inactive session timeout (s), at most 7200" 7200 "$(jq -r '.sessionTimeoutSeconds' "$work/body")"

# SEC-11: SQL metacharacters in a course short name and a username: no database error, nothing extra returned.
inj="$(jq -rn --arg s "' OR '1'='1" '$s|@uri')"
code="$(status student1 GET "/api/course/courses/$inj")"
sqlerr="$(grep -ciE 'sql|syntax|psql|jdbc|postgres' "$work/body" || true)"
result SEC-11 A03 "course short name ' OR '1'='1: status, database errors" "404 0" "$code $sqlerr"
code="$(status teacher1 GET "/api/grading/courses/CS101/users/$inj")"
sqlerr="$(grep -ciE 'sql|syntax|psql|jdbc|postgres' "$work/body" || true)"
result SEC-11 A03 "username ' OR '1'='1 in the user report: status, database errors" "404 0" "$code $sqlerr"

printf '%s\n' "${rows[@]}" | jq -s --arg base "$base" --arg date "$(date -u +%FT%TZ)" \
    '{system:"fig", base_url:$base, measured:$date, checks:.}' >"$out"
echo "| KPI | OWASP | Check | Expected | Result | Pass |"
echo "|---|---|---|---|---|---|"
jq -r '.checks[] | "| \(.kpi) | \(.owasp) | \(.check) | \(.expected) | \(.actual) | \(.pass) |"' "$out"
echo
echo "Results: ${out#"$root/"}"
exit "$failed"
