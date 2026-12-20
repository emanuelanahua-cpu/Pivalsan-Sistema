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
