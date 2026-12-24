const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');

const normalizarUsuario = (texto) => String(texto || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');

async function usuarioDisponible(base, excluirId = null) {
  let candidato = base || 'repartidor';
  let n = 1;
  while (true) {
    const params = [candidato];
    let sql = 'SELECT id FROM trabajadores WHERE lower(usuario) = lower(?)';
    if (excluirId) { sql += ' AND id <> ?'; params.push(excluirId); }
    const [[existe]] = await pool.query(sql, params);
    if (!existe) return candidato;
    n += 1;
    candidato = `${base}${n}`;
  }
}

const esRepartidor = (funcion) => /repartidor/i.test(String(funcion || ''));

// Lista de trabajadores (sin la clave, solo si ya tiene acceso)
exports.listar = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nombre, funcion, telefono, activo, usuario,
              (clave_hash IS NOT NULL) AS tiene_clave, created_at
       FROM trabajadores ORDER BY activo DESC, nombre`
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// Repartidores activos para asignar como responsables de un pedido
exports.listarRepartidores = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nombre, funcion, telefono, usuario
       FROM trabajadores
       WHERE activo = TRUE AND lower(funcion) LIKE '%repartidor%'
       ORDER BY nombre`
    );
    res.json(rows);
  } catch (e) { next(e); }
};

exports.crear = async (req, res, next) => {
  try {
    const nombre = String(req.body.nombre || '').trim();
    const funcion = String(req.body.funcion || 'Repartidor').trim() || 'Repartidor';
    const telefono = req.body.telefono ? String(req.body.telefono).trim() : null;
    const clave = String(req.body.clave || '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre es requerido' });
    if (esRepartidor(funcion) && clave.length < 4) {
      return res.status(400).json({ error: 'Cada repartidor necesita una clave de acceso de al menos 4 caracteres' });
    }
    if (clave && clave.length < 4) {
      return res.status(400).json({ error: 'La clave debe tener al menos 4 caracteres' });
    }
    const baseUsuario = normalizarUsuario(req.body.usuario || nombre);
    const usuario = await usuarioDisponible(baseUsuario);
    const claveHash = clave ? await bcrypt.hash(clave, 10) : null;
    const [result] = await pool.query(
      'INSERT INTO trabajadores (nombre, funcion, telefono, usuario, clave_hash) VALUES (?, ?, ?, ?, ?) RETURNING id',
      [nombre, funcion, telefono, usuario, claveHash]
    );
    res.status(201).json({
      id: result.insertId, nombre, funcion, telefono, usuario,
      tiene_clave: Boolean(claveHash), activo: true,
    });
  } catch (e) { next(e); }
};

exports.actualizar = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id inválido' });
    const [[actual]] = await pool.query('SELECT * FROM trabajadores WHERE id = ?', [id]);
    if (!actual) return res.status(404).json({ error: 'Trabajador no encontrado' });
    const nombre = req.body.nombre === undefined ? actual.nombre : String(req.body.nombre).trim();
    const funcion = req.body.funcion === undefined ? actual.funcion : (String(req.body.funcion).trim() || 'Repartidor');
    const telefono = req.body.telefono === undefined ? actual.telefono : (String(req.body.telefono || '').trim() || null);
    const activo = req.body.activo === undefined ? actual.activo : Boolean(req.body.activo);
    if (!nombre) return res.status(400).json({ error: 'El nombre es requerido' });

    let usuario = actual.usuario;
    if (req.body.usuario !== undefined && String(req.body.usuario).trim() !== '') {
      const base = normalizarUsuario(req.body.usuario) || normalizarUsuario(nombre);
      usuario = await usuarioDisponible(base, id);
    } else if (!usuario) {
      usuario = await usuarioDisponible(normalizarUsuario(nombre), id);
    }

    let claveHash = actual.clave_hash;
    const clave = req.body.clave === undefined ? '' : String(req.body.clave || '').trim();
    if (clave) {
      if (clave.length < 4) return res.status(400).json({ error: 'La clave debe tener al menos 4 caracteres' });
      claveHash = await bcrypt.hash(clave, 10);
    }
    if (esRepartidor(funcion) && !claveHash) {
      return res.status(400).json({ error: 'Cada repartidor necesita una clave de acceso de al menos 4 caracteres' });
    }

    await pool.query(
      'UPDATE trabajadores SET nombre = ?, funcion = ?, telefono = ?, activo = ?, usuario = ?, clave_hash = ? WHERE id = ?',
      [nombre, funcion, telefono, activo, usuario, claveHash, id]
    );
    res.json({
      ok: true,
      trabajador: { id, nombre, funcion, telefono, activo, usuario, tiene_clave: Boolean(claveHash) },
    });
  } catch (e) { next(e); }
};

exports.eliminar = async (req, res, next) => {
  try {
    const [r] = await pool.query('UPDATE trabajadores SET activo = FALSE WHERE id = ? AND activo = TRUE', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Trabajador no encontrado' });
    res.json({ ok: true });
  } catch (e) { next(e); }
};

// ---- Pagos a trabajadores ----
exports.listarPagos = async (req, res, next) => {
  try {
    const { desde, hasta, trabajador_id } = req.query;
    const where = []; const params = [];
    if (desde) { where.push('pt.fecha >= ?::date'); params.push(desde); }
    if (hasta) { where.push('pt.fecha <= ?::date'); params.push(hasta); }
    if (trabajador_id) { where.push('pt.trabajador_id = ?'); params.push(trabajador_id); }
    const [rows] = await pool.query(
      `SELECT pt.id, pt.trabajador_id, t.nombre, t.funcion, pt.monto,
              to_char(pt.fecha, 'YYYY-MM-DD') AS fecha, pt.descripcion
       FROM pagos_trabajadores pt
       JOIN trabajadores t ON t.id = pt.trabajador_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY pt.fecha DESC, pt.id DESC`,
      params
    );
    const total = rows.reduce((s, p) => s + Number(p.monto), 0);
    res.json({ pagos: rows, total });
  } catch (e) { next(e); }
};

exports.crearPago = async (req, res, next) => {
  try {
    const trabajadorId = Number(req.body.trabajador_id);
    const monto = Number(req.body.monto);
    const fecha = req.body.fecha && /^\d{4}-\d{2}-\d{2}$/.test(req.body.fecha) ? req.body.fecha : hoyLocal();
    const descripcion = req.body.descripcion ? String(req.body.descripcion).trim() : null;
    const usuarioId = Number(req.body.usuario_id) || 1;
    if (!Number.isInteger(trabajadorId) || trabajadorId <= 0) {
      return res.status(400).json({ error: 'Selecciona el trabajador' });
    }
    if (!Number.isFinite(monto) || monto <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor que 0' });
    }
    const [[trab]] = await pool.query('SELECT id FROM trabajadores WHERE id = ?', [trabajadorId]);
    if (!trab) return res.status(404).json({ error: 'Trabajador no encontrado' });
    const [result] = await pool.query(
      'INSERT INTO pagos_trabajadores (trabajador_id, monto, fecha, descripcion, usuario_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
      [trabajadorId, monto, fecha, descripcion, usuarioId]
    );
    res.status(201).json({ id: result.insertId, trabajador_id: trabajadorId, monto, fecha, descripcion });
  } catch (e) { next(e); }
};

exports.eliminarPago = async (req, res, next) => {
  try {
    const [r] = await pool.query('DELETE FROM pagos_trabajadores WHERE id = ?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Pago no encontrado' });
    res.json({ ok: true });
  } catch (e) { next(e); }
};
