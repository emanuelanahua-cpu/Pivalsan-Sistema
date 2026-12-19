#!/usr/bin/env bash
# Instala / prepara el sistema en esta computadora:
#   - dependencias del backend y frontend
#   - PostgreSQL local (Docker) y la base de datos
#   - acceso directo en el menú de aplicaciones y en el escritorio
set -uo pipefail

DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
cd "$DIR"

echo "== Panadería Pivalsan: instalación local =="

if ! command -v node >/dev/null 2>&1; then
  echo "✗ Falta Node.js. Instálalo primero (por ejemplo: sudo pacman -S nodejs npm)."
  exit 1
fi

# 1. Archivo .env
if [ ! -f backend/.env ]; then
  cp backend/.env.example backend/.env
  echo "✓ Creado backend/.env"
else
  echo "• Ya existe backend/.env (no se modifica)"
fi

# 2. Dependencias
echo "→ Instalando dependencias del backend..."
(cd backend && npm install) || exit 1

echo "→ Instalando dependencias y compilando el frontend..."
(cd frontend && npm install && npm run build) || exit 1

# 3. Base de datos
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  echo "→ Encendiendo PostgreSQL local con Docker..."
  docker compose up -d db || {
    echo "✗ No se pudo iniciar Docker. ¿Está encendido el servicio?"
    exit 1
  }
  for _ in $(seq 1 30); do
    docker exec pivalsan-db pg_isready -U panaderia >/dev/null 2>&1 && break
    sleep 1
  done
else
  echo "• Docker no está disponible; se usará el PostgreSQL instalado en la computadora."
  echo "  Asegúrate de que esté encendido y con las credenciales de backend/.env."
  command -v pg_isready >/dev/null 2>&1 && pg_isready -h 127.0.0.1 -p 5432 || true
fi

echo "→ Creando tablas y usuario administrador..."
(cd backend && npm run db:init) || exit 1

# 4. Acceso directo
bash "$DIR/desktop/instalar-acceso-directo.sh"

chmod +x "$DIR/iniciar.sh" "$DIR/desktop/instalar-acceso-directo.sh" 2>/dev/null || true

echo
echo "✓ Instalación terminada."
echo "  Abre el sistema con el icono 'Panadería Pivalsan' del escritorio o del menú."
echo "  También puedes ejecutar: ./iniciar.sh"
