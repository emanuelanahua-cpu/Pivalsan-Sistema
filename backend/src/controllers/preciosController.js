const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');
const { actualizarPrecioActual } = require('../lib/precios');

exports.listar = async (req, res, next) => {
  try {
    const { producto_id } = req.query;
    const [rows] = await pool.query(
      `SELECT h.id, h.producto_id, p.nombre AS producto, h.precio, to_char(h.fecha, 'YYYY-MM-DD') AS fecha
       FROM historial_precios h JOIN productos p ON p.id = h.producto_id
       ${producto_id ? 'WHERE h.producto_id = ?' : ''}
       ORDER BY h.fecha DESC, h.id DESC`,
      producto_id ? [producto_id] : []
    );
    res.json(rows);
  } catch (e) { next(e); }
};

exports.crear = async (req, res, next) => {
  try {
    const { producto_id, precio, fecha } = req.body;
    if (!producto_id || precio == null || precio === '') {
      return res.status(400).json({ error: 'producto_id y precio son requeridos' });
    }
    const f = fecha || hoyLocal();
    const [result] = await pool.query(
      'INSERT INTO historial_precios (producto_id, precio, fecha) VALUES (?, ?, ?) RETURNING id',
      [producto_id, precio, f]
    );
    const vigente = await actualizarPrecioActual(pool, producto_id);
    res.status(201).json({ id: result.insertId, precio_vigente: vigente });
  } catch (e) { next(e); }
};

exports.eliminar = async (req, res, next) => {
  try {
    const [[fila]] = await pool.query('SELECT producto_id FROM historial_precios WHERE id = ?', [req.params.id]);
    if (!fila) return res.status(404).json({ error: 'Registro no encontrado' });
    await pool.query('DELETE FROM historial_precios WHERE id = ?', [req.params.id]);
    const vigente = await actualizarPrecioActual(pool, fila.producto_id);
    res.json({ ok: true, precio_vigente: vigente });
  } catch (e) { next(e); }
};
