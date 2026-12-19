const { hoyLocal } = require('./fecha');

// Precio vigente de un producto en una fecha:
// toma el último registro del historial con fecha <= la pedida; si no hay historial,
// usa el precio actual de la tabla productos.
async function precioVigente(conn, productoId, fecha) {
  const f = fecha || hoyLocal();
  const [[h]] = await conn.query(
    'SELECT precio FROM historial_precios WHERE producto_id = ? AND fecha <= ? ORDER BY fecha DESC, id DESC LIMIT 1',
    [productoId, f]
  );
  if (h) return Number(h.precio);
  const [[p]] = await conn.query('SELECT precio FROM productos WHERE id = ?', [productoId]);
  return p ? Number(p.precio) : null;
}

// Deja productos.precio con el precio vigente de hoy (equivale a update_item_latest_price)
async function actualizarPrecioActual(conn, productoId) {
  const precio = await precioVigente(conn, productoId);
  if (precio != null) await conn.query('UPDATE productos SET precio = ? WHERE id = ?', [precio, productoId]);
  return precio;
}

module.exports = { precioVigente, actualizarPrecioActual };
