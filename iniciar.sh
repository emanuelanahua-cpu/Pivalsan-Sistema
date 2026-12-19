  #!/usr/bin/env bash
# Abre el sistema de Panadería Pivalsan como una aplicación:
# 1) enciende PostgreSQL local si hace falta,
# 2) levanta el servidor si no está corriendo,
# 3) abre el navegador en el sistema web.
set -uo pipefail

DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
cd "$DIR"

ENV_FILE="$DIR/backend/.env"
LOG_DIR="$DIR/logs"
LOG_FILE="$LOG_DIR/servidor.log"
URL="http://localhost:3000"

mkdir -p "$LOG_DIR"

# Leer configuración del .env
DB_PUERTO=5432
DB_USUARIO=panaderia
if [ -f "$ENV_FILE" ]; then
  PUERTO="$(grep -E '^PORT=' "$ENV_FILE" | tail -n1 | cut -d= -f2 | tr -d '[:space:]')"
  DB_PUERTO="$(grep -E '^DB_PORT=' "$ENV_FILE" | tail -n1 | cut -d= -f2 | tr -d '[:space:]')"
  DB_USUARIO="$(grep -E '^DB_USER=' "$ENV_FILE" | tail -n1 | cut -d= -f2 | tr -d '[:space:]')"
fi
PUERTO="${PUERTO:-3000}"
DB_PUERTO="${DB_PUERTO:-5432}"
DB_USUARIO="${DB_USUARIO:-panaderia}"
URL="http://localhost:${PUERTO}"

avisar() {
  if command -v notify-send >/dev/null 2>&1; then
    notify-send "Panadería Pivalsan" "$1" 2>/dev/null || true
  fi
  echo "$1" >&2
}

estado_servidor() {
  local codigo
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$URL/api/health" 2>/dev/null)"
  echo "${codigo:-000}"
}

abrir_navegador() {
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 &
  elif command -v gio >/dev/null 2>&1; then
    gio open "$URL" >/dev/null 2>&1 &
  else
    avisar "Abre manualmente: $URL"
  fi
}

# Si ya está todo listo, solo abre el navegador.
if [ "$(estado_servidor)" = "200" ]; then
  abrir_navegador
  exit 0
fi

# ---------- 1. Encender PostgreSQL ----------
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'pivalsan-db'; then
    echo "Encendiendo PostgreSQL local (Docker)..." >>"$LOG_FILE"
    docker compose up -d db >>"$LOG_FILE" 2>&1 || {
      avisar "No se pudo iniciar Docker. Revisa que Docker esté encendido."
      exit 1
    }
  fi

  # Esperar a que la base acepte conexiones
  for _ in $(seq 1 30); do
    if command -v pg_isready >/dev/null 2>&1; then
      pg_isready -h 127.0.0.1 -p "$DB_PUERTO" -U "$DB_USUARIO" >/dev/null 2>&1 && break
    else
      docker exec pivalsan-db pg_isready -U "$DB_USUARIO" >/dev/null 2>&1 && break
    fi
    sleep 1
  done
elif command -v pg_isready >/dev/null 2>&1; then
  # PostgreSQL instalado directamente en la computadora
  if ! pg_isready -h 127.0.0.1 -p "$DB_PUERTO" >/dev/null 2>&1; then
    avisar "PostgreSQL no está encendido. Inícialo con: sudo systemctl start postgresql"
    exit 1
  fi
else
  avisar "No se encontró PostgreSQL ni Docker. Revisa la guía de instalación."
  exit 1
fi

# ---------- 2. Levantar el servidor ----------
if [ "$(estado_servidor)" = "000" ]; then
  if [ ! -d "$DIR/backend/node_modules" ]; then
    echo "Instalando dependencias del backend..." >>"$LOG_FILE"
    (cd "$DIR/backend" && npm install >>"$LOG_FILE" 2>&1)
  fi
  if [ ! -f "$DIR/frontend/dist/index.html" ]; then
    echo "Compilando la interfaz web..." >>"$LOG_FILE"
    (cd "$DIR/frontend" && npm install && npm run build >>"$LOG_FILE" 2>&1)
  fi

  echo "Iniciando servidor..." >>"$LOG_FILE"
  ( cd "$DIR/backend" && nohup node src/app.js >>"$LOG_FILE" 2>&1 & echo $! >"$LOG_DIR/servidor.pid" )
fi

# ---------- 3. Esperar y abrir ----------
for _ in $(seq 1 40); do
  [ "$(estado_servidor)" = "200" ] && break
  sleep 0.5
done

if [ "$(estado_servidor)" = "200" ]; then
  abrir_navegador
else
  avisar "El sistema no respondió. Revisa el archivo logs/servidor.log"
  exit 1
fi
