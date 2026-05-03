@echo off
title Almacen Zulema - Sistema de gestion
color 0A

echo.
echo  ==========================================
echo   Almacen Zulema - Sistema de gestion
echo  ==========================================
echo.

where node >nul 2>&1
if %errorlevel% neq 0 (
  echo  [ERROR] Node.js no esta instalado.
  echo  Descargalo en: https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo  [OK] Node.js %NODE_VER% detectado

cd /d "%~dp0backend"

if not exist "node_modules" (
  echo.
  echo  [INFO] Instalando dependencias por primera vez...
  echo  Esto puede tardar 1-2 minutos, por favor espera...
  echo.
  call npm install
  if %errorlevel% neq 0 (
    echo.
    echo  [ERROR] Fallo la instalacion. Revisa tu conexion a internet.
    pause
    exit /b 1
  )
  echo  [OK] Dependencias instaladas correctamente
)

if not exist "..\data" mkdir "..\data"
if not exist "..\data\backups" mkdir "..\data\backups"
if not exist "..\frontend\uploads" mkdir "..\frontend\uploads"

echo.
echo  ==========================================
echo   Sistema listo!
echo  ==========================================
echo.
echo  Abre tu navegador en:
echo.
echo     http://localhost:3000
echo.
echo  Usuario: admin@zulema.com
echo  Clave:   admin1234
echo.
echo  Presiona Ctrl+C para apagar el sistema
echo  ==========================================
echo.

node server.js
pause
