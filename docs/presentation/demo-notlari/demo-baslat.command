#!/usr/bin/env bash
# Kişisel demo notu, macOS: demo-baslat.cmd'nin Mac karşılığı. Akış 2 ve 5'i hocanın önünde göstermeden önce her
# şeyi tek tıkla hazırlar. Finder'da çift tıkla (Terminal'de açılır) ya da Terminal'de:
#   bash docs/presentation/demo-notlari/demo-baslat.command
#   1. Docker Desktop kapalıysa açar.
#   2. İki sistem cevap vermiyorsa ./demo.sh ile başlatır (bir bilgisayarda ilk sefer ~10 dakika, internet gerekir).
#   3. sifirla.sh ile student1 (eski) ve student2 (yeni) öğrencilerini akışların başına döndürür.
#   4. Örnek kullanıcıların şifresini panoya kopyalar (ekrana yazmaz): giriş sayfasında Cmd+V.
#   5. Ekranı ikiye bölen iki temiz Chrome (yoksa Edge) penceresi açar: solda eski sistem, sağda yeni sistem, ikisi
#      de giriş sayfasında. Her pencere boş bir tarayıcı profiliyle açılır; önceki bir demodan kalan pencereler
#      kapatılır. Kendi tarayıcı pencerelerine dokunulmaz.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
old='http://localhost:8000'
new='http://localhost:8081'

step() { printf '\n\033[36m== %s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }
# Any HTTP answer, 401 included, means the server is up; 000 means no answer.
answers() { [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$1" || true)" != 000 ]]; }
docker_up() { docker info >/dev/null 2>&1; }

if [[ ! -f "$root/demo.sh" ]]; then
    fail "Bu dosya repo içinden çalışır: iki sistemi repodaki demo.sh ve Docker dosyaları kaldırır. Repoyu çek (dal: docs/final-presentation) ve docs/presentation/demo-notlari/demo-baslat.command dosyasına çift tıkla."
fi
command -v docker >/dev/null 2>&1 || fail "docker komutu bulunamadı. Docker Desktop'ı kur ve bir kez aç."

step 'Docker'
if ! docker_up; then
    echo 'Docker Desktop açılıyor...'
    open -a Docker || fail "Docker Desktop açılamadı. Kurulu mu?"
    for ((i = 0; i < 60; i++)); do
        sleep 5
        if docker_up; then break; fi
    done
    docker_up || fail "Docker 5 dakikada açılmadı. Docker Desktop'ı elle açıp yeniden dene."
fi
echo 'Docker hazır.'

step 'İki sistem'
if answers "$old/login/index.php" && answers "$new/api/identity/me"; then
    echo 'İkisi de çalışıyor.'
else
    echo 'Başlatılıyor (./demo.sh)...'
    (cd "$root" && ./demo.sh) || fail './demo.sh hata verdi. Yukarıdaki mesaja bak.'
fi

step 'Öğrenciler sıfırlanıyor'
bash "$here/sifirla.sh" || fail 'sifirla.sh hata verdi. Yukarıdaki mesaja bak.'

step 'Şifre'
password="$(sed -n 's/^SAMPLE_USER_PASSWORD=//p' "$root/infra/.env" | head -n 1 | tr -d '\r')"
password="${password%\"}"
password="${password#\"}"
if [[ -n "$password" ]]; then
    printf '%s' "$password" | pbcopy
    echo 'Öğrenci şifresi panoda: şifre kutusunda Cmd+V.'
else
    printf '\033[33minfra/.env içinde SAMPLE_USER_PASSWORD bulunamadı.\033[0m\n'
fi
unset password

step 'Tarayıcı'
browser=''
for candidate in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
                 "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
                 "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
                 "$HOME/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"; do
    if [[ -x "$candidate" ]]; then browser="$candidate"; break; fi
done
[[ -n "$browser" ]] || fail 'Chrome ya da Edge bulunamadı.'

# The usable part of the main screen (without the menu bar and the Dock), top-left origin, in points. Chrome's
# window flags use points on macOS, so no display-scale correction is needed. JXA reads the screen through AppKit
# and needs no permission; if it fails, assume a 1440 x 900 screen with a 25-point menu bar.
area="$(osascript -l JavaScript -e '
    ObjC.import("AppKit");
    var s = $.NSScreen.mainScreen, f = s.visibleFrame, h = s.frame.size.height;
    [f.origin.x, h - f.origin.y - f.size.height, f.size.width, f.size.height].map(Math.round).join(" ")' \
    2>/dev/null || true)"
read -r left top width height <<<"${area:-0 25 1440 875}"
if [[ -z "${height:-}" ]]; then left=0; top=25; width=1440; height=875; fi
half=$((width / 2))

tmp="${TMPDIR:-/tmp}"
tmp="${tmp%/}"
for side in eski yeni; do
    if [[ $side == eski ]]; then url="$old/login/index.php"; x=$left; else url="$new/login"; x=$((left + half)); fi
    profile="$tmp/fig-demo-$side"
    # A demo window from an earlier run (or a browser left running after its window was closed) keeps this profile
    # in use, and the new window would open in it, still logged in. Close only the processes of this profile.
    if pgrep -f "user-data-dir=$profile" >/dev/null 2>&1; then
        echo "Önceki $side demo penceresi kapatılıyor."
        pkill -f "user-data-dir=$profile" || true
        for ((i = 0; i < 20; i++)); do
            pgrep -f "user-data-dir=$profile" >/dev/null 2>&1 || break
            sleep 0.25
        done
    fi
    rm -rf "$profile"
    # Starting the browser program itself, not "open -a", gives a separate instance per profile.
    "$browser" --user-data-dir="$profile" --no-first-run --no-default-browser-check \
        --disable-features=Translate --lang=tr --new-window \
        --window-position="$x,$top" --window-size="$half,$height" "$url" >/dev/null 2>&1 &
    disown
done

echo ''
printf '\033[32mHazır. Solda eski sistem (student1), sağda yeni sistem (student2). Şifre panoda.\033[0m\n'
echo 'Görsel rehber: docs/presentation/demo-notlari/gorsel-rehber.html'
