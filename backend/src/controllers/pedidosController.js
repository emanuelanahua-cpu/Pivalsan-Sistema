const pool = require('../config/db');

// Crea el pedido junto con su detalle (arma el total automaticamente)
// body: { cliente_id, usuario_id, fecha_entrega, observaciones, items: [{producto_id, cantidad}] }
exports.crear = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const { cliente_id, usuario_id, fecha_entrega, observaciones, items } = req.body;
    if (!cliente_id || !usuario_id || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'cliente_id, usuario_id e items son requeridos' });
    }
    for (const item of items) {
      if (!item || !item.producto_id || !Number.isFinite(Number(item.cantidad)) || Number(item.cantidad) <= 0) {
        return res.status(400).json({ error: 'Cada item necesita producto_id y una cantidad mayor que 0' });
      }
    }

    await conn.beginTransaction();
    enTransaccion = true;

    const [pedidoResult] = await conn.query(
      'INSERT INTO pedidos (cliente_id, usuario_id, fecha_entrega, observaciones, total) VALUES (?, ?, ?, ?, 0) RETURNING id',
      [cliente_id, usuario_id, fecha_entrega || null, observaciones || null]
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
    await conn.commit();
    enTransaccion = false;

    res.status(201).json({ pedido_id: pedidoId, total });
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
    const { fecha } = req.query;
    let sql = 'SELECT * FROM vista_estado_pedidos ORDER BY pedido_id DESC';
    const params = [];
    if (fecha) {
      sql = `SELECT v.* FROM vista_estado_pedidos v
             JOIN pedidos p ON p.id = v.pedido_id
             WHERE p.fecha_pedido::date = ?
             ORDER BY v.pedido_id DESC`;
      params.push(fecha);
    }
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (e) { next(e); }
};

// Responde directamente la pregunta del cuaderno: reservado / adelanto / pagado
exports.estado = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM vista_estado_pedidos WHERE pedido_id = ?', [req.params.id]);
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
    let where = '';
    if (filtro === 'hoy') {
      where = "WHERE COALESCE(p.fecha_entrega::date, p.fecha_pedido::date) = CURRENT_DATE";
    } else if (filtro === 'pendientes') {
      where = "WHERE p.estado IN ('reservado', 'en_preparacion')";
    }
    const [rows] = await pool.query(
      `SELECT v.pedido_id, v.cliente_id, v.cliente, v.estado, v.total, v.total_pagado,
              v.saldo, v.estado_pago, c.telefono, p.fecha_pedido, p.fecha_entrega,
              p.observaciones,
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
       ${where}
       ORDER BY CASE p.estado
                  WHEN 'en_preparacion' THEN 0
                  WHEN 'reservado' THEN 1
                  WHEN 'entregado' THEN 2
                  ELSE 3
                END,
                COALESCE(p.fecha_entrega, p.fecha_pedido) ASC,
                p.id DESC`,
      []
    );
    res.json(rows);
  } catch (e) { next(e); }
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
