# Kişisel demo notu: Akış 2 ve 5'i hocanın önünde göstermeden önce her şeyi tek tıkla hazırlar.
#   1. Docker Desktop kapalıysa açar.
#   2. İki sistem cevap vermiyorsa ./demo.sh ile başlatır (bir bilgisayarda ilk sefer ~10 dakika, internet gerekir).
#   3. sifirla.sh ile student1 (eski) ve student2 (yeni) öğrencilerini akışların başına döndürür.
#   4. Örnek kullanıcıların şifresini panoya kopyalar (ekrana yazmaz): giriş sayfasında Ctrl+V.
#   5. Ekranı ikiye bölen iki temiz Chrome penceresi açar: solda eski sistem, sağda yeni sistem, ikisi de giriş
#      sayfasında. Pencereler ayrı ve her seferinde boş bir tarayıcı profiliyle açılır: önceki oturum, kayıtlı şifre
#      ya da açık sekme gelmez.
# Çift tıkla: demo-baslat.cmd
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = (Resolve-Path (Join-Path $here '..\..\..')).Path
$bash = Join-Path $env:ProgramFiles 'Git\bin\bash.exe'
$old = 'http://localhost:8000'
$new = 'http://localhost:8081'

function Step($text) { Write-Host ''; Write-Host "== $text" -ForegroundColor Cyan }
# Windows PowerShell 5.1 turns anything a program writes to stderr into an error, and with
# $ErrorActionPreference = 'Stop' that error ends the script. docker and docker compose write
# progress and "not running" messages to stderr, so run programs through these two helpers.
function Test-Docker {
    cmd /c "docker info --format {{.ServerVersion}} >nul 2>&1"
    return ($LASTEXITCODE -eq 0)
}
function Invoke-Bash($script) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $bash $script 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) { Write-Host $_.Exception.Message } else { Write-Host $_ }
        }
        return $LASTEXITCODE
    } finally { $ErrorActionPreference = $prev }
}
function Answers($url) {
    try { $null = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5; return $true }
    catch { return [bool]$_.Exception.Response }   # 401 and the like: the server is up
}

if (-not (Test-Path (Join-Path $root 'demo.sh'))) {
    throw ('Bu dosya repo içinden çalışır: iki sistemi repodaki demo.sh ve Docker dosyaları kaldırır. ' +
           'Repoyu çek (dal: docs/final-presentation) ve docs\presentation\demo-notlari\demo-baslat.cmd dosyasına çift tıkla.')
}
if (-not (Test-Path $bash)) { throw "Git Bash bulunamadı ($bash). Git for Windows'u kur." }

