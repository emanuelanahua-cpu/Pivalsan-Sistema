const pool = require('../config/db');

// Crea el pedido junto con su detalle (arma el total automaticamente)
// body: { cliente_id, usuario_id, fecha_entrega, observaciones, items: [{producto_id, cantidad}],
//         metodo_pago_id?, monto_pago? }
// Si se envia metodo_pago_id y monto_pago > 0, registra el pago (completo o
// adelanto) en la misma transaccion del pedido.
exports.crear = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const {
      cliente_id, usuario_id, fecha_entrega, observaciones, items,
      metodo_pago_id, monto_pago, repartidor_id
    } = req.body;
    if (!cliente_id || !usuario_id || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'cliente_id, usuario_id e items son requeridos' });
    }
    for (const item of items) {
      if (!item || !item.producto_id || !Number.isFinite(Number(item.cantidad)) || Number(item.cantidad) <= 0) {
        return res.status(400).json({ error: 'Cada item necesita producto_id y una cantidad mayor que 0' });
      }
    }

    const metodoPagoId = metodo_pago_id === undefined || metodo_pago_id === null || metodo_pago_id === ''
      ? null
      : Number(metodo_pago_id);
    const montoPago = monto_pago === undefined || monto_pago === null || monto_pago === ''
      ? 0
      : Number(monto_pago);
    if (metodoPagoId !== null && (!Number.isInteger(metodoPagoId) || metodoPagoId <= 0)) {
      return res.status(400).json({ error: 'El método de pago no es válido' });
    }
    if (!Number.isFinite(montoPago) || montoPago < 0) {
      return res.status(400).json({ error: 'El monto del pago no es válido' });
    }
    if (metodoPagoId !== null && montoPago <= 0) {
      return res.status(400).json({ error: 'El monto del adelanto debe ser mayor que 0' });
    }
    if (metodoPagoId === null && montoPago > 0) {
      return res.status(400).json({ error: 'Selecciona el método de pago' });
    }

    let repartidorId = null;
    if (repartidor_id !== undefined && repartidor_id !== null && repartidor_id !== '') {
      repartidorId = Number(repartidor_id);
      if (!Number.isInteger(repartidorId) || repartidorId <= 0) {
        return res.status(400).json({ error: 'El repartidor responsable no es válido' });
      }
      const [[rep]] = await conn.query(
        'SELECT id FROM trabajadores WHERE id = ? AND activo = TRUE',
        [repartidorId]
      );
      if (!rep) return res.status(400).json({ error: 'El repartidor responsable no existe o está inactivo' });
    }

    await conn.beginTransaction();
    enTransaccion = true;

    const [pedidoResult] = await conn.query(
      'INSERT INTO pedidos (cliente_id, usuario_id, fecha_entrega, observaciones, total, repartidor_id) VALUES (?, ?, ?, ?, 0, ?) RETURNING id',
      [cliente_id, usuario_id, fecha_entrega || null, observaciones || null, repartidorId]
    );
    const pedidoId = pedidoResult.insertId;

    let total = 0;
    for (const item of items) {
      const [[producto]] = await conn.query('SELECT precio FROM productos WHERE id = ?', [item.producto_id]);
      if (!producto) throw new Error(`Producto ${item.producto_id} no existe`);
      const subtotal = Number(producto.precio) * Number(item.cantidad);
      total += subtotal;
      await conn.query(
        'INSERT INTO detalle_pedido (pedido_id, producto_id, cantidad, precio_unitario, subtotal) VALUES (?, ?, ?, ?, ?)',
        [pedidoId, item.producto_id, item.cantidad, producto.precio, subtotal]
      );
    }

    await conn.query('UPDATE pedidos SET total = ? WHERE id = ?', [total, pedidoId]);

    let pagoRegistrado = 0;
    if (metodoPagoId !== null && montoPago > 0) {
      if (montoPago > total + 0.001) {
        await conn.rollback();
        enTransaccion = false;
        return res.status(400).json({ error: 'El pago no puede ser mayor que el total del pedido' });
      }
      const [[metodo]] = await conn.query('SELECT id FROM metodos_pago WHERE id = ?', [metodoPagoId]);
      if (!metodo) {
        await conn.rollback();
        enTransaccion = false;
        return res.status(400).json({ error: 'El método de pago no existe' });
      }
      await conn.query(
        'INSERT INTO pagos (pedido_id, metodo_pago_id, usuario_id, monto) VALUES (?, ?, ?, ?)',
        [pedidoId, metodoPagoId, usuario_id, montoPago]
      );
      pagoRegistrado = montoPago;
    }

    await conn.commit();
    enTransaccion = false;

    res.status(201).json({ pedido_id: pedidoId, total, pago_registrado: pagoRegistrado, repartidor_id: repartidorId });
  } catch (e) {
    if (enTransaccion) {
      try { await conn.rollback(); } catch (_) { /* sin transacción activa */ }
    }
    next(e);
  } finally {
    conn.release();
  }
};

