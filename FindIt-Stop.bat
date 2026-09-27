@echo off
title FindIt - stop
echo Stopping FindIt (anything listening on ports 3000 and 5000)...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":5000 .*LISTENING" /C:":3000 .*LISTENING"') do (
  taskkill /PID %%p /T /F >nul 2>&1
)
taskkill /FI "WINDOWTITLE eq FindIt API*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq FindIt Web*" /T /F >nul 2>&1
echo FindIt stopped.
timeout /t 2 >nul
