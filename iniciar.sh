#!/bin/bash
clear
echo ""
echo "  =========================================="
echo "   ✨ Almacén Zulema — Sistema de gestión"
echo "  =========================================="
echo ""

if ! command -v node &>/dev/null; then
  echo "  ❌ Node.js no está instalado."
  echo "     Descárgalo en: https://nodejs.org"
  exit 1
fi

echo "  ✅ Node.js $(node -v) detectado"

cd "$(dirname "$0")/backend"

if [ ! -d "node_modules" ]; then
  echo ""
  echo "  📦 Instalando dependencias (primera vez)..."
  npm install
  echo "  ✅ Listo"
fi

mkdir -p ../data/backups ../frontend/uploads

echo ""
echo "  =========================================="
echo "  🚀 Sistema iniciando..."
echo ""
echo "  Abre tu navegador en:"
echo ""
echo "     http://localhost:3000"
echo ""
echo "  Usuario: admin@zulema.com"
echo "  Clave:   admin1234"
echo ""
echo "  Presiona Ctrl+C para apagar"
echo "  =========================================="
echo ""

node server.js
