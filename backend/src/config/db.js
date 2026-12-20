// Conexión a PostgreSQL local.
//
// Se mantiene la misma interfaz que usaba mysql2 (pool.query -> [filas, campos],
// pool.getConnection() con beginTransaction/commit/rollback/release) para no
// reescribir toda la lógica de los controladores.
const path = require('path');
const { Pool, types } = require('pg');
const dotenv = require('dotenv');

// Variables de entorno: primero el .env.local de la raiz (Neon, escrito por
// `neon init`) y luego backend/.env (configuracion local de la PC). Las
// variables ya definidas en el entorno (Render, Docker, etc.) tienen prioridad.
const RAIZ = path.resolve(__dirname, '..', '..', '..');
dotenv.config({
  path: [path.join(RAIZ, '.env.local'), path.join(RAIZ, 'backend', '.env')]
});

// PostgreSQL devuelve las columnas DATE como Date; las queremos como texto
// 'YYYY-MM-DD' para que el frontend las reciba igual que antes.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => v);

// Si existe DATABASE_URL (Neon, Render, etc.) se usa esa conexion; si no, se
// usan las variables DB_* para PostgreSQL local.
function limpiarUrl(valor) {
  try {
    const u = new URL(valor);
    u.searchParams.delete('sslmode');
    return u.toString();
  } catch (_) {
    return valor;
  }
}
const databaseUrl = limpiarUrl((process.env.DATABASE_URL || '').trim());
const usarUrl = databaseUrl.length > 0;
const sslNeon = usarUrl || process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: false }
  : false;

const opcionesComunes = {
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  // Fechas y horas en la zona horaria del negocio (no UTC).
  options: `-c timezone=${process.env.DB_TIMEZONE || 'America/Lima'}`,
  ssl: sslNeon
};

const poolConfig = usarUrl
  ? { connectionString: databaseUrl, ...opcionesComunes }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'panaderia_pivalsan',
      ...opcionesComunes
    };

const pgPool = new Pool(poolConfig);

pgPool.on('error', (err) => {
  console.error('Error inesperado en la conexión a PostgreSQL:', err.message);
});

// Convierte los marcadores '?' del estilo MySQL a '$1, $2...' de PostgreSQL.
function aPostgres(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function ejecutar(client, sql, params = []) {
  const resultado = await client.query(aPostgres(sql), params);

  if (resultado.command === 'SELECT' || resultado.command === 'SHOW') {
    return [resultado.rows, resultado.fields];
  }

  // Los INSERT que usan `RETURNING id` conservan la propiedad insertId
  // que antes entregaba mysql2.
  const primera = resultado.rows[0];
  return [{
    insertId: primera && primera.id !== undefined ? primera.id : null,
    affectedRows: resultado.rowCount,
    rowCount: resultado.rowCount
  }, resultado.fields];
}

function envolverConexion(client) {
  return {
    query: (sql, params) => ejecutar(client, sql, params),
    beginTransaction: () => client.query('BEGIN'),
    commit: async () => { await client.query('COMMIT'); },
    rollback: async () => {
      try { await client.query('ROLLBACK'); } catch (_) { /* sin transacción activa */ }
    },
    release: () => client.release()
  };
}

const pool = {
  query: (sql, params) => ejecutar(pgPool, sql, params),
  getConnection: async () => envolverConexion(await pgPool.connect()),
  end: () => pgPool.end(),
  raw: pgPool
};

module.exports = pool;
