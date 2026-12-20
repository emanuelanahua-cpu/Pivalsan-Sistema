const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

// Igual que el servidor: .env.local de la raiz (Neon) y backend/.env.
const RAIZ = path.resolve(__dirname, '..', '..');
dotenv.config({
  path: [path.join(RAIZ, '.env.local'), path.join(RAIZ, 'backend', '.env')]
});

// Para tareas de administracion (crear tablas, db:check) se prefiere la
// conexion directa sin pooler de Neon si esta disponible.
function limpiarUrl(valor) {
  try {
    const u = new URL(valor);
    u.searchParams.delete('sslmode');
    return u.toString();
  } catch (_) {
    return valor;
  }
}
const url = limpiarUrl((process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '').trim());
const usaUrl = url.length > 0;
const sslNeon = usaUrl || process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: false }
  : false;

let partes = {};
if (usaUrl) {
  try {
    const u = new URL(url);
    partes = {
      host: u.hostname,
      port: Number(u.port) || 5432,
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, ''))
    };
  } catch (_) { /* se usan las variables DB_* como respaldo */ }
}

const cfg = {
  host: partes.host || process.env.DB_HOST || 'localhost',
  port: partes.port || Number(process.env.DB_PORT) || 5432,
  user: partes.user || process.env.DB_USER || 'postgres',
  password: partes.password ?? process.env.DB_PASSWORD ?? '',
  database: partes.database || process.env.DB_NAME || 'panaderia_pivalsan',
  options: `-c timezone=${process.env.DB_TIMEZONE || 'America/Lima'}`,
  ssl: sslNeon
};

// Traduce los errores más comunes de PostgreSQL a un mensaje claro en español
function explicar(e) {
  const pistas = {
    ENOTFOUND: `No se encontró el servidor "${cfg.host}". Revisa DB_HOST en el archivo .env.`,
    EAI_AGAIN: `No se pudo resolver "${cfg.host}". Revisa DB_HOST y tu conexión.`,
    ECONNREFUSED: `El servidor PostgreSQL ${cfg.host}:${cfg.port} rechazó la conexión. ¿Está encendido? Ejecuta: docker compose up -d db`,
    ETIMEDOUT: `Se agotó el tiempo conectando a ${cfg.host}:${cfg.port}. Revisa que PostgreSQL esté corriendo y el puerto sea correcto.`,
    '28P01': 'Usuario o contraseña incorrectos. Revisa DB_USER y DB_PASSWORD en .env.',
    '28000': 'El usuario no tiene permiso para conectarse. Revisa pg_hba.conf o las credenciales.',
    '3D000': `La base "${cfg.database}" no existe todavía. Ejecuta: npm run db:init`,
    '42501': 'El usuario no tiene permisos suficientes. Usa un usuario administrador para db:init.'
  };
  return pistas[e.code] || e.message;
}

function faltanVariables() {
  if (usaUrl) return;
  const falta = ['DB_HOST', 'DB_USER'].filter((k) => !process.env[k]);
  if (process.env.DB_PASSWORD === undefined) falta.push('DB_PASSWORD');
  if (falta.length) {
    console.error(`✗ Faltan variables en backend/.env: ${falta.join(', ')}`);
    console.error('  Copia .env.example a .env y complétalo (o define DATABASE_URL de Neon).');
    process.exit(1);
  }
}

function crearCliente(overrides = {}) {
  // Si se pide otra base (p. ej. la base de mantenimiento "postgres" para
  // crear la base del sistema) se usan los campos por separado.
  if (usaUrl && !overrides.database) {
    return new Client({
      connectionString: url,
      options: cfg.options,
      ssl: cfg.ssl
    });
  }
  return new Client({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    options: cfg.options,
    ssl: cfg.ssl,
    ...overrides
  });
}

module.exports = { Client, cfg, explicar, faltanVariables, crearCliente };
