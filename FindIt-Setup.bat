@echo off
rem  FindIt London - one-time setup: installs/configures SQL Server Express and creates the database.
rem  Windows will ask for administrator permission - click Yes.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0database\setup-findit.ps1"
