const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');

// Resumen del dia: total vendido, total cobrado y cuanto falta cobrar.
// Esto reemplaza el "tachar en el cuaderno" al cuadrar caja.
exports.resumenDia = async (req, res, next) => {
  try {
    const fecha = req.query.fecha || hoyLocal();

    const [[totales]] = await pool.query(
      `SELECT
        COALESCE(SUM(p.total), 0) AS total_vendido,
        COALESCE((SELECT SUM(pg.monto) FROM pagos pg
                WHERE pg.fecha_pago::date = ?), 0) AS total_cobrado
       FROM pedidos p WHERE p.fecha_pedido::date = ?`,
      [fecha, fecha]
    );

    const total_vendido = Number(totales.total_vendido);
    const total_cobrado = Number(totales.total_cobrado);

    const [pendientes] = await pool.query(
      `SELECT v.* FROM vista_estado_pedidos v
       JOIN pedidos p ON p.id = v.pedido_id
       WHERE p.fecha_pedido::date = ? AND v.estado_pago != 'pagado_completo'`,
      [fecha]
    );

    res.json({
      fecha,
      total_vendido,
      total_cobrado,
      total_pendiente: total_vendido - total_cobrado,
      pedidos_pendientes: pendientes
    });
  } catch (e) { next(e); }
};

// Guarda el cierre de caja del dia (queda registrado, ya no depende del cuaderno)
exports.cerrarDia = async (req, res, next) => {
  try {
    const { fecha, usuario_id, total_vendido, total_cobrado, total_pendiente } = req.body;
    if (!fecha || !usuario_id) {
      return res.status(400).json({ error: 'fecha y usuario_id son requeridos' });
    }
    await pool.query(
      `INSERT INTO cierre_caja (fecha, total_vendido, total_cobrado, total_pendiente, usuario_id)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (fecha) DO UPDATE SET
         total_vendido = EXCLUDED.total_vendido,
         total_cobrado = EXCLUDED.total_cobrado,
         total_pendiente = EXCLUDED.total_pendiente`,
      [fecha, total_vendido || 0, total_cobrado || 0, total_pendiente || 0, usuario_id]
    );
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
};
