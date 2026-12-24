const pool = require('../config/db');
const { hoyLocal } = require('../lib/fecha');

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

function calcularDetalle(detalle) {
  for (const d of detalle) {
    d.cajas = Number(d.cajas);
    d.unidades = Number(d.unidades);
    d.unidades_por_caja = Number(d.unidades_por_caja || 1);
    d.precio_unitario = Number(d.precio_unitario);
    d.unidades_retornadas = Number(d.unidades_retornadas);
    d.unidades_cargadas = d.cajas * d.unidades_por_caja + d.unidades;
    d.unidades_vendidas = Math.max(0, d.unidades_cargadas - d.unidades_retornadas);
    d.monto_cargado = r2(d.unidades_cargadas * d.precio_unitario);
    d.monto_vendido = r2(d.unidades_vendidas * d.precio_unitario);
  }
  const total_unidades_cargadas = detalle.reduce((s, d) => s + d.unidades_cargadas, 0);
  const total_unidades_retornadas = detalle.reduce((s, d) => s + Math.min(d.unidades_retornadas, d.unidades_cargadas), 0);
  const total_unidades_vendidas = detalle.reduce((s, d) => s + d.unidades_vendidas, 0);
  const monto_total = r2(detalle.reduce((s, d) => s + d.monto_cargado, 0));
  const monto_vendido = r2(detalle.reduce((s, d) => s + d.monto_vendido, 0));
  return {
    total_unidades_cargadas,
    total_unidades_retornadas,
    total_unidades_vendidas,
    monto_total,
    monto_vendido,
  };
}

async function obtenerCarga(id, conn = pool) {
  const [[carga]] = await conn.query(
    `SELECT c.id, c.carro_id, ca.nombre AS carro, c.repartidor_id,
            COALESCE(t.nombre, 'Sin repartidor') AS repartidor,
            to_char(c.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(c.fecha_pago, 'YYYY-MM-DD') AS fecha_pago,
            c.estado, c.observaciones, c.pagado, c.monto_pagado,
            to_char(c.pagado_en, 'YYYY-MM-DD') AS pagado_en,
            c.metodo_pago_id, mp.nombre AS metodo_pago
     FROM cargas_carro c
     JOIN carros ca ON ca.id = c.carro_id
     LEFT JOIN trabajadores t ON t.id = c.repartidor_id
     LEFT JOIN metodos_pago mp ON mp.id = c.metodo_pago_id
     WHERE c.id = ?`,
    [id]
  );
  if (!carga) return null;
  const [detalle] = await conn.query(
    `SELECT cd.id, cd.carga_id, cd.producto_id, p.nombre AS producto,
            cd.cajas, cd.unidades, cd.unidades_por_caja, cd.precio_unitario, cd.unidades_retornadas
     FROM carga_detalle cd
     JOIN productos p ON p.id = cd.producto_id
     WHERE cd.carga_id = ? ORDER BY cd.id`,
    [id]
  );
  const totales = calcularDetalle(detalle);
  const saldo = Math.max(0, r2(totales.monto_vendido - Number(carga.monto_pagado || 0)));
  return { ...carga, detalle, ...totales, saldo };
}

exports.listar = async (req, res, next) => {
  try {
    const { desde, hasta, estado, carro_id, abiertas } = req.query;
    const where = []; const params = [];
    if (esFecha(desde)) { where.push('c.fecha >= ?::date'); params.push(desde); }
    if (esFecha(hasta)) { where.push('c.fecha <= ?::date'); params.push(hasta); }
    if (estado) { where.push('c.estado = ?'); params.push(estado); }
    if (carro_id) { where.push('c.carro_id = ?'); params.push(carro_id); }
    if (abiertas === '1') where.push("c.estado = 'abierta'");

    const [cargas] = await pool.query(
      `SELECT c.id, c.carro_id, ca.nombre AS carro, c.repartidor_id,
              COALESCE(t.nombre, 'Sin repartidor') AS repartidor,
              to_char(c.fecha, 'YYYY-MM-DD') AS fecha,
              to_char(c.fecha_pago, 'YYYY-MM-DD') AS fecha_pago,
              c.estado, c.observaciones, c.pagado, c.monto_pagado,
              to_char(c.pagado_en, 'YYYY-MM-DD') AS pagado_en,
              c.metodo_pago_id, mp.nombre AS metodo_pago
       FROM cargas_carro c
       JOIN carros ca ON ca.id = c.carro_id
       LEFT JOIN trabajadores t ON t.id = c.repartidor_id
       LEFT JOIN metodos_pago mp ON mp.id = c.metodo_pago_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY c.fecha DESC, c.id DESC`,
      params
    );

    if (!cargas.length) return res.json([]);

    const ids = cargas.map((c) => c.id);
    const [detalles] = await pool.query(
      `SELECT cd.id, cd.carga_id, cd.producto_id, p.nombre AS producto,
              cd.cajas, cd.unidades, cd.unidades_por_caja, cd.precio_unitario, cd.unidades_retornadas
       FROM carga_detalle cd
       JOIN productos p ON p.id = cd.producto_id
       WHERE cd.carga_id = ANY(?::int[])
       ORDER BY cd.id`,
      [ids]
    );

    const porCarga = new Map();
    for (const d of detalles) {
      if (!porCarga.has(d.carga_id)) porCarga.set(d.carga_id, []);
      porCarga.get(d.carga_id).push(d);
    }
    const hoy = hoyLocal();
    const resultado = cargas.map((c) => {
      const detalle = porCarga.get(c.id) || [];
      const totales = calcularDetalle(detalle);
      const saldo = Math.max(0, r2(totales.monto_vendido - Number(c.monto_pagado || 0)));
      return {
        ...c,
        detalle,
        ...totales,
        saldo,
        vencida: c.estado === 'retornada' && !c.pagado && c.fecha_pago <= hoy,
        pago_hoy: c.estado === 'retornada' && !c.pagado && c.fecha_pago === hoy,
      };
    });
    res.json(resultado);
  } catch (e) { next(e); }
};

