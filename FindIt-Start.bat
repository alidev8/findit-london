@echo off
title FindIt launcher
cd /d "%~dp0"

rem Stop any copy that is already running, so this also works as "restart"
call "%~dp0FindIt-Stop.bat"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist "backend\.env" (
  echo backend\.env was not found. Run FindIt-Setup.bat first.
  pause
  exit /b 1
)

if not exist "backend\node_modules" (
  echo Installing backend packages...
  pushd backend
  call npm install
  popd
)
if not exist "frontend\node_modules" (
  echo Installing frontend packages...
  pushd frontend
  call npm install
  popd
)

echo Starting the API on http://localhost:5000 (restarts itself when code changes) ...
start "FindIt API - port 5000 - close this window to stop" /D "%~dp0backend" cmd /k npm run dev

echo Starting the website on http://localhost:3000 - the first start takes about 30 seconds...
start "FindIt Web - port 3000 - close this window to stop" /D "%~dp0frontend" cmd /k npm start

echo.
echo Two windows opened. Your browser opens http://localhost:3000 when the site is ready.
echo Admin login: admin@findit.com / Admin@123
echo To stop FindIt, close those two windows.
echo.
timeout /t 15 >nul
