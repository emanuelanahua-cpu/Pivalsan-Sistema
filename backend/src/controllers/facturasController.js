const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');
const { precioVigente } = require('../lib/precios');

const ESTADOS = ['pendiente', 'pagada', 'anulada'];
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const hoy = () => hoyLocal();

// Fórmula: total = subtotal * (1 - descuento/100) * (1 + impuesto/100)
function calcularTotales(lineas, descuento, impuesto) {
  const subtotal = r2(lineas.reduce((s, l) => s + l.precio, 0));
  const total = r2(subtotal * (1 - descuento / 100) * (1 + impuesto / 100));
  return { subtotal, total };
}

// Valida el body y arma las líneas (si no viene precio_unitario usa el precio vigente a la fecha)
async function prepararLineas(conn, body) {
  const { cliente_id, items, fecha_vencimiento } = body;
  if (!cliente_id || !Array.isArray(items) || !items.length) {
    const err = new Error('cliente_id e items son requeridos'); err.status = 400; throw err;
  }
  const lineas = [];
  for (const it of items) {
    const cantidad = Number(it.cantidad);
    if (!it.producto_id || !(cantidad > 0)) {
      const err = new Error('Cada línea necesita producto_id y una cantidad mayor a 0'); err.status = 400; throw err;
    }
    let pu = it.precio_unitario;
    if (pu == null || pu === '') pu = await precioVigente(conn, it.producto_id, fecha_vencimiento);
    if (pu == null) { const err = new Error(`Producto ${it.producto_id} no existe`); err.status = 400; throw err; }
    pu = Number(pu);
    lineas.push({ producto_id: it.producto_id, precio_unitario: pu, cantidad, precio: r2(pu * cantidad) });
  }
  return lineas;
}

