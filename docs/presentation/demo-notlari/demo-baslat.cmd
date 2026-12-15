@echo off
rem Kisisel demo notu: cift tikla, her sey hazirlanir (demo-baslat.ps1).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0demo-baslat.ps1"
if errorlevel 1 (
  echo.
  echo Bir hata oldu. Yukaridaki mesaja bak.
)
pause
