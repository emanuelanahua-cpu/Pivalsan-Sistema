const pool = require('../config/db');

// Lista de carros con su repartidor asignado
exports.listar = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.nombre, c.repartidor_id, c.activo,
              t.nombre AS repartidor, t.funcion AS repartidor_funcion, t.telefono AS repartidor_telefono
       FROM carros c
       LEFT JOIN trabajadores t ON t.id = c.repartidor_id
       ORDER BY c.activo DESC, c.nombre`
    );
    res.json(rows);
  } catch (e) { next(e); }
};

exports.crear = async (req, res, next) => {
  try {
    const nombre = String(req.body.nombre || '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre del carro es requerido' });
    let repartidorId = req.body.repartidor_id === '' || req.body.repartidor_id == null ? null : Number(req.body.repartidor_id);
    if (repartidorId !== null) {
      if (!Number.isInteger(repartidorId) || repartidorId <= 0) {
        return res.status(400).json({ error: 'Repartidor inválido' });
      }
      const [[t]] = await pool.query('SELECT id FROM trabajadores WHERE id = ?', [repartidorId]);
      if (!t) return res.status(400).json({ error: 'El repartidor no existe' });
    }
    const [r] = await pool.query(
      'INSERT INTO carros (nombre, repartidor_id) VALUES (?, ?) RETURNING id',
      [nombre, repartidorId]
    );
    res.status(201).json({ id: r.insertId, nombre, repartidor_id: repartidorId, activo: true });
  } catch (e) { next(e); }
};

exports.actualizar = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id inválido' });
    const [[actual]] = await pool.query('SELECT * FROM carros WHERE id = ?', [id]);
    if (!actual) return res.status(404).json({ error: 'Carro no encontrado' });
    const nombre = req.body.nombre === undefined ? actual.nombre : String(req.body.nombre).trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre del carro es requerido' });
    let repartidorId = actual.repartidor_id;
    if (req.body.repartidor_id !== undefined) {
      repartidorId = req.body.repartidor_id === '' || req.body.repartidor_id == null ? null : Number(req.body.repartidor_id);
      if (repartidorId !== null) {
        if (!Number.isInteger(repartidorId) || repartidorId <= 0) {
          return res.status(400).json({ error: 'Repartidor inválido' });
        }
        const [[t]] = await pool.query('SELECT id FROM trabajadores WHERE id = ?', [repartidorId]);
        if (!t) return res.status(400).json({ error: 'El repartidor no existe' });
      }
    }
    const activo = req.body.activo === undefined ? actual.activo : Boolean(req.body.activo);
    await pool.query(
      'UPDATE carros SET nombre = ?, repartidor_id = ?, activo = ? WHERE id = ?',
      [nombre, repartidorId, activo, id]
    );
    res.json({ ok: true, carro: { id, nombre, repartidor_id: repartidorId, activo } });
  } catch (e) { next(e); }
};

exports.eliminar = async (req, res, next) => {
  try {
    const [r] = await pool.query('UPDATE carros SET activo = FALSE WHERE id = ? AND activo = TRUE', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Carro no encontrado' });
    res.json({ ok: true });
  } catch (e) { next(e); }
};
