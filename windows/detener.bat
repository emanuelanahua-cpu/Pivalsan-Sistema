@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

if not exist "logs\servidor.pid" goto :detener_db
set /p PID=<"logs\servidor.pid"
taskkill /PID %PID% /F >nul 2>&1
del "logs\servidor.pid" >nul 2>&1

:detener_db
if exist "data\pgdata\PG_VERSION" (
  "runtime\pgsql\bin\pg_ctl.exe" -D "%CD%\data\pgdata" stop -m fast >nul 2>&1
)
echo Panaderia Pivalsan detenida.
pause
endlocal
