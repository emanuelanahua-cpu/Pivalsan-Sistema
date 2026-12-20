const pool = require('../config/db');

// GET /api/produccion/productos
// Lista los productos activos con su stock actual.
exports.productos = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, nombre, precio, stock FROM productos WHERE activo = TRUE ORDER BY nombre'
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// GET /api/produccion/hoy
// Lo producido hoy, agrupado por producto.
exports.hoy = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.producto_id, pr.nombre AS producto, SUM(p.cantidad)::int AS cantidad
       FROM produccion p
       JOIN productos pr ON pr.id = p.producto_id
       WHERE p.fecha = CURRENT_DATE
       GROUP BY p.producto_id, pr.nombre
       ORDER BY MAX(p.created_at) DESC, pr.nombre ASC`
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// POST /api/produccion  { items: [{ producto_id, cantidad }], usuario_id? }
// Suma cada cantidad al stock y deja el registro de producción de hoy.
exports.agregar = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const { items, usuario_id } = req.body || {};
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Agrega al menos un producto con su cantidad' });
    }
    const limpios = [];
    for (const item of items) {
      const productoId = Number(item?.producto_id);
      const cantidad = Number(item?.cantidad);
      if (!Number.isInteger(productoId) || productoId <= 0 ||
          !Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 1000000) {
        return res.status(400).json({ error: 'Cada producto necesita una cantidad entera mayor que 0' });
      }
      limpios.push({ productoId, cantidad });
    }
    const usuarioId = Number.isInteger(Number(usuario_id)) && Number(usuario_id) > 0
      ? Number(usuario_id)
      : null;

    await conn.beginTransaction();
    enTransaccion = true;

    const actualizados = [];
    for (const item of limpios) {
      const [[prod]] = await conn.query(
        'SELECT id, nombre, stock FROM productos WHERE id = ? AND activo = TRUE FOR UPDATE',
        [item.productoId]
      );
      if (!prod) {
        await conn.rollback();
        enTransaccion = false;
        return res.status(404).json({ error: `Producto ${item.productoId} no encontrado` });
      }
      const nuevoStock = Number(prod.stock) + item.cantidad;
      await conn.query('UPDATE productos SET stock = ? WHERE id = ?', [nuevoStock, item.productoId]);
      await conn.query(
        'INSERT INTO produccion (producto_id, cantidad, fecha, usuario_id) VALUES (?, ?, CURRENT_DATE, ?)',
        [item.productoId, item.cantidad, usuarioId]
      );
      actualizados.push({
        producto_id: item.productoId,
        producto: prod.nombre,
        cantidad: item.cantidad,
        stock: nuevoStock
      });
    }

    await conn.commit();
    enTransaccion = false;
    res.status(201).json({ ok: true, productos: actualizados });
  } catch (e) {
    if (enTransaccion) {
      try { await conn.rollback(); } catch (_) { /* sin transacción activa */ }
    }
    next(e);
  } finally {
    conn.release();
  }
};
