// Conexión a PostgreSQL local.
//
// Se mantiene la misma interfaz que usaba mysql2 (pool.query -> [filas, campos],
// pool.getConnection() con beginTransaction/commit/rollback/release) para no
// reescribir toda la lógica de los controladores.
const { Pool, types } = require('pg');
require('dotenv').config();

// PostgreSQL devuelve las columnas DATE como Date; las queremos como texto
// 'YYYY-MM-DD' para que el frontend las reciba igual que antes.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => v);

const poolConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'panaderia_pivalsan',
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  // Fechas y horas en la zona horaria del negocio (no UTC).
  options: `-c timezone=${process.env.DB_TIMEZONE || 'America/Lima'}`,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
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
