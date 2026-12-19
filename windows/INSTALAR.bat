@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Instalador - Panaderia Pivalsan

set "SRC=%~dp0"
if "%SRC:~-1%"=="\" set "SRC=%SRC:~0,-1%"
set "DEST=%USERPROFILE%\PanaderiaPivalsan"

echo ================================================
echo   Panaderia Pivalsan - Instalacion en Windows
echo ================================================
echo.

if /I "%SRC%"=="%DEST%" goto :configurar

echo Preparando la carpeta de instalacion "%DEST%" ...
if not exist "%DEST%" mkdir "%DEST%"

if exist "%SRC%\app.zip" goto :extraer_zips
if not exist "%SRC%\app\backend\src\app.js" (
  echo ERROR: no se encuentran los archivos del instalador.
  pause
  exit /b 1
)
robocopy "%SRC%" "%DEST%" /E /XD data logs /XF *.log *.pid /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo ERROR: no se pudieron copiar los archivos.
  pause
  exit /b 1
)
goto :configurar

:extraer_zips
echo Extrayendo la aplicacion ^(puede tardar un minuto^)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%SRC%\app.zip' -DestinationPath '%DEST%' -Force"
if errorlevel 1 (
  echo ERROR: no se pudo extraer la aplicacion.
  pause
  exit /b 1
)
echo Extrayendo Node.js portable...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%SRC%\runtime-node.zip' -DestinationPath '%DEST%' -Force"
if errorlevel 1 (
  echo ERROR: no se pudo extraer Node.js.
  pause
  exit /b 1
)
echo Extrayendo PostgreSQL portable...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%SRC%\runtime-pgsql.zip' -DestinationPath '%DEST%' -Force"
if errorlevel 1 (
  echo ERROR: no se pudo extraer PostgreSQL.
  pause
  exit /b 1
)
rem Copiar los lanzadores a la carpeta instalada
copy /Y "%SRC%\iniciar.bat" "%DEST%\" >nul
copy /Y "%SRC%\iniciar.vbs" "%DEST%\" >nul
copy /Y "%SRC%\detener.bat" "%DEST%\" >nul
copy /Y "%SRC%\LEEME-WINDOWS.txt" "%DEST%\" >nul

:configurar
cd /d "%DEST%"
if not exist "logs" mkdir "logs"
if not exist "data" mkdir "data"

if not exist "app\backend\.env" (
  copy /Y "app\backend\.env.example" "app\backend\.env" >nul
  echo Archivo de configuracion creado.
)

if exist "data\pgdata\PG_VERSION" goto :db_lista

echo Inicializando base de datos local ^(solo la primera vez^)...
"runtime\pgsql\bin\initdb.exe" -D "%DEST%\data\pgdata" -U panaderia -A trust -E UTF8 --locale=C > "%DEST%\logs\initdb.log" 2>&1
if errorlevel 1 (
  echo ERROR al inicializar PostgreSQL. Revisa logs\initdb.log
  pause
  exit /b 1
)

:db_lista
"runtime\pgsql\bin\pg_ctl.exe" -D "%DEST%\data\pgdata" status >nul 2>&1
if not errorlevel 1 goto :db_arriba
echo Iniciando PostgreSQL...
"runtime\pgsql\bin\pg_ctl.exe" -D "%DEST%\data\pgdata" -l "%DEST%\logs\postgres.log" -o "-p 5432" start >nul 2>&1
if errorlevel 1 (
  echo ERROR al iniciar PostgreSQL. Revisa logs\postgres.log
  pause
  exit /b 1
)

:db_arriba
echo Esperando a la base de datos...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ok=$false; for($i=0;$i -lt 30;$i++){ try { $c=New-Object Net.Sockets.TcpClient('127.0.0.1',5432); $c.Close(); $ok=$true; break } catch { Start-Sleep -Milliseconds 700 } }; if(-not $ok){ exit 1 }"
if errorlevel 1 (
  echo ERROR: la base de datos no respondio.
  pause
  exit /b 1
)

echo Creando tablas y usuario administrador...
pushd "app\backend"
"%DEST%\runtime\node\node.exe" scripts\db-init.js
set "RC=%ERRORLEVEL%"
popd
if not "%RC%"=="0" (
  echo ERROR al preparar la base de datos.
  pause
  exit /b 1
)

echo Creando acceso directo en el escritorio y menu Inicio...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws=New-Object -ComObject WScript.Shell; $w=Join-Path $env:WINDIR 'System32\wscript.exe'; $a=[char]34 + '%DEST%\iniciar.vbs' + [char]34; $ico='%DEST%\app\desktop\icono.ico'; $sc=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Panaderia Pivalsan.lnk')); $sc.TargetPath=$w; $sc.Arguments=$a; $sc.WorkingDirectory='%DEST%'; $sc.IconLocation=$ico; $sc.Description='Sistema Panaderia Pivalsan'; $sc.Save(); $sm=Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'; $sc2=$ws.CreateShortcut((Join-Path $sm 'Panaderia Pivalsan.lnk')); $sc2.TargetPath=$w; $sc2.Arguments=$a; $sc2.WorkingDirectory='%DEST%'; $sc2.IconLocation=$ico; $sc2.Description='Sistema Panaderia Pivalsan'; $sc2.Save()"

echo.
echo ================================================
echo   Instalacion terminada.
echo   Abre el icono "Panaderia Pivalsan" del escritorio.
echo   Usuario: admin     Contrasena: admin123
echo ================================================
pause
endlocal
