const pool = require('../config/db');

exports.listar = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM clientes ORDER BY id DESC');
    res.json(rows);
  } catch (e) { next(e); }
};

exports.crear = async (req, res, next) => {
  try {
    const { nombre, telefono } = req.body;
    if (!nombre) return res.status(400).json({ error: 'nombre es requerido' });
    const [result] = await pool.query(
      'INSERT INTO clientes (nombre, telefono) VALUES (?, ?) RETURNING id',
      [nombre, telefono || null]
    );
    res.status(201).json({ id: result.insertId, nombre, telefono });
  } catch (e) { next(e); }
};

exports.obtener = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM clientes WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Cliente no encontrado' });
    res.json(rows[0]);
  } catch (e) { next(e); }
};

// Historial completo de pedidos (ventas) del cliente, con sus productos y pagos.
// Se usa al pulsar un cliente en la página Clientes.
exports.historial = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'id de cliente inválido' });
    }
    const [[cliente]] = await pool.query('SELECT * FROM clientes WHERE id = ?', [id]);
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

    const [pedidos] = await pool.query(
      `SELECT v.pedido_id, v.cliente_id, v.cliente, v.estado, v.total, v.total_pagado,
              v.saldo, v.estado_pago,
              to_char(p.fecha_pedido, 'YYYY-MM-DD') AS fecha_pedido,
              to_char(p.fecha_pedido, 'HH24:MI') AS hora_pedido,
              p.fecha_entrega, p.observaciones
       FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       WHERE v.cliente_id = ?
       ORDER BY p.fecha_pedido DESC, p.id DESC`,
      [id]
    );

    if (pedidos.length) {
      const ids = pedidos.map((p) => p.pedido_id);
      const [items] = await pool.query(
        `SELECT d.pedido_id, d.producto_id, pr.nombre AS producto, d.cantidad,
                d.precio_unitario, d.subtotal
         FROM detalle_pedido d
         JOIN productos pr ON pr.id = d.producto_id
         WHERE d.pedido_id = ANY(?::int[])
         ORDER BY d.id`,
        [ids]
      );
      const porPedido = new Map();
      for (const it of items) {
        if (!porPedido.has(it.pedido_id)) porPedido.set(it.pedido_id, []);
        porPedido.get(it.pedido_id).push(it);
      }
      for (const p of pedidos) p.items = porPedido.get(p.pedido_id) || [];
    }

    const noCancelados = pedidos.filter((p) => p.estado !== 'cancelado');
    const resumen = {
      pedidos: noCancelados.length,
      total_vendido: noCancelados.reduce((s, p) => s + Number(p.total), 0),
      total_pagado: noCancelados.reduce((s, p) => s + Number(p.total_pagado), 0),
      saldo_pendiente: noCancelados.reduce((s, p) => s + Math.max(0, Number(p.saldo)), 0),
    };

    let datos_facturacion = null;
    try {
      const [[d]] = await pool.query('SELECT * FROM datos_facturacion_cliente WHERE cliente_id = ?', [id]);
      datos_facturacion = d || null;
    } catch (_) { /* la tabla existe en instalaciones migradas */ }

    res.json({ cliente, resumen, pedidos, datos_facturacion });
  } catch (e) { next(e); }
};
