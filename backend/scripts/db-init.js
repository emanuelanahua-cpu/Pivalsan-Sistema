// Uso: npm run db:init
// Crea la base (si no existe), carga schema.sql y facturacion.sql, y crea el usuario admin (id 1).
// Es seguro ejecutarlo varias veces: no borra ni duplica nada.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { cfg, explicar, faltanVariables, crearCliente } = require('./lib');

const leerSql = (f) => fs.readFileSync(path.join(__dirname, '..', 'sql', f), 'utf8');
const nombreValido = (n) => /^[A-Za-z0-9_]+$/.test(n);

(async () => {
  faltanVariables();
  const adminDb = process.env.DB_ADMIN_DB || 'postgres';
  console.log(`Conectando a PostgreSQL en ${cfg.host}:${cfg.port} (usuario ${cfg.user}) ...`);

  // 1) Conectar a una base de mantenimiento para poder crear la base del sistema.
  // En bases administradas (Neon, Supabase, Render) la base ya existe y el
  // usuario no puede crear otras: se usa DB_SKIP_CREATE=true y se salta este paso.
  if (process.env.DB_SKIP_CREATE === 'true') {
    console.log(`• DB_SKIP_CREATE=true: se usa la base existente "${cfg.database}"`);
  } else {
    let admin;
    try {
      admin = crearCliente({ database: adminDb });
      await admin.connect();
    } catch (e) {
      console.error('✗ No se pudo conectar.\n  ' + explicar(e));
      process.exit(1);
    }

    try {
      if (!nombreValido(cfg.database)) {
        throw new Error('DB_NAME solo puede contener letras, números y guion bajo.');
      }
      const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [cfg.database]);
      if (!existe.rowCount) {
        await admin.query(`CREATE DATABASE "${cfg.database}" ENCODING 'UTF8' TEMPLATE template0`);
        console.log(`✓ Base de datos "${cfg.database}" creada`);
      } else {
        console.log(`• La base de datos "${cfg.database}" ya existe`);
      }
    } catch (e) {
      console.error('✗ Error creando la base: ' + explicar(e));
      process.exit(1);
    } finally {
      await admin.end();
    }
  }

  // 2) Conectar a la base del sistema y cargar el esquema.
  let con;
  try {
    con = crearCliente({ database: cfg.database });
    await con.connect();
    try {
      const t = await con.query("SELECT to_regclass('public.usuarios') AS t");
      if (t.rows[0].t) {
        console.log('• Tablas base ya existen: se omite schema.sql');
      } else {
        await con.query(leerSql('schema.sql'));
        console.log('✓ Tablas base creadas (schema.sql)');
      }

      await con.query(leerSql('facturacion.sql'));
      console.log('✓ Tablas de facturación listas (facturacion.sql)');

      await con.query(leerSql('produccion.sql'));
      console.log('✓ Tablas de producción listas (produccion.sql)');

      await con.query(leerSql('operacion.sql'));
      console.log('✓ Tablas de operación listas (operacion.sql)');

      await con.query(leerSql('semilla.sql'));
      console.log('✓ Datos base (clientes y productos de la hoja diaria) cargados');

      const { rows } = await con.query('SELECT COUNT(*)::int AS n FROM usuarios');
      if (rows[0].n === 0) {
        const generada = !process.env.ADMIN_PASSWORD;
        const pass = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
        const hash = await bcrypt.hash(pass, 10);
        await con.query(
          "INSERT INTO usuarios (id, nombre, usuario, password_hash, rol) VALUES (1, 'Administrador', 'admin', $1, 'admin')",
          [hash]
        );
        console.log('✓ Usuario creado: admin' + (generada ? `  contraseña: ${pass}   (anótala)` : ''));
      } else {
        console.log('• Ya hay usuarios: no se crea otro');
      }

      // Al insertar el admin con id=1 la secuencia SERIAL no avanza; la
      // sincronizamos para poder crear más usuarios después.
      await con.query(
        "SELECT setval(pg_get_serial_sequence('usuarios', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM usuarios), 1))"
      );
      console.log('\nListo. Verifica con: npm run db:check');
    } finally {
      await con.end();
    }
  } catch (e) {
    console.error('✗ Error: ' + explicar(e));
    process.exitCode = 1;
    if (con) await con.end().catch(() => {});
  }
})();
