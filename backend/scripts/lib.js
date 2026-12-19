const { Client } = require('pg');
require('dotenv').config();

const cfg = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'panaderia_pivalsan',
  options: `-c timezone=${process.env.DB_TIMEZONE || 'America/Lima'}`,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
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
  const falta = ['DB_HOST', 'DB_USER'].filter((k) => !process.env[k]);
  if (process.env.DB_PASSWORD === undefined) falta.push('DB_PASSWORD');
  if (falta.length) {
    console.error(`✗ Faltan variables en backend/.env: ${falta.join(', ')}`);
    console.error('  Copia .env.example a .env y complétalo.');
    process.exit(1);
  }
}

function crearCliente(overrides = {}) {
  return new Client({ ...cfg, ...overrides });
}

module.exports = { Client, cfg, explicar, faltanVariables, crearCliente };
