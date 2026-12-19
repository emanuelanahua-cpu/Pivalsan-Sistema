const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');

exports.listar = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM productos WHERE activo = TRUE ORDER BY nombre');
    res.json(rows);
  } catch (e) { next(e); }
};

exports.crear = async (req, res, next) => {
  try {
    const { nombre, descripcion, precio, stock } = req.body;
    if (!nombre || precio == null) {
      return res.status(400).json({ error: 'nombre y precio son requeridos' });
    }
    const [result] = await pool.query(
      'INSERT INTO productos (nombre, descripcion, precio, stock) VALUES (?, ?, ?, ?) RETURNING id',
      [nombre, descripcion || null, precio, stock || 0]
    );
    res.status(201).json({ id: result.insertId, nombre, precio });
  } catch (e) { next(e); }
};

// Editar un producto (nombre, descripción, precio, stock o activo).
// Los campos que no vengan en el body se conservan tal como están.
// Si cambia el precio, se registra también en el historial de precios de hoy
// para que la página Precios y los próximos pedidos usen el precio nuevo.
exports.actualizar = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'id de producto inválido' });
    }
    const [[actual]] = await conn.query('SELECT * FROM productos WHERE id = ?', [id]);
    if (!actual) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const { nombre, descripcion, precio, stock, activo } = req.body;
    const nuevo = {
      nombre: nombre === undefined ? actual.nombre : String(nombre).trim(),
      descripcion: descripcion === undefined ? actual.descripcion : (String(descripcion).trim() || null),
      precio: precio === undefined ? Number(actual.precio) : Number(precio),
      stock: stock === undefined || stock === '' ? actual.stock : Number(stock),
      activo: activo === undefined ? actual.activo : Boolean(activo),
    };

    if (!nuevo.nombre) {
      return res.status(400).json({ error: 'El nombre es requerido' });
    }
    if (!Number.isFinite(nuevo.precio) || nuevo.precio < 0) {
      return res.status(400).json({ error: 'El precio debe ser un número mayor o igual a 0' });
    }
    if (!Number.isInteger(nuevo.stock) || nuevo.stock < 0) {
      return res.status(400).json({ error: 'El stock debe ser un número entero mayor o igual a 0' });
    }

    const precioAnterior = Number(actual.precio);
    await conn.beginTransaction();
    enTransaccion = true;
    await conn.query(
      'UPDATE productos SET nombre = ?, descripcion = ?, precio = ?, stock = ?, activo = ? WHERE id = ?',
      [nuevo.nombre, nuevo.descripcion, nuevo.precio, nuevo.stock, nuevo.activo, id]
    );
    if (Math.abs(nuevo.precio - precioAnterior) >= 0.005) {
      await conn.query(
        'INSERT INTO historial_precios (producto_id, precio, fecha) VALUES (?, ?, ?)',
        [id, nuevo.precio, hoyLocal()]
      );
    }
    await conn.commit();
    enTransaccion = false;

    res.json({ ok: true, producto: { id, ...nuevo } });
  } catch (e) {
    if (enTransaccion) {
      try { await conn.rollback(); } catch (_) { /* sin transacción activa */ }
    }
    next(e);
  } finally {
    conn.release();
  }
};
