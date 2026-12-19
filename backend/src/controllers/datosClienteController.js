const pool = require('../config/db');

const CAMPOS = ['contacto', 'cargo', 'direccion', 'ciudad', 'pais', 'email', 'sitio_web', 'comentarios'];

exports.obtener = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM datos_facturacion_cliente WHERE cliente_id = ?', [req.params.clienteId]);
    res.json(rows[0] || { cliente_id: Number(req.params.clienteId) });
  } catch (e) { next(e); }
};

// Crea o actualiza los datos de facturación del cliente
exports.guardar = async (req, res, next) => {
  try {
    const clienteId = req.params.clienteId;
    const [[cli]] = await pool.query('SELECT id FROM clientes WHERE id = ?', [clienteId]);
    if (!cli) return res.status(404).json({ error: 'Cliente no encontrado' });
    const valores = CAMPOS.map((c) => req.body[c] || null);
    await pool.query(
      `INSERT INTO datos_facturacion_cliente (cliente_id, ${CAMPOS.join(', ')})
       VALUES (?, ${CAMPOS.map(() => '?').join(', ')})
       ON CONFLICT (cliente_id) DO UPDATE SET ${CAMPOS.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`,
      [clienteId, ...valores]
    );
    res.json({ ok: true });
  } catch (e) { next(e); }
};