async function guardar(req, res, next, id) {
  const conn = await pool.getConnection();
  try {
    const b = req.body;
    const estado = b.estado || 'pendiente';
    if (!ESTADOS.includes(estado)) { return res.status(400).json({ error: 'estado inválido' }); }
    const descuento = Number(b.descuento) || 0;
    const impuesto = Number(b.impuesto) || 0;
    if (descuento < 0 || descuento > 100 || impuesto < 0) {
      return res.status(400).json({ error: 'descuento (0-100) o impuesto inválido' });
    }
    const fecha = b.fecha_vencimiento || hoy();

    await conn.beginTransaction();
    const lineas = await prepararLineas(conn, { ...b, fecha_vencimiento: fecha });
    const { subtotal, total } = calcularTotales(lineas, descuento, impuesto);

    if (id) {
      const [[existe]] = await conn.query('SELECT id FROM facturas WHERE id = ?', [id]);
      if (!existe) { await conn.rollback(); return res.status(404).json({ error: 'Factura no encontrada' }); }
      await conn.query(
        `UPDATE facturas SET codigo = ?, estado = ?, fecha_vencimiento = ?, cliente_id = ?,
         subtotal = ?, descuento = ?, impuesto = ?, total = ?, comentarios = ? WHERE id = ?`,
        [b.codigo || `F-${String(id).padStart(6, '0')}`, estado, fecha, b.cliente_id, subtotal, descuento, impuesto, total, b.comentarios || null, id]
      );
      await conn.query('DELETE FROM detalle_factura WHERE factura_id = ?', [id]);
    } else {
      const [r] = await conn.query(
        `INSERT INTO facturas (codigo, estado, fecha_vencimiento, cliente_id, subtotal, descuento, impuesto, total, comentarios)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        [b.codigo || null, estado, fecha, b.cliente_id, subtotal, descuento, impuesto, total, b.comentarios || null]
      );
      id = r.insertId;
      if (!b.codigo) {
        await conn.query('UPDATE facturas SET codigo = ? WHERE id = ?', [`F-${String(id).padStart(6, '0')}`, id]);
      }
    }
    for (const l of lineas) {
      await conn.query(
        'INSERT INTO detalle_factura (factura_id, producto_id, precio_unitario, cantidad, precio) VALUES (?, ?, ?, ?, ?)',
        [id, l.producto_id, l.precio_unitario, l.cantidad, l.precio]
      );
    }
    await conn.commit();
    res.status(req.method === 'POST' ? 201 : 200).json({ id, subtotal, total });
  } catch (e) {
    await conn.rollback();
    if (e.status) return res.status(e.status).json({ error: e.message });
    next(e);
  } finally {
    conn.release();
  }
}

exports.crear = (req, res, next) => guardar(req, res, next, null);
exports.actualizar = (req, res, next) => guardar(req, res, next, Number(req.params.id));

// Lista con filtros opcionales: ?estado=&cliente_id=&anio=
exports.listar = async (req, res, next) => {
  try {
    const { estado, cliente_id, anio } = req.query;
    const where = []; const params = [];
    if (estado) { where.push('f.estado = ?'); params.push(estado); }
    if (cliente_id) { where.push('f.cliente_id = ?'); params.push(cliente_id); }
    if (anio) { where.push('EXTRACT(YEAR FROM f.fecha_vencimiento)::int = ?'); params.push(anio); }
    const [rows] = await pool.query(
      `SELECT f.id, f.codigo, f.estado, to_char(f.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento, f.cliente_id, c.nombre AS cliente, f.total
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY f.fecha_vencimiento DESC, f.id DESC`,
      params
    );
    res.json(rows);
  } catch (e) { next(e); }
};

// Factura completa (cabecera + cliente + líneas + montos de descuento/impuesto) para editar o imprimir
exports.obtener = async (req, res, next) => {
  try {
    const [[f]] = await pool.query(
      `SELECT f.*, to_char(f.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento, c.nombre AS cliente, c.telefono,
              d.contacto, d.cargo, d.direccion, d.ciudad, d.pais, d.email, d.sitio_web, d.comentarios AS comentarios_cliente
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id
       LEFT JOIN datos_facturacion_cliente d ON d.cliente_id = c.id
       WHERE f.id = ?`,
      [req.params.id]
    );
    if (!f) return res.status(404).json({ error: 'Factura no encontrada' });
    const [items] = await pool.query(
      `SELECT d.id, d.producto_id, p.nombre AS producto, d.precio_unitario, d.cantidad, d.precio
       FROM detalle_factura d JOIN productos p ON p.id = d.producto_id
       WHERE d.factura_id = ? ORDER BY d.id`,
      [req.params.id]
    );
    const monto_descuento = r2(f.subtotal * f.descuento / 100);
    const monto_impuesto = r2((f.subtotal - monto_descuento) * f.impuesto / 100);
    res.json({ ...f, items, monto_descuento, monto_impuesto });
  } catch (e) { next(e); }
};

exports.cambiarEstado = async (req, res, next) => {
  try {
    const { estado } = req.body;
    if (!ESTADOS.includes(estado)) return res.status(400).json({ error: 'estado inválido' });
    const [r] = await pool.query('UPDATE facturas SET estado = ? WHERE id = ?', [estado, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Factura no encontrada' });
    res.json({ ok: true });
  } catch (e) { next(e); }
};

exports.eliminar = async (req, res, next) => {
  try {
    const [r] = await pool.query('DELETE FROM facturas WHERE id = ?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Factura no encontrada' });
    res.json({ ok: true });
  } catch (e) { next(e); }
};

// Precio sugerido para una línea: GET /api/facturas/precio?producto_id=&fecha=
exports.precio = async (req, res, next) => {
  try {
    const { producto_id, fecha } = req.query;
    if (!producto_id) return res.status(400).json({ error: 'producto_id es requerido' });
    const precio = await precioVigente(pool, producto_id, fecha);
    if (precio == null) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({ precio });
  } catch (e) { next(e); }
};

// ---------------- Reportes ----------------
const M = "date_trunc('month', CURRENT_DATE)::date"; // primer día del mes actual
const RANGOS = {
  // vencidas: pendientes con vencimiento antes del mes actual
  vencidas: { titulo: 'Facturas vencidas', cond: `f.fecha_vencimiento < ${M}` },
  // del mes: pendientes que vencen este mes
  'del-mes': { titulo: 'Facturas por cobrar este mes', cond: `f.fecha_vencimiento >= ${M} AND f.fecha_vencimiento < (${M} + INTERVAL '1 month')` },
  // próximas: pendientes que vencen el mes siguiente
  proximas: { titulo: 'Facturas próximas (mes siguiente)', cond: `f.fecha_vencimiento >= (${M} + INTERVAL '1 month') AND f.fecha_vencimiento < (${M} + INTERVAL '2 months')` },
  // este mes + el siguiente
  'del-mes-y-proximas': { titulo: 'Facturas de este mes y próximas', cond: `f.fecha_vencimiento >= ${M} AND f.fecha_vencimiento < (${M} + INTERVAL '2 months')` },
};

exports.reporte = async (req, res, next) => {
  try {
    const rango = RANGOS[req.params.tipo];
    if (!rango) return res.status(404).json({ error: 'Reporte no encontrado' });
    const [filas] = await pool.query(
      `SELECT f.id, f.codigo, c.nombre AS cliente, to_char(f.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento, f.total
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id
       WHERE f.estado = 'pendiente' AND ${rango.cond}
       ORDER BY f.fecha_vencimiento`
    );
    const total = r2(filas.reduce((s, x) => s + Number(x.total), 0));
    res.json({ titulo: rango.titulo, filas, total });
  } catch (e) { next(e); }
};

exports.reportePorCliente = async (req, res, next) => {
  try {
    const id = req.params.id;
    const [[cli]] = await pool.query('SELECT id, nombre FROM clientes WHERE id = ?', [id]);
    if (!cli) return res.status(404).json({ error: 'Cliente no encontrado' });
    const [filas] = await pool.query(
      "SELECT id, codigo, estado, to_char(fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento, total FROM facturas WHERE cliente_id = ? ORDER BY fecha_vencimiento", [id]
    );
    const [[t]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN estado = 'pagada' THEN total END), 0) AS pagado,
         COALESCE(SUM(CASE WHEN estado = 'anulada' THEN total END), 0) AS anulado,
         COALESCE(SUM(CASE WHEN estado = 'pendiente' AND fecha_vencimiento < ${M} THEN total END), 0) AS vencido,
         COALESCE(SUM(CASE WHEN estado = 'pendiente' AND fecha_vencimiento >= ${M}
                          AND fecha_vencimiento < (${M} + INTERVAL '1 month') THEN total END), 0) AS del_mes,
         COALESCE(SUM(CASE WHEN estado = 'pendiente' AND fecha_vencimiento >= (${M} + INTERVAL '1 month')
                          AND fecha_vencimiento < (${M} + INTERVAL '2 months') THEN total END), 0) AS proximo
       FROM facturas WHERE cliente_id = ?`, [id]
    );
    res.json({ cliente: cli.nombre, filas, totales: t });
  } catch (e) { next(e); }
};

// Cobrado vs pendiente por mes de un año (reporte "Por año")
exports.reportePorAnio = async (req, res, next) => {
  try {
    const anio = Number(req.params.anio);
    if (!anio) return res.status(400).json({ error: 'año inválido' });
    const [rows] = await pool.query(
      `SELECT estado, EXTRACT(MONTH FROM fecha_vencimiento)::int AS mes, SUM(total) AS total
       FROM facturas WHERE EXTRACT(YEAR FROM fecha_vencimiento)::int = ? AND estado IN ('pagada','pendiente')
       GROUP BY estado, EXTRACT(MONTH FROM fecha_vencimiento)`, [anio]
    );
    const pagado = Array(12).fill(0); const pendiente = Array(12).fill(0);
    rows.forEach((r) => { (r.estado === 'pagada' ? pagado : pendiente)[r.mes - 1] = Number(r.total); });
    res.json({ anio, pagado, pendiente });
  } catch (e) { next(e); }
};

exports.anios = async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT DISTINCT EXTRACT(YEAR FROM fecha_vencimiento)::int AS anio FROM facturas ORDER BY anio DESC');
    res.json(rows.map((r) => r.anio));
  } catch (e) { next(e); }
};
