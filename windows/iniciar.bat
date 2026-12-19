@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
set "ROOT=%CD%"
set "PORT=3000"
if not exist "logs" mkdir "logs"

if exist "app\backend\.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("app\backend\.env") do (
    if /I "%%A"=="PORT" set "PORT=%%B"
  )
)

rem Si el sistema ya esta corriendo, solo abre el navegador.
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing 'http://localhost:%PORT%/api/health' -TimeoutSec 2; if($r.StatusCode -eq 200){exit 0} else {exit 1} } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  start "" "http://localhost:%PORT%"
  exit /b 0
)

if not exist "data\pgdata\PG_VERSION" (
  echo La base de datos no esta inicializada. Ejecuta INSTALAR.bat
  exit /b 1
)

rem Encender PostgreSQL local si esta apagado.
"runtime\pgsql\bin\pg_ctl.exe" -D "%ROOT%\data\pgdata" status >nul 2>&1
if errorlevel 1 (
  "runtime\pgsql\bin\pg_ctl.exe" -D "%ROOT%\data\pgdata" -l "%ROOT%\logs\postgres.log" -o "-p 5432" start >nul 2>&1
)

set "DB_OK=0"
for /L %%i in (1,1,30) do (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $c=New-Object Net.Sockets.TcpClient('127.0.0.1',5432); $c.Close(); exit 0 } catch { exit 1 }" >nul 2>&1
  if not errorlevel 1 (
    set "DB_OK=1"
    goto :db_lista
  )
  timeout /t 1 /nobreak >nul
)
:db_lista
if not "%DB_OK%"=="1" (
  echo ERROR: PostgreSQL no inicio. Revisa logs\postgres.log
  exit /b 1
)

rem Iniciar el servidor en segundo plano.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=Start-Process -FilePath '%ROOT%\runtime\node\node.exe' -ArgumentList 'src\app.js' -WorkingDirectory '%ROOT%\app\backend' -WindowStyle Hidden -RedirectStandardOutput '%ROOT%\logs\servidor.log' -RedirectStandardError '%ROOT%\logs\servidor-error.log' -PassThru; Set-Content -Path '%ROOT%\logs\servidor.pid' -Value $p.Id" >nul 2>&1

rem Esperar a que el servidor responda y abrir el navegador.
for /L %%i in (1,1,40) do (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing 'http://localhost:%PORT%/api/health' -TimeoutSec 2; if($r.StatusCode -eq 200){exit 0} else {exit 1} } catch { exit 1 }" >nul 2>&1
  if not errorlevel 1 goto :abrir
  timeout /t 1 /nobreak >nul
)

echo ERROR: el servidor no respondio. Revisa logs\servidor-error.log
exit /b 1

:abrir
start "" "http://localhost:%PORT%"
exit /b 0
