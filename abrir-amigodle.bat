@echo off
cd /d "%~dp0"
echo Abriendo NostraKriuDle...
echo.

echo Intentando abrir con Python...
where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8000"
  py -m http.server 8000
  goto fin
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8000"
  python -m http.server 8000
  goto fin
)

echo No tienes Python disponible. Usando servidor interno de Windows PowerShell...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servidor.ps1"

:fin
pause
