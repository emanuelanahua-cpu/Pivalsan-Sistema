import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha as fmtFecha, hoyISO, rangoSemana, rangoMes, ESTADO_PAGO_CLASE, ESTADO_PAGO_LABEL } from '../lib/format.js';
import Stat from '../components/Stat.jsx';

export default function Caja() {
  const [tab, setTab] = useState('dia');

  // ---- Caja del día ----
  const [fecha, setFecha] = useState(hoyISO());
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    if (tab !== 'dia') return;
    setError('');
    api.get(`/caja/resumen?fecha=${fecha}`)
      .then(setResumen)
      .catch((e) => setError(e.message));
  }, [fecha, tab]);

  const cerrarCaja = async () => {
    if (!resumen) return;
    try {
      await api.post('/caja/cerrar', {
        fecha, usuario_id: 1,
        total_vendido: resumen.total_vendido,
        total_cobrado: resumen.total_cobrado,
        total_pendiente: resumen.total_pendiente,
      });
      setOk('Cierre de caja guardado');
    } catch (e) { setError(e.message); }
  };

  // ---- Cierres semanal / mensual ----
  const [fechaSemana, setFechaSemana] = useState(hoyISO());
  const [fechaMes, setFechaMes] = useState(hoyISO().slice(0, 7));
  const [cierre, setCierre] = useState(null);
  const [errorCierre, setErrorCierre] = useState('');
  const [cargandoCierre, setCargandoCierre] = useState(false);

  const cargarCierre = async (tipo, refFecha) => {
    setErrorCierre('');
    setCargandoCierre(true);
    try {
      const r = tipo === 'semanal'
        ? await api.get(`/caja/cierre?periodo=semanal&fecha=${refFecha}`)
        : await api.get(`/caja/cierre?periodo=mensual&fecha=${refFecha}-01`);
      setCierre(r);
    } catch (e) {
      setErrorCierre(e.message);
    } finally {
      setCargandoCierre(false);
    }
  };

  useEffect(() => {
    if (tab === 'semanal') cargarCierre('semanal', fechaSemana);
    if (tab === 'mensual') cargarCierre('mensual', fechaMes);
  }, [tab, fechaSemana, fechaMes]);

  const rangoActual = tab === 'semanal' ? rangoSemana(fechaSemana) : rangoMes(`${fechaMes}-01`);

  return (
    <>
      <div className="page-header"><h1>Caja y cierres</h1></div>

      <div className="caja-tabs hidden-print" role="tablist" aria-label="Tipo de cierre">
        <button type="button" role="tab" aria-selected={tab === 'dia'} className={tab === 'dia' ? 'is-active' : ''} onClick={() => { setTab('dia'); setOk(''); setError(''); }}>Caja del día</button>
        <button type="button" role="tab" aria-selected={tab === 'semanal'} className={tab === 'semanal' ? 'is-active' : ''} onClick={() => setTab('semanal')}>Cierre semanal</button>
        <button type="button" role="tab" aria-selected={tab === 'mensual'} className={tab === 'mensual' ? 'is-active' : ''} onClick={() => setTab('mensual')}>Cierre mensual</button>
      </div>

      {tab === 'dia' && (
        <>
          <form className="form-inline hidden-print" onSubmit={(e) => e.preventDefault()}>
            <div className="form-group">
              <label>Fecha&nbsp;</label>
              <input type="date" className="form-control" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
          </form>
          <div className="vspacer-lg"></div>
          {error && <div className="alert alert-danger">{error}</div>}
          {ok && <div className="alert alert-success">{ok}</div>}
          {resumen && (
            <>
              <div className="row">
                <Stat label="Vendido" value={money(resumen.total_vendido)} tipo="info" />
                <Stat label="Cobrado" value={money(resumen.total_cobrado)} tipo="success" />
                <Stat label="Pendiente" value={money(resumen.total_pendiente)} tipo="warning" />
              </div>
              <h3>Pedidos aún no pagados por completo</h3>
              <table className="table table-striped table-bordered table-hover">
                <thead>
                  <tr className="active">
                    <th>Pedido</th><th>Cliente</th><th className="num">Total</th><th className="num">Pagado</th><th className="num">Saldo</th><th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.pedidos_pendientes.map((p) => (
                    <tr key={p.pedido_id}>
                      <td>{p.pedido_id}</td><td>{p.cliente}</td>
                      <td className="num">{money(p.total)}</td><td className="num">{money(p.total_pagado)}</td><td className="num">{money(p.saldo)}</td>
                      <td><span className={`label ${ESTADO_PAGO_CLASE[p.estado_pago]}`}>{ESTADO_PAGO_LABEL[p.estado_pago]}</span></td>
                    </tr>
                  ))}
                  {!resumen.pedidos_pendientes.length && <tr><td colSpan="6" className="text-center">Todo cobrado.</td></tr>}
                </tbody>
              </table>
              <button type="button" className="btn btn-success btn-lg hidden-print" onClick={cerrarCaja}>
                <i className="glyphicon glyphicon-ok"></i> Cerrar caja del día
              </button>
            </>
          )}
        </>
      )}

      {(tab === 'semanal' || tab === 'mensual') && (
        <>
          <div className="form-inline hidden-print">
            {tab === 'semanal' ? (
              <div className="form-group">
                <label>Cualquier fecha de la semana&nbsp;</label>
                <input type="date" className="form-control" value={fechaSemana} onChange={(e) => setFechaSemana(e.target.value)} />
                <span className="rango-etiqueta">{fmtFecha(rangoActual.desde)} al {fmtFecha(rangoActual.hasta)} (lunes a domingo)</span>
              </div>
            ) : (
              <div className="form-group">
                <label>Mes&nbsp;</label>
                <input type="month" className="form-control" value={fechaMes} onChange={(e) => setFechaMes(e.target.value)} />
                <span className="rango-etiqueta">{fmtFecha(rangoActual.desde)} al {fmtFecha(rangoActual.hasta)}</span>
              </div>
            )}
            <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={!cierre}>
              <i className="glyphicon glyphicon-print"></i> Imprimir cierre
            </button>
          </div>
          <div className="vspacer-lg"></div>
          {errorCierre && <div className="alert alert-danger">{errorCierre}</div>}
          {cargandoCierre && <p>Cargando cierre…</p>}
          {cierre && (
            <div className="cierre-doc">
              <header className="doc-header cierre-cabecera">
                <div>
                  <h1>Panadería Pivalsan</h1>
                  <p>Cierre {cierre.periodo === 'semanal' ? 'semanal' : 'mensual'} de caja</p>
                </div>
                <div className="doc-header-right">
                  <strong>Del {fmtFecha(cierre.desde)} al {fmtFecha(cierre.hasta)}</strong>
                  <span>Emitido: {fmtFecha(cierre.generado)}</span>
                  <span>Ganancia = vendido − pagos a trabajadores</span>
                </div>
              </header>

              <div className="cierre-stats">
                <div className="cierre-stat stat-info"><small>Subtotal vendido</small><strong>{money(cierre.subtotal_vendido)}</strong><span>Pedidos {money(cierre.ventas_pedidos)} · Carros {money(cierre.ventas_carros)}</span></div>
                <div className="cierre-stat stat-success"><small>Total cobrado</small><strong>{money(cierre.total_cobrado)}</strong><span>Pagos recibidos en el periodo</span></div>
                <div className="cierre-stat stat-warning"><small>Pagos a trabajadores</small><strong>{money(cierre.total_pagos_trabajadores)}</strong><span>{cierre.pagos_trabajadores.length} pago(s)</span></div>
                <div className="cierre-stat stat-danger"><small>Ganancia</small><strong>{money(cierre.ganancia)}</strong><span>Vendido − pagos a trabajadores</span></div>
                <div className="cierre-stat"><small>Por cobrar</small><strong>{money(cierre.total_por_cobrar)}</strong><span>{cierre.morosos.length} deuda(s) pendiente(s)</span></div>
              </div>

              <h3>Subtotal de todo lo vendido</h3>
              <table className="table table-bordered table-striped cierre-tabla">
                <thead>
                  <tr className="active"><th>Producto</th><th className="num">Cantidad vendida</th><th className="num">Subtotal</th></tr>
                </thead>
                <tbody>
                  {cierre.productos_vendidos.map((p) => (
                    <tr key={p.producto_id}><td>{p.producto}</td><td className="num">{p.cantidad}</td><td className="num">{money(p.subtotal)}</td></tr>
                  ))}
                  {!cierre.productos_vendidos.length && <tr><td colSpan="3" className="text-center">No hay productos vendidos en el periodo.</td></tr>}
                </tbody>
                <tfoot>
                  <tr><th colSpan="2" className="num">Subtotal vendido (pedidos + carros)</th><th className="num">{money(cierre.subtotal_vendido)}</th></tr>
                </tfoot>
              </table>

              <div className="cierre-dos-columnas">
                <div>
                  <h3>Ventas por pedidos</h3>
                  <table className="table table-bordered table-striped cierre-tabla">
                    <thead><tr className="active"><th>Fecha</th><th>Pedido</th><th>Cliente</th><th className="num">Total</th><th>Pago</th></tr></thead>
                    <tbody>
                      {cierre.pedidos.map((p) => (
                        <tr key={p.pedido_id}>
                          <td>{fmtFecha(p.fecha)}</td><td>#{p.pedido_id}</td><td>{p.cliente}</td>
                          <td className="num">{money(p.total)}</td>
                          <td>{ESTADO_PAGO_LABEL[p.estado_pago] || p.estado_pago}</td>
                        </tr>
                      ))}
                      {!cierre.pedidos.length && <tr><td colSpan="5" className="text-center">Sin pedidos en el periodo.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div>
                  <h3>Ventas por carro</h3>
                  <table className="table table-bordered table-striped cierre-tabla">
                    <thead><tr className="active"><th>Fecha</th><th>Carro / Repartidor</th><th className="num">Unid.</th><th className="num">Vendido</th><th>Pago</th></tr></thead>
                    <tbody>
                      {cierre.carros.map((c) => (
                        <tr key={c.id}>
                          <td>{fmtFecha(c.fecha)}</td>
                          <td>{c.carro} · {c.repartidor}</td>
                          <td className="num">{c.unidades_vendidas}</td>
                          <td className="num">{money(c.monto_vendido)}</td>
                          <td>{c.pagado ? `Pagado ${fmtFecha(c.pagado_en)}` : `Debe ${fmtFecha(c.fecha_pago)}`}</td>
                        </tr>
                      ))}
                      {!cierre.carros.length && <tr><td colSpan="5" className="text-center">Sin cargas retornadas en el periodo.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              <h3>Quiénes no han pagado</h3>
              <table className="table table-bordered table-striped cierre-tabla">
                <thead>
                  <tr className="active"><th>Referencia</th><th>Cliente / Repartidor</th><th>Fecha</th><th className="num">Total</th><th className="num">Pagado</th><th className="num">Saldo</th></tr>
                </thead>
                <tbody>
                  {cierre.morosos.map((m, i) => (
                    <tr key={i}>
                      <td>{m.referencia}</td><td>{m.cliente}</td><td>{fmtFecha(m.fecha)}</td>
                      <td className="num">{money(m.total)}</td><td className="num">{money(m.pagado)}</td><td className="num"><strong>{money(m.saldo)}</strong></td>
                    </tr>
                  ))}
                  {!cierre.morosos.length && <tr><td colSpan="6" className="text-center">Nadie tiene deudas pendientes.</td></tr>}
                </tbody>
                <tfoot><tr><th colSpan="5" className="num">Total por cobrar</th><th className="num">{money(cierre.total_por_cobrar)}</th></tr></tfoot>
              </table>

              <h3>Pagos a trabajadores</h3>
              <table className="table table-bordered table-striped cierre-tabla">
                <thead>
                  <tr className="active"><th>Fecha</th><th>Trabajador</th><th>Función</th><th>Descripción</th><th className="num">Monto</th></tr>
                </thead>
                <tbody>
                  {cierre.pagos_trabajadores.map((p) => (
                    <tr key={p.id}>
                      <td>{fmtFecha(p.fecha)}</td><td>{p.nombre}</td><td>{p.funcion}</td><td>{p.descripcion || '—'}</td><td className="num">{money(p.monto)}</td>
                    </tr>
                  ))}
                  {!cierre.pagos_trabajadores.length && <tr><td colSpan="5" className="text-center">Sin pagos a trabajadores en el periodo.</td></tr>}
                </tbody>
                <tfoot><tr><th colSpan="4" className="num">Total pagado a trabajadores</th><th className="num">{money(cierre.total_pagos_trabajadores)}</th></tr></tfoot>
              </table>

              <div className="cierre-resultado">
                <div><span>Subtotal vendido</span><strong>{money(cierre.subtotal_vendido)}</strong></div>
                <div className="menos"><span>− Pagos a trabajadores</span><strong>{money(cierre.total_pagos_trabajadores)}</strong></div>
                <div className="igual"><span>= Ganancia del periodo</span><strong>{money(cierre.ganancia)}</strong></div>
              </div>

              <footer className="doc-footer">Panadería Pivalsan · Cierre generado el {fmtFecha(cierre.generado)}</footer>
            </div>
          )}
        </>
      )}
    </>
  );
}
