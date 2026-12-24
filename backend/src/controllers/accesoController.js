const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { PIN_REPARTO, PIN_PRODUCCION } = require('../config/pines');

// POST /api/acceso  { area: 'reparto' | 'produccion', pin }
exports.validar = (req, res) => {
  const area = String(req.body?.area || '').trim().toLowerCase();
  const pin = String(req.body?.pin || '').trim();
  if (area !== 'reparto' && area !== 'produccion') {
    return res.status(400).json({ error: 'Área inválida' });
  }
  const esperado = area === 'reparto' ? PIN_REPARTO : PIN_PRODUCCION;
  if (!pin || pin !== esperado) {
    return res.status(401).json({ error: 'PIN incorrecto' });
  }
  res.json({ ok: true, area });
};

// Middleware para /api/produccion: exige el PIN de producción en la cabecera.
exports.requierePinProduccion = (req, res, next) => {
  const pin = String(req.headers['x-pin-produccion'] || '').trim();
  if (pin !== PIN_PRODUCCION) {
    return res.status(401).json({ error: 'PIN de producción incorrecto' });
  }
  next();
};

// POST /api/acceso/repartidor  { nombre (o usuario), clave }
// Cada repartidor entra con su propio nombre/clave y solo ve sus pedidos.
exports.validarRepartidor = async (req, res, next) => {
  try {
    const login = String(req.body?.nombre || req.body?.usuario || '').trim();
    const clave = String(req.body?.clave || '').trim();
    if (!login || !clave) {
      return res.status(400).json({ error: 'Escribe tu nombre y tu clave' });
    }
    const [rows] = await pool.query(
      `SELECT id, nombre, funcion, usuario, clave_hash
       FROM trabajadores
       WHERE activo = TRUE AND clave_hash IS NOT NULL
         AND (lower(usuario) = lower(?) OR lower(nombre) = lower(?))
       LIMIT 1`,
      [login, login]
    );
    const trab = rows[0];
    if (!trab) return res.status(401).json({ error: 'Nombre o clave incorrectos' });
    const ok = await bcrypt.compare(clave, trab.clave_hash);
    if (!ok) return res.status(401).json({ error: 'Nombre o clave incorrectos' });
    res.json({
      ok: true,
      repartidor: { id: trab.id, nombre: trab.nombre, funcion: trab.funcion, usuario: trab.usuario },
    });
  } catch (e) { next(e); }
};
