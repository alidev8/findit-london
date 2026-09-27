@echo off
rem Resets the FindIt admin login (admin@findit.com) to the default password.
cd /d "%~dp0.."
node scripts\reset-admin-password.js
pause
