const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isoLocal = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

// Devuelve { desde, hasta } para un periodo 'semanal' (lunes a domingo) o
// 'mensual' (todo el mes) a partir de una fecha de referencia.
function rangoPeriodo(periodo, fechaRef) {
  const ref = esFecha(fechaRef) ? fechaRef : hoyLocal();
  const [y, m, d] = ref.split('-').map(Number);
  if (periodo === 'mensual') {
    const desde = `${y}-${String(m).padStart(2, '0')}-01`;
    const ultimo = new Date(y, m, 0).getDate();
    const hasta = `${y}-${String(m).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`;
    return { desde, hasta };
  }
  const fecha = new Date(y, m - 1, d);
  const dia = fecha.getDay(); // 0 domingo
  const offsetLunes = (dia + 6) % 7;
  const lunes = new Date(y, m - 1, d - offsetLunes);
  const domingo = new Date(y, m - 1, d - offsetLunes + 6);
  return { desde: isoLocal(lunes), hasta: isoLocal(domingo) };
}

// Resumen del dia: total vendido, total cobrado y cuanto falta cobrar.
// Esto reemplaza el "tachar en el cuaderno" al cuadrar caja.
exports.resumenDia = async (req, res, next) => {
  try {
    const fecha = req.query.fecha || hoyLocal();

    const [[totales]] = await pool.query(
      `SELECT
        COALESCE(SUM(p.total), 0) AS total_vendido,
        COALESCE((SELECT SUM(pg.monto) FROM pagos pg
                WHERE pg.fecha_pago::date = ?), 0) AS total_cobrado
       FROM pedidos p WHERE p.fecha_pedido::date = ? AND p.estado != 'cancelado'`,
      [fecha, fecha]
    );

    const total_vendido = Number(totales.total_vendido);
    const total_cobrado = Number(totales.total_cobrado);

    const [pendientes] = await pool.query(
      `SELECT v.* FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       WHERE p.fecha_pedido::date = ? AND v.estado_pago != 'pagado_completo'`,
      [fecha]
    );

    res.json({
      fecha,
      total_vendido,
      total_cobrado,
      total_pendiente: total_vendido - total_cobrado,
      pedidos_pendientes: pendientes
    });
  } catch (e) { next(e); }
};