// Lista pedidos con su estado de pago calculado (usa la vista vista_estado_pedidos)
exports.listar = async (req, res, next) => {
  try {
    const { fecha, repartidor_id } = req.query;
    const where = []; const params = [];
    if (fecha) { where.push('p.fecha_pedido::date = ?'); params.push(fecha); }
    if (repartidor_id) { where.push('p.repartidor_id = ?'); params.push(repartidor_id); }
    const [rows] = await pool.query(
      `SELECT v.*, p.repartidor_id, COALESCE(t.nombre, 'Sin asignar') AS repartidor
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       LEFT JOIN trabajadores t ON t.id = p.repartidor_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY v.pedido_id DESC`,
      params
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// Responde directamente la pregunta del cuaderno: reservado / adelanto / pagado
exports.estado = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT v.*, p.repartidor_id, COALESCE(t.nombre, 'Sin asignar') AS repartidor
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       LEFT JOIN trabajadores t ON t.id = p.repartidor_id
       WHERE v.pedido_id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Pedido no encontrado' });
    res.json(rows[0]);
  } catch (e) { next(e); }
};

// Lista para la pantalla de Reparto (celular): incluye datos del cliente,
// teléfono, fechas, estado de pago y el detalle de productos de cada pedido.
// ?filtro=hoy | pendientes | todos
exports.reparto = async (req, res, next) => {
  try {
    const filtro = String(req.query.filtro || 'todos').toLowerCase();
    const condiciones = [];
    const params = [];
    if (filtro === 'hoy') {
      condiciones.push("COALESCE(p.fecha_entrega::date, p.fecha_pedido::date) = CURRENT_DATE");
    } else if (filtro === 'pendientes') {
      condiciones.push("p.estado IN ('reservado', 'en_preparacion')");
    }
    if (req.query.repartidor_id) {
      condiciones.push('p.repartidor_id = ?');
      params.push(Number(req.query.repartidor_id));
    }
    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT v.pedido_id, v.cliente_id, v.cliente, v.estado, v.total, v.total_pagado,
              v.saldo, v.estado_pago, c.telefono, p.fecha_pedido, p.fecha_entrega,
              p.observaciones, p.repartidor_id,
              COALESCE(t.nombre, 'Sin asignar') AS repartidor,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'producto', pr.nombre,
                  'cantidad', d.cantidad,
                  'precio_unitario', d.precio_unitario,
                  'subtotal', d.subtotal
                ) ORDER BY d.id)
                FROM detalle_pedido d
                JOIN productos pr ON pr.id = d.producto_id
                WHERE d.pedido_id = p.id
              ), '[]'::json) AS items
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       JOIN clientes c ON c.id = v.cliente_id
       LEFT JOIN trabajadores t ON t.id = p.repartidor_id
       ${where}
       ORDER BY CASE p.estado
                  WHEN 'en_preparacion' THEN 0
                  WHEN 'reservado' THEN 1
                  WHEN 'entregado' THEN 2
                  ELSE 3
                END,
                COALESCE(p.fecha_entrega, p.fecha_pedido) ASC,
                p.id DESC`,
      params
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// Entrega un pedido y, si queda saldo, registra el pago completo con el
// método elegido. Todo ocurre en una sola transacción.
// body: { metodo_pago_id?, usuario_id? }
exports.entregar = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'id de pedido inválido' });
    }
    const { metodo_pago_id, usuario_id } = req.body || {};

    await conn.beginTransaction();
    enTransaccion = true;

    const [[pedido]] = await conn.query(
      'SELECT id, estado, total FROM pedidos WHERE id = ? FOR UPDATE',
      [id]
    );
    if (!pedido) {
      await conn.rollback();
      enTransaccion = false;
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }
    if (pedido.estado === 'entregado') {
      await conn.rollback();
      enTransaccion = false;
      return res.status(400).json({ error: 'El pedido ya está entregado' });
    }
    if (pedido.estado === 'cancelado') {
      await conn.rollback();
      enTransaccion = false;
      return res.status(400).json({ error: 'El pedido está cancelado' });
    }

    const [[pagos]] = await conn.query(
      'SELECT COALESCE(SUM(monto), 0) AS pagado FROM pagos WHERE pedido_id = ?',
      [id]
    );
    const saldo = Math.max(0, Number(pedido.total) - Number(pagos.pagado));
    let metodoNombre = null;

    if (saldo > 0.009) {
      const metodoId = Number(metodo_pago_id);
      if (!Number.isInteger(metodoId) || metodoId <= 0) {
        await conn.rollback();
        enTransaccion = false;
        return res.status(400).json({ error: 'Selecciona el método de pago' });
      }
      const [[metodo]] = await conn.query(
        'SELECT id, nombre FROM metodos_pago WHERE id = ?',
        [metodoId]
      );
      if (!metodo) {
        await conn.rollback();
        enTransaccion = false;
        return res.status(400).json({ error: 'Método de pago no encontrado' });
      }
      const usuarioId = Number.isInteger(Number(usuario_id)) && Number(usuario_id) > 0
        ? Number(usuario_id)
        : 1;
      await conn.query(
        'INSERT INTO pagos (pedido_id, metodo_pago_id, usuario_id, monto) VALUES (?, ?, ?, ?)',
        [id, metodoId, usuarioId, saldo]
      );
      metodoNombre = metodo.nombre;
    }

    await conn.query("UPDATE pedidos SET estado = 'entregado' WHERE id = ?", [id]);
    await conn.commit();
    enTransaccion = false;

    const [[estado]] = await pool.query(
      'SELECT * FROM vista_estado_pedidos WHERE pedido_id = ?',
      [id]
    );
    res.json({
      ok: true,
      pedido: estado,
      pago_registrado: saldo > 0.009 ? saldo : 0,
      metodo_pago: metodoNombre
    });
  } catch (e) {
    if (enTransaccion) {
      try { await conn.rollback(); } catch (_) { /* sin transacción activa */ }
    }
    next(e);
  } finally {
    conn.release();
  }
};

exports.cambiarEstado = async (req, res, next) => {
  try {
    const { estado } = req.body;
    const validos = ['reservado', 'en_preparacion', 'entregado', 'cancelado'];
    if (!validos.includes(estado)) return res.status(400).json({ error: 'estado invalido' });
    await pool.query('UPDATE pedidos SET estado = ? WHERE id = ?', [estado, req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
};

// Cuadro del día para imprimir: por cada cliente que pidió ese día,
// los productos pedidos (agrupados), lo que debe pagar y el resumen total.
// GET /api/pedidos/cuadro-dia?fecha=YYYY-MM-DD
exports.cuadroDia = async (req, res, next) => {
  try {
    const { hoyLocal } = require('../lib/fecha');
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.fecha || ''))
      ? req.query.fecha
      : hoyLocal();
    const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

    const [pedidos] = await pool.query(
      `SELECT p.id, p.cliente_id, c.nombre AS cliente, c.telefono, p.total, p.estado,
              COALESCE(t.nombre, 'Sin asignar') AS repartidor,
              COALESCE((SELECT SUM(pg.monto) FROM pagos pg WHERE pg.pedido_id = p.id), 0) AS pagado
       FROM pedidos p
       JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN trabajadores t ON t.id = p.repartidor_id
       WHERE p.fecha_pedido::date = ?::date AND p.estado <> 'cancelado'
       ORDER BY c.nombre, p.id`,
      [fecha]
    );

    const ids = pedidos.map((p) => p.id);
    let detalles = [];
    if (ids.length) {
      [detalles] = await pool.query(
        `SELECT d.pedido_id, d.producto_id, pr.nombre AS producto, d.cantidad, d.precio_unitario, d.subtotal
         FROM detalle_pedido d
         JOIN productos pr ON pr.id = d.producto_id
         WHERE d.pedido_id = ANY(?::int[])
         ORDER BY d.id`,
        [ids]
      );
    }

    const detallePorPedido = new Map();
    for (const d of detalles) {
      if (!detallePorPedido.has(d.pedido_id)) detallePorPedido.set(d.pedido_id, []);
      detallePorPedido.get(d.pedido_id).push(d);
    }

    const porCliente = new Map();
    for (const p of pedidos) {
      if (!porCliente.has(p.cliente_id)) {
        porCliente.set(p.cliente_id, {
          cliente_id: p.cliente_id,
          cliente: p.cliente,
          telefono: p.telefono,
          pedidos: [],
          productos: new Map(),
          repartidores: new Set(),
          total: 0,
          pagado: 0,
        });
      }
      const cli = porCliente.get(p.cliente_id);
      cli.pedidos.push({ pedido_id: p.id, estado: p.estado, total: Number(p.total), repartidor: p.repartidor });
      if (p.repartidor) cli.repartidores.add(p.repartidor);
      cli.total += Number(p.total);
      cli.pagado += Number(p.pagado);
      for (const d of detallePorPedido.get(p.id) || []) {
        const prev = cli.productos.get(d.producto_id) || {
          producto_id: d.producto_id, producto: d.producto, cantidad: 0, subtotal: 0,
        };
        prev.cantidad += Number(d.cantidad);
        prev.subtotal += Number(d.subtotal);
        cli.productos.set(d.producto_id, prev);
      }
    }

    const clientes = [...porCliente.values()].map((c) => {
      const total = r2(c.total);
      const pagado = r2(c.pagado);
      const saldo = Math.max(0, r2(total - pagado));
      return {
        ...c,
        repartidores: [...c.repartidores],
        productos: [...c.productos.values()].map((x) => ({ ...x, subtotal: r2(x.subtotal) })),
        total,
        pagado,
        saldo,
        cantidad_pedidos: c.pedidos.length,
        estado_pago: saldo <= 0.009 ? 'pagado_completo' : (pagado > 0.009 ? 'adelanto_parcial' : 'reservado_sin_pago'),
      };
    });

    const totales = {
      clientes: clientes.length,
      pedidos: pedidos.length,
      total: r2(clientes.reduce((s, c) => s + c.total, 0)),
      pagado: r2(clientes.reduce((s, c) => s + c.pagado, 0)),
      por_cobrar: r2(clientes.reduce((s, c) => s + c.saldo, 0)),
    };

    res.json({ fecha, clientes, totales });
  } catch (e) { next(e); }
};

// Días que tienen pedidos (para elegir rápido qué cuadro imprimir)
exports.dias = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT to_char(fecha_pedido::date, 'YYYY-MM-DD') AS fecha,
              COUNT(*)::int AS pedidos,
              COALESCE(SUM(total), 0) AS total
       FROM pedidos
       WHERE estado <> 'cancelado'
       GROUP BY 1
       ORDER BY 1 DESC`
    );
    res.json(rows);
  } catch (e) { next(e); }
};
