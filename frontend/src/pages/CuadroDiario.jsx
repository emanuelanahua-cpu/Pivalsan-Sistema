import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { money, fecha as fmtFecha, hoyISO, ESTADO_PAGO_LABEL, ESTADO_PAGO_CLASE } from '../lib/format.js';

function moverDia(fecha, delta) {
  const [y, m, d] = String(fecha || hoyISO()).split('-').map(Number);
  const x = new Date(y, m - 1, d + delta);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

// Cuadro diario imprimible en A4: todos los clientes que pidieron un día,
// sus productos y el pago que deben realizar (autoventa).
export default function CuadroDiario() {
  const [fecha, setFecha] = useState(hoyISO());
  const [data, setData] = useState(null);
  const [dias, setDias] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/pedidos/dias').then(setDias).catch(() => {});
  }, []);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError('');
    api.get(`/pedidos/cuadro-dia?fecha=${fecha}`)
      .then((r) => { if (vivo) setData(r); })
      .catch((e) => { if (vivo) { setError(e.message); setData(null); } })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [fecha]);

  const clientes = data?.clientes || [];
  const totales = data?.totales;
  const nombreDia = useMemo(() => {
    try {
      const [y, m, d] = fecha.split('-').map(Number);
      return new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        .format(new Date(y, m - 1, d));
    } catch { return fmtFecha(fecha); }
  }, [fecha]);

  return (
    <>
      <div className="page-header hidden-print"><h1>Cuadro diario (autoventa)</h1></div>

      <div className="panel panel-default hidden-print">
        <div className="panel-heading panel-heading-flex">
          <h3 className="panel-title">Elige el día a imprimir</h3>
          <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={!data || cargando}>
            <i className="glyphicon glyphicon-print"></i> Imprimir A4
          </button>
        </div>
        <div className="panel-body">
          <div className="cuadro-controles">
            <button type="button" className="btn btn-default" onClick={() => setFecha(moverDia(fecha, -1))} title="Día anterior">
              <i className="glyphicon glyphicon-chevron-left"></i> Día anterior
            </button>
            <input type="date" className="form-control" value={fecha} onChange={(e) => setFecha(e.target.value)} aria-label="Fecha del cuadro" />
            <button type="button" className="btn btn-default" onClick={() => setFecha(moverDia(fecha, 1))} title="Día siguiente">
              Día siguiente <i className="glyphicon glyphicon-chevron-right"></i>
            </button>
            <button type="button" className="btn btn-default" onClick={() => setFecha(hoyISO())}>Hoy</button>
            {dias.length > 0 && (
              <select className="form-control" value="" onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Días con pedidos">
                <option value="">-- Días con pedidos --</option>
                {dias.map((d) => (
                  <option key={d.fecha} value={d.fecha}>{fmtFecha(d.fecha)} · {d.pedidos} pedido(s) · {money(d.total)}</option>
                ))}
              </select>
            )}
          </div>
          {cargando && <p className="ayuda-campo">Cargando cuadro…</p>}
          {error && <div className="alert alert-danger vspacer-lg">{error}</div>}
        </div>
      </div>

      {data && (
        <article className="doc-a4 cuadro-a4">
          <header className="doc-header">
            <div>
              <h1>Panadería Pivalsan</h1>
              <p>Cuadro diario de clientes, productos y pagos (autoventa)</p>
            </div>
            <div className="doc-header-right">
              <strong>{nombreDia.charAt(0).toUpperCase() + nombreDia.slice(1)}</strong>
              <span>Fecha: {fmtFecha(data.fecha)}</span>
              <span>Emitido: {fmtFecha(hoyISO())}</span>
            </div>
          </header>

          <div className="cuadro-resumen">
            <div><small>Clientes</small><strong>{totales.clientes}</strong></div>
            <div><small>Pedidos</small><strong>{totales.pedidos}</strong></div>
            <div><small>Total vendido</small><strong>{money(totales.total)}</strong></div>
            <div><small>Pagado</small><strong>{money(totales.pagado)}</strong></div>
            <div className="destacado"><small>Pago pendiente</small><strong>{money(totales.por_cobrar)}</strong></div>
          </div>

          <table className="doc-tabla cuadro-tabla">
            <thead>
              <tr>
                <th style={{ width: '20%' }}>Cliente</th>
                <th>Productos pedidos</th>
                <th className="num" style={{ width: '12%' }}>Total</th>
                <th className="num" style={{ width: '12%' }}>Pagado</th>
                <th className="num" style={{ width: '13%' }}>Debe pagar</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.cliente_id} className={`cuadro-fila-${c.estado_pago}`}>
                  <td>
                    <strong>{c.cliente}</strong>
                    {c.telefono && <div className="cuadro-sub">{c.telefono}</div>}
                    {c.repartidores?.length > 0 && <div className="cuadro-sub">Repartidor: <strong>{c.repartidores.join(', ')}</strong></div>}
                    <div className="cuadro-sub">
                      {c.cantidad_pedidos} pedido{c.cantidad_pedidos === 1 ? '' : 's'} ·{' '}
                      <span className={`label ${ESTADO_PAGO_CLASE[c.estado_pago] || ''}`}>
                        {ESTADO_PAGO_LABEL[c.estado_pago] || c.estado_pago}
                      </span>
                    </div>
                  </td>
                  <td>
                    {c.productos.length ? c.productos.map((p) => (
                      <div key={p.producto_id} className="cuadro-producto">
                        <span><strong>{p.cantidad}</strong> × {p.producto}</span>
                        <span className="num">{money(p.subtotal)}</span>
                      </div>
                    )) : <span className="muted">Sin productos registrados</span>}
                  </td>
                  <td className="num">{money(c.total)}</td>
                  <td className="num">{money(c.pagado)}</td>
                  <td className="num"><strong>{money(c.saldo)}</strong></td>
                </tr>
              ))}
              {!clientes.length && (
                <tr><td colSpan="5" className="text-center">No hubo pedidos el {fmtFecha(data.fecha)}.</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan="2" className="num">TOTAL DEL DÍA ({totales.clientes} cliente{totales.clientes === 1 ? '' : 's'})</th>
                <th className="num">{money(totales.total)}</th>
                <th className="num">{money(totales.pagado)}</th>
                <th className="num">{money(totales.por_cobrar)}</th>
              </tr>
            </tfoot>
          </table>

          <footer className="doc-footer">Panadería Pivalsan · Cuadro de autoventa del {fmtFecha(data.fecha)}</footer>
        </article>
      )}
    </>
  );
}
