@echo off
rem Respaldo diario de todas las empresas (lo ejecuta el Programador de tareas de Windows).
rem Deja el detalle en backups\respaldo-diario.log y avisa en pantalla si falla.
cd /d "%~dp0.."
echo ===== %date% %time% ===== >> backups\respaldo-diario.log
node scripts\respaldo-completo.js >> backups\respaldo-diario.log 2>&1
set RESULTADO=%errorlevel%
echo codigo de salida: %RESULTADO% >> backups\respaldo-diario.log
if not "%RESULTADO%"=="0" if not "%1"=="--sin-aviso" start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0avisar-respaldo.ps1"
exit /b %RESULTADO%