Step 'Docker'
if (-not (Test-Docker)) {
    Write-Host 'Docker Desktop açılıyor...'
    Start-Process (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
    $up = $false
    for ($i = 0; $i -lt 60 -and -not $up; $i++) {
        Start-Sleep -Seconds 5
        $up = Test-Docker
    }
    if (-not $up) { throw 'Docker 5 dakikada açılmadı. Docker Desktop''ı elle açıp yeniden dene.' }
}
Write-Host 'Docker hazır.'

Step 'İki sistem'
if ((Answers "$old/login/index.php") -and (Answers "$new/api/identity/me")) {
    Write-Host 'İkisi de çalışıyor.'
} else {
    Write-Host 'Başlatılıyor (./demo.sh)...'
    Push-Location $root
    $code = Invoke-Bash ./demo.sh
    Pop-Location
    if ($code -ne 0) { throw './demo.sh hata verdi. Yukarıdaki mesaja bak.' }
}

Step 'Öğrenciler sıfırlanıyor'
Push-Location $root
$code = Invoke-Bash docs/presentation/demo-notlari/sifirla.sh
Pop-Location
if ($code -ne 0) { throw 'sifirla.sh hata verdi. Yukarıdaki mesaja bak.' }

Step 'Şifre'
$line = Get-Content (Join-Path $root 'infra\.env') | Where-Object { $_ -match '^SAMPLE_USER_PASSWORD=' } | Select-Object -First 1
if ($line) {
    Set-Clipboard -Value (($line -replace '^SAMPLE_USER_PASSWORD=', '').Trim('"'))
    Write-Host 'Öğrenci şifresi panoda: şifre kutusunda Ctrl+V.'
} else {
    Write-Host 'infra\.env içinde SAMPLE_USER_PASSWORD bulunamadı.' -ForegroundColor Yellow
}

Step 'Tarayıcı'
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") |
          Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome ya da Edge bulunamadı.' }
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class DemoWin {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int ht, uint flags);
}
"@
[void][DemoWin]::SetProcessDPIAware()   # real pixels, whatever the display scale
Add-Type -AssemblyName System.Windows.Forms
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$half = [int]($area.Width / 2)
# One empty profile per side: logged out, nothing restored, and Windows keeps them as two separate windows.
$exe = Split-Path $chrome -Leaf
foreach ($side in @(@{ Name = 'eski'; Url = "$old/login/index.php"; X = $area.X },
                    @{ Name = 'yeni'; Url = "$new/login"; X = $area.X + $half })) {
    $profile = Join-Path $env:TEMP "fig-demo-$($side.Name)"
    # A demo window from an earlier run (or a browser left running in the background after it was closed) keeps
    # this profile in use: the folder cannot be deleted, and the new window would open in it, still logged in.
    # Close only the browser processes of this profile; the person's own browser windows are not touched.
    $stale = @(Get-CimInstance Win32_Process -Filter "Name='$exe'" -ErrorAction SilentlyContinue |
               Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profile) })
    if ($stale.Count) {
        Write-Host "Önceki $($side.Name) demo penceresi kapatılıyor."
        foreach ($proc in $stale) { Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue }
        for ($i = 0; $i -lt 20 -and @($stale | Where-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }).Count; $i++) {
            Start-Sleep -Milliseconds 250
        }
    }
    if (Test-Path $profile) { Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue }
    if (Test-Path $profile) {
        Write-Host "$profile silinemedi: $($side.Name) penceresi önceki oturumla açılabilir." -ForegroundColor Yellow
    }
    $null = Start-Process $chrome -ArgumentList @("--user-data-dir=`"$profile`"", '--no-first-run',
        '--no-default-browser-check', '--disable-features=Translate', '--lang=tr', '--new-window', $side.Url)
    # The process Start-Process returns can hand its window to another browser process and exit (Edge does this),
    # and reading the window of an exited process gives $null. So find the window by this side's own profile folder.
    # Chrome scales its own size flags with the display; placing the window afterwards is exact.
    $hwnd = [IntPtr]::Zero
    for ($i = 0; $i -lt 40 -and $hwnd -eq [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 250
        foreach ($proc in @(Get-CimInstance Win32_Process -Filter "Name='$exe'" -ErrorAction SilentlyContinue)) {
            if ($proc.CommandLine -and $proc.CommandLine.Contains($profile)) {
                $h = (Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle
                if ($h -and $h -ne [IntPtr]::Zero) { $hwnd = $h; break }
            }
        }
    }
    if ($hwnd -ne [IntPtr]::Zero) {
        [void][DemoWin]::ShowWindow($hwnd, 9)   # restore if maximised
        [void][DemoWin]::SetWindowPos($hwnd, [IntPtr]::Zero, $side.X, $area.Y, $half, $area.Height, 0x0040)
    } else {
        Write-Host "$($side.Name) penceresi açıldı ama yerine oturtulamadı: elle ekranın o yarısına sürükle." -ForegroundColor Yellow
    }
}

Write-Host ''
Write-Host 'Hazır. Solda eski sistem (student1), sağda yeni sistem (student2). Şifre panoda.' -ForegroundColor Green
Write-Host 'Görsel rehber: docs\presentation\demo-notlari\gorsel-rehber.html'
