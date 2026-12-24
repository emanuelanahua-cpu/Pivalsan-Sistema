// Uso: npm run db:check  -> comprueba la conexión y que las tablas existan
const { cfg, explicar, faltanVariables, crearCliente } = require('./lib');

const TABLAS = ['usuarios', 'clientes', 'productos', 'metodos_pago', 'pedidos', 'detalle_pedido', 'pagos', 'cierre_caja',
  'datos_facturacion_cliente', 'historial_precios', 'facturas', 'detalle_factura', 'produccion',
  'trabajadores', 'pagos_trabajadores', 'carros', 'cargas_carro', 'carga_detalle'];

(async () => {
  faltanVariables();
  console.log(`Conectando a ${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database} ...`);
  const con = crearCliente();
  try {
    await con.connect();
    const { rows: v } = await con.query('SHOW server_version');
    console.log(`✓ Conexión correcta (PostgreSQL ${v[0].server_version})`);

    const { rows } = await con.query(
      "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const existentes = rows.map((r) => r.t);
    const faltan = TABLAS.filter((t) => !existentes.includes(t));
    if (faltan.length) {
      console.log(`✗ Faltan tablas: ${faltan.join(', ')}`);
      console.log('  Ejecuta: npm run db:init');
      process.exitCode = 1;
    } else {
      console.log(`✓ Las ${TABLAS.length} tablas existen`);
      const { rows: u } = await con.query('SELECT COUNT(*)::int AS n FROM usuarios');
      console.log(u[0].n ? `✓ Hay ${u[0].n} usuario(s)` : '✗ No hay usuarios. Ejecuta: npm run db:init');
      if (!u[0].n) process.exitCode = 1;
    }
  } catch (e) {
    console.error('✗ No se pudo conectar.\n  ' + explicar(e));
    process.exit(1);
  } finally {
    await con.end().catch(() => {});
  }
})();