// Guarda el cierre de caja del dia (queda registrado, ya no depende del cuaderno)
exports.cerrarDia = async (req, res, next) => {
  try {
    const { fecha, usuario_id, total_vendido, total_cobrado, total_pendiente } = req.body;
    if (!fecha || !usuario_id) {
      return res.status(400).json({ error: 'fecha y usuario_id son requeridos' });
    }
    await pool.query(
      `INSERT INTO cierre_caja (fecha, total_vendido, total_cobrado, total_pendiente, usuario_id)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (fecha) DO UPDATE SET
         total_vendido = EXCLUDED.total_vendido,
         total_cobrado = EXCLUDED.total_cobrado,
         total_pendiente = EXCLUDED.total_pendiente`,
      [fecha, total_vendido || 0, total_cobrado || 0, total_pendiente || 0, usuario_id]
    );
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
};

// Cierre semanal o mensual para cálculos e impresión.
// GET /api/caja/cierre?periodo=semanal|mensual&fecha=YYYY-MM-DD
// También acepta ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
exports.cierrePeriodo = async (req, res, next) => {
  try {
    let { desde, hasta, periodo, fecha } = req.query;
    if (!esFecha(desde) || !esFecha(hasta)) {
      const r = rangoPeriodo(periodo === 'mensual' ? 'mensual' : 'semanal', fecha);
      desde = r.desde;
      hasta = r.hasta;
    }
    if (desde > hasta) {
      return res.status(400).json({ error: 'La fecha inicial no puede ser mayor que la final' });
    }

    // 1) Ventas por pedidos (no cancelados) en el periodo
    const [[vp]] = await pool.query(
      `SELECT COALESCE(SUM(p.total), 0) AS total, COUNT(*)::int AS cantidad
       FROM pedidos p
       WHERE p.estado != 'cancelado' AND p.fecha_pedido::date BETWEEN ?::date AND ?::date`,
      [desde, hasta]
    );

    // 2) Cobros de pedidos en el periodo
    const [[cp]] = await pool.query(
      `SELECT COALESCE(SUM(pg.monto), 0) AS total
       FROM pagos pg WHERE pg.fecha_pago::date BETWEEN ?::date AND ?::date`,
      [desde, hasta]
    );

    // 3) Ventas por carros ya retornados/pagados en el periodo
    const [carros] = await pool.query(
      `SELECT c.id, c.fecha::text AS fecha, ca.nombre AS carro, t.nombre AS repartidor,
              c.estado, c.fecha_pago::text AS fecha_pago, c.pagado,
              c.monto_pagado, c.pagado_en::text AS pagado_en
       FROM cargas_carro c
       JOIN carros ca ON ca.id = c.carro_id
       LEFT JOIN trabajadores t ON t.id = c.repartidor_id
       WHERE c.fecha BETWEEN ?::date AND ?::date AND c.estado IN ('retornada', 'pagada')
       ORDER BY c.fecha, c.id`,
      [desde, hasta]
    );
    const [carrosDetalle] = await pool.query(
      `SELECT cd.carga_id, cd.producto_id, pr.nombre AS producto, cd.cajas, cd.unidades,
              cd.unidades_por_caja, cd.precio_unitario, cd.unidades_retornadas
       FROM carga_detalle cd
       JOIN productos pr ON pr.id = cd.producto_id
       JOIN cargas_carro c ON c.id = cd.carga_id
       WHERE c.fecha BETWEEN ?::date AND ?::date AND c.estado IN ('retornada', 'pagada')`,
      [desde, hasta]
    );
    for (const c of carros) {
      const det = carrosDetalle.filter((d) => d.carga_id === c.id);
      let unidadesVendidas = 0;
      let montoVendido = 0;
      for (const d of det) {
        const cargadas = Number(d.cajas) * Number(d.unidades_por_caja) + Number(d.unidades);
        const vendidas = Math.max(0, cargadas - Number(d.unidades_retornadas));
        unidadesVendidas += vendidas;
        montoVendido += vendidas * Number(d.precio_unitario);
      }
      c.unidades_vendidas = unidadesVendidas;
      c.monto_vendido = r2(montoVendido);
    }
    const ventas_carros = r2(carros.reduce((s, c) => s + c.monto_vendido, 0));

    // 4) Cobro de carros pagados en el periodo
    const [[cc]] = await pool.query(
      `SELECT COALESCE(SUM(monto_pagado), 0) AS total
       FROM cargas_carro
       WHERE pagado = TRUE AND pagado_en BETWEEN ?::date AND ?::date`,
      [desde, hasta]
    );

    const ventas_pedidos = r2(vp.total);
    const subtotal_vendido = r2(ventas_pedidos + ventas_carros);
    const total_cobrado = r2(Number(cp.total) + Number(cc.total));

    // 5) Productos vendidos (pedidos + carros) para el detalle del cierre
    const [prodPedidos] = await pool.query(
      `SELECT d.producto_id, pr.nombre AS producto,
              SUM(d.cantidad)::int AS cantidad, COALESCE(SUM(d.subtotal), 0) AS subtotal
       FROM pedidos p
       JOIN detalle_pedido d ON d.pedido_id = p.id
       JOIN productos pr ON pr.id = d.producto_id
       WHERE p.estado != 'cancelado' AND p.fecha_pedido::date BETWEEN ?::date AND ?::date
       GROUP BY d.producto_id, pr.nombre`,
      [desde, hasta]
    );
    const mapaProd = new Map();
    for (const p of prodPedidos) {
      mapaProd.set(p.producto_id, {
        producto_id: p.producto_id, producto: p.producto,
        cantidad: Number(p.cantidad), subtotal: r2(p.subtotal),
      });
    }
    for (const d of carrosDetalle) {
      const cargadas = Number(d.cajas) * Number(d.unidades_por_caja) + Number(d.unidades);
      const vendidas = Math.max(0, cargadas - Number(d.unidades_retornadas));
      if (!(vendidas > 0)) continue;
      const actual = mapaProd.get(d.producto_id) || {
        producto_id: d.producto_id, producto: d.producto, cantidad: 0, subtotal: 0,
      };
      actual.cantidad += vendidas;
      actual.subtotal = r2(actual.subtotal + vendidas * Number(d.precio_unitario));
      mapaProd.set(d.producto_id, actual);
    }
    const productos_vendidos = [...mapaProd.values()].sort((a, b) => a.producto.localeCompare(b.producto));

    // 6) Quiénes no pagaron (deudas pendientes hasta la fecha de corte)
    const [deudasPedidos] = await pool.query(
      `SELECT v.pedido_id, v.cliente, v.total, v.total_pagado, v.saldo, v.estado_pago,
              to_char(p.fecha_pedido, 'YYYY-MM-DD') AS fecha, c.telefono
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       JOIN clientes c ON c.id = v.cliente_id
       WHERE p.estado != 'cancelado' AND p.fecha_pedido::date <= ?::date
         AND (v.total - v.total_pagado) > 0.009
       ORDER BY p.fecha_pedido`,
      [hasta]
    );
    const [deudasCarros] = await pool.query(
      `SELECT c.id, c.fecha::text AS fecha, c.fecha_pago::text AS fecha_pago,
              ca.nombre AS carro, COALESCE(t.nombre, 'Sin repartidor') AS repartidor,
              c.monto_pagado,
              COALESCE((
                SELECT SUM(GREATEST(0, (cd.cajas * cd.unidades_por_caja + cd.unidades - cd.unidades_retornadas)) * cd.precio_unitario)
                FROM carga_detalle cd WHERE cd.carga_id = c.id
              ), 0) AS monto_vendido
       FROM cargas_carro c
       JOIN carros ca ON ca.id = c.carro_id
       LEFT JOIN trabajadores t ON t.id = c.repartidor_id
       WHERE c.estado = 'retornada' AND c.pagado = FALSE AND c.fecha <= ?::date
       ORDER BY c.fecha`,
      [hasta]
    );
    const morosos = [
      ...deudasPedidos.map((d) => ({
        tipo: 'pedido',
        referencia: `Pedido #${d.pedido_id}`,
        cliente: d.cliente,
        telefono: d.telefono,
        fecha: d.fecha,
        total: r2(d.total),
        pagado: r2(d.total_pagado),
        saldo: r2(Number(d.saldo)),
      })),
      ...deudasCarros.map((d) => ({
        tipo: 'carro',
        referencia: `Carro ${d.carro} (${d.repartidor})`,
        cliente: d.repartidor,
        telefono: null,
        fecha: d.fecha,
        fecha_pago: d.fecha_pago,
        total: r2(d.monto_vendido),
        pagado: r2(d.monto_pagado),
        saldo: r2(Math.max(0, Number(d.monto_vendido) - Number(d.monto_pagado))),
      })),
    ];
    const total_por_cobrar = r2(morosos.reduce((s, m) => s + m.saldo, 0));

    // 7) Pagos a trabajadores en el periodo (se descuentan de la ganancia)
    const [pagosTrab] = await pool.query(
      `SELECT pt.id, pt.trabajador_id, t.nombre, t.funcion, pt.monto,
              to_char(pt.fecha, 'YYYY-MM-DD') AS fecha, pt.descripcion
       FROM pagos_trabajadores pt
       JOIN trabajadores t ON t.id = pt.trabajador_id
       WHERE pt.fecha BETWEEN ?::date AND ?::date
       ORDER BY pt.fecha, pt.id`,
      [desde, hasta]
    );
    const total_pagos_trabajadores = r2(pagosTrab.reduce((s, p) => s + Number(p.monto), 0));

    // 8) Pedidos del periodo (para el detalle imprimible)
    const [pedidosPeriodo] = await pool.query(
      `SELECT v.pedido_id, v.cliente, v.estado, v.total, v.total_pagado, v.saldo, v.estado_pago,
              to_char(p.fecha_pedido, 'YYYY-MM-DD') AS fecha
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       WHERE p.estado != 'cancelado' AND p.fecha_pedido::date BETWEEN ?::date AND ?::date
       ORDER BY p.fecha_pedido, p.id`,
      [desde, hasta]
    );

    res.json({
      periodo: periodo === 'mensual' ? 'mensual' : 'semanal',
      desde,
      hasta,
      generado: hoyLocal(),
      ventas_pedidos,
      ventas_carros,
      subtotal_vendido,
      total_cobrado,
      total_por_cobrar,
      cantidad_pedidos: Number(vp.cantidad),
      carros,
      productos_vendidos,
      morosos,
      pedidos: pedidosPeriodo,
      pagos_trabajadores: pagosTrab,
      total_pagos_trabajadores,
      ganancia: r2(subtotal_vendido - total_pagos_trabajadores),
    });
  } catch (e) { next(e); }
};