exports.obtener = async (req, res, next) => {
  try {
    const carga = await obtenerCarga(Number(req.params.id));
    if (!carga) return res.status(404).json({ error: 'Carga no encontrada' });
    res.json(carga);
  } catch (e) { next(e); }
};

// Crea la carga diaria del carro: cuántos productos se llevan por caja y por unidad.
// El precio se toma del producto al momento de cargar y el pago vence al día siguiente.
exports.crear = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const carroId = Number(req.body.carro_id);
    const fecha = esFecha(req.body.fecha) ? req.body.fecha : hoyLocal();
    const observaciones = req.body.observaciones ? String(req.body.observaciones).trim() : null;
    const items = req.body.items;

    if (!Number.isInteger(carroId) || carroId <= 0) {
      return res.status(400).json({ error: 'Selecciona el carro' });
    }
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Agrega al menos un producto a la carga' });
    }
    const limpios = [];
    for (const it of items) {
      const productoId = Number(it.producto_id);
      const cajas = Number(it.cajas || 0);
      const unidades = Number(it.unidades || 0);
      if (!Number.isInteger(productoId) || productoId <= 0) {
        return res.status(400).json({ error: 'Selecciona un producto válido en cada fila' });
      }
      if (cajas < 0 || !Number.isFinite(cajas) || !Number.isInteger(cajas)) {
        return res.status(400).json({ error: 'Las cajas deben ser un número entero mayor o igual a 0' });
      }
      if (unidades < 0 || !Number.isFinite(unidades) || !Number.isInteger(unidades)) {
        return res.status(400).json({ error: 'Las unidades deben ser un número entero mayor o igual a 0' });
      }
      if (cajas + unidades <= 0) continue;
      limpios.push({ productoId, cajas, unidades });
    }
    if (!limpios.length) {
      return res.status(400).json({ error: 'Indica cajas o unidades mayores a 0 en al menos un producto' });
    }

    const [[carro]] = await conn.query('SELECT * FROM carros WHERE id = ? AND activo = TRUE', [carroId]);
    if (!carro) return res.status(400).json({ error: 'El carro no existe o está inactivo' });

    const filas = [];
    for (const it of limpios) {
      const [[prod]] = await conn.query(
        'SELECT id, nombre, precio, unidades_por_caja FROM productos WHERE id = ? AND activo = TRUE',
        [it.productoId]
      );
      if (!prod) return res.status(400).json({ error: `El producto ${it.productoId} no existe o está inactivo` });
      filas.push({
        producto_id: prod.id,
        cajas: it.cajas,
        unidades: it.unidades,
        unidades_por_caja: Number(prod.unidades_por_caja || 1),
        precio_unitario: Number(prod.precio),
      });
    }

    await conn.beginTransaction();
    enTransaccion = true;
    const [r] = await conn.query(
      `INSERT INTO cargas_carro (carro_id, repartidor_id, fecha, observaciones, fecha_pago, estado)
       VALUES (?, ?, ?::date, ?, (?::date + 1), 'abierta') RETURNING id`,
      [carroId, carro.repartidor_id || null, fecha, observaciones, fecha]
    );
    const cargaId = r.insertId;
    for (const f of filas) {
      await conn.query(
        `INSERT INTO carga_detalle (carga_id, producto_id, cajas, unidades, unidades_por_caja, precio_unitario)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [cargaId, f.producto_id, f.cajas, f.unidades, f.unidades_por_caja, f.precio_unitario]
      );
    }
    await conn.commit();
    enTransaccion = false;
    const carga = await obtenerCarga(cargaId);
    res.status(201).json(carga);
  } catch (e) {
    if (enTransaccion) { try { await conn.rollback(); } catch (_) { /* sin transacción */ } }
    next(e);
  } finally {
    conn.release();
  }
};

// Registra el retorno del carro: cuántas unidades regresaron sin vender por producto.
// body: { items: [{ detalle_id, unidades_retornadas }] }
exports.registrarRetorno = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id de carga inválido' });
    const items = req.body.items;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'items es requerido' });
    }

    await conn.beginTransaction();
    enTransaccion = true;
    const [[carga]] = await conn.query('SELECT * FROM cargas_carro WHERE id = ? FOR UPDATE', [id]);
    if (!carga) {
      await conn.rollback(); enTransaccion = false;
      return res.status(404).json({ error: 'Carga no encontrada' });
    }
    if (carga.estado === 'pagada' || carga.pagado) {
      await conn.rollback(); enTransaccion = false;
      return res.status(400).json({ error: 'La carga ya fue pagada' });
    }
    const [detalle] = await conn.query('SELECT * FROM carga_detalle WHERE carga_id = ?', [id]);
    const porId = new Map(detalle.map((d) => [d.id, d]));

    for (const it of items) {
      const detalleId = Number(it.detalle_id);
      const ret = Number(it.unidades_retornadas);
      const d = porId.get(detalleId);
      if (!d) {
        await conn.rollback(); enTransaccion = false;
        return res.status(400).json({ error: `El detalle ${detalleId} no pertenece a esta carga` });
      }
      const cargadas = Number(d.cajas) * Number(d.unidades_por_caja) + Number(d.unidades);
      if (!Number.isInteger(ret) || ret < 0 || ret > cargadas) {
        await conn.rollback(); enTransaccion = false;
        return res.status(400).json({
          error: `Las unidades retornadas de ${detalleId} deben estar entre 0 y ${cargadas}`
        });
      }
      await conn.query(
        'UPDATE carga_detalle SET unidades_retornadas = ? WHERE id = ?',
        [ret, detalleId]
      );
    }
    await conn.query("UPDATE cargas_carro SET estado = 'retornada' WHERE id = ?", [id]);
    await conn.commit();
    enTransaccion = false;
    const actualizada = await obtenerCarga(id);
    res.json(actualizada);
  } catch (e) {
    if (enTransaccion) { try { await conn.rollback(); } catch (_) { /* sin transacción */ } }
    next(e);
  } finally {
    conn.release();
  }
};

// Marca pagada la carga retornada (el pago se hace al día siguiente de la entrega).
// body: { metodo_pago_id, fecha? }
exports.pagar = async (req, res, next) => {
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id de carga inválido' });
    const metodoId = Number(req.body.metodo_pago_id);
    if (!Number.isInteger(metodoId) || metodoId <= 0) {
      return res.status(400).json({ error: 'Selecciona el método de pago' });
    }
    const fechaPago = esFecha(req.body.fecha) ? req.body.fecha : hoyLocal();

    await conn.beginTransaction();
    enTransaccion = true;
    const [[carga]] = await conn.query('SELECT * FROM cargas_carro WHERE id = ? FOR UPDATE', [id]);
    if (!carga) {
      await conn.rollback(); enTransaccion = false;
      return res.status(404).json({ error: 'Carga no encontrada' });
    }
    if (carga.pagado || carga.estado === 'pagada') {
      await conn.rollback(); enTransaccion = false;
      return res.status(400).json({ error: 'La carga ya está pagada' });
    }
    if (carga.estado !== 'retornada') {
      await conn.rollback(); enTransaccion = false;
      return res.status(400).json({ error: 'Primero registra el retorno del carro' });
    }
    const [[metodo]] = await conn.query('SELECT id FROM metodos_pago WHERE id = ?', [metodoId]);
    if (!metodo) {
      await conn.rollback(); enTransaccion = false;
      return res.status(400).json({ error: 'Método de pago no encontrado' });
    }
    const [detalle] = await conn.query(
      'SELECT cajas, unidades, unidades_por_caja, precio_unitario, unidades_retornadas FROM carga_detalle WHERE carga_id = ?',
      [id]
    );
    const totales = calcularDetalle(detalle);
    await conn.query(
      `UPDATE cargas_carro
       SET estado = 'pagada', pagado = TRUE, monto_pagado = ?, metodo_pago_id = ?, pagado_en = ?::date
       WHERE id = ?`,
      [totales.monto_vendido, metodoId, fechaPago, id]
    );
    await conn.commit();
    enTransaccion = false;
    const actualizada = await obtenerCarga(id);
    res.json(actualizada);
  } catch (e) {
    if (enTransaccion) { try { await conn.rollback(); } catch (_) { /* sin transacción */ } }
    next(e);
  } finally {
    conn.release();
  }
};

exports.eliminar = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [[carga]] = await pool.query('SELECT estado FROM cargas_carro WHERE id = ?', [id]);
    if (!carga) return res.status(404).json({ error: 'Carga no encontrada' });
    if (carga.estado !== 'abierta') {
      return res.status(400).json({ error: 'Solo se puede eliminar una carga que aún no tiene retorno' });
    }
    await pool.query('DELETE FROM cargas_carro WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
};
