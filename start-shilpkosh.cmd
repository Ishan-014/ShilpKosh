@echo off
setlocal EnableExtensions
title ShilpKosh launcher
rem ===================================================================
rem  ShilpKosh - one-click start (double-click this file)
rem    start-shilpkosh.cmd          server + Expo (scan QR with Expo Go)
rem    start-shilpkosh.cmd -Web     server + app in the browser
rem    start-shilpkosh.cmd -Check   only verify OpenAI / config
rem ===================================================================
cd /d "%~dp0"
set "ROOT=%~dp0"
set "MODE=phone"
if /i "%~1"=="-Web" set "MODE=web"
if /i "%~1"=="-Check" set "MODE=check"

echo.
echo   ShilpKosh - starting up
echo   -----------------------
echo.

where node >nul 2>nul
if errorlevel 1 goto :nonode

if not exist "server\node_modules" call :install server
if not exist "mobile\node_modules" call :install mobile

if not exist "server\.env" copy "server\.env.example" "server\.env" >nul
findstr /r /c:"^OPENAI_API_KEY=." "server\.env" >nul
if errorlevel 1 echo   [!] OPENAI_API_KEY is empty in server\.env - AI features will run in demo mode.

if "%MODE%"=="check" goto :check

rem --- Find this laptop's Wi-Fi/LAN IP and point the app at the server ---
if "%MODE%"=="web" (
  > "mobile\.env" echo EXPO_PUBLIC_API_URL=http://localhost:4000
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback|VirtualBox|VMware|Hyper-V|Docker|Bluetooth' } | Sort-Object { if ($_.InterfaceAlias -match 'Wi-?Fi|WLAN') { 0 } else { 1 } } | Select-Object -First 1 -ExpandProperty IPAddress; if (-not $ip) { $ip = 'localhost' }; Set-Content -Path 'mobile\.env' -Value ('EXPO_PUBLIC_API_URL=http://' + $ip + ':4000') -Encoding ASCII"
)
set /p APIURL=<"mobile\.env"
echo   App will use: %APIURL%
echo.

rem --- Server window ---
start "ShilpKosh server" cmd /k "cd /d "%ROOT%server" && npm run dev"
timeout /t 5 /nobreak >nul

rem --- Expo window (cache cleared so the new .env is used) ---
if "%MODE%"=="web" (
  start "ShilpKosh app" cmd /k "cd /d "%ROOT%mobile" && npx expo start --web -c"
) else (
  start "ShilpKosh app" cmd /k "cd /d "%ROOT%mobile" && npx expo start -c"
)

echo   Two windows opened: "ShilpKosh server" and "ShilpKosh app".
if "%MODE%"=="web" (
  echo   The app will open in your browser in a few seconds.
) else (
  echo   NEXT: open Expo Go on your phone - same Wi-Fi - and scan the QR code
  echo         shown in the "ShilpKosh app" window.
  echo   Phone check: open %APIURL:EXPO_PUBLIC_API_URL=%/api/health in the phone browser.
)
echo   To stop: close those two windows.
echo.
pause
exit /b 0

:check
pushd server
call npm run check
popd
echo.
pause
exit /b 0

:install
echo   Installing packages in %1 - first run only, takes a few minutes...
pushd %1
call npm install
popd
exit /b 0

:nonode
echo   [X] Node.js is not installed or not on PATH.
echo       Install the LTS version from https://nodejs.org and run this file again.
echo.
pause
exit /b 1
