import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, ESTADO_PAGO_CLASE, ESTADO_PAGO_LABEL } from '../lib/format.js';
import Stat from '../components/Stat.jsx';

const hoy = () => new Date().toLocaleDateString('en-CA');

export default function Caja() {
  const [fecha, setFecha] = useState(hoy());
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const cargar = async () => {
    setError('');
    try { setResumen(await api.get(`/caja/resumen?fecha=${fecha}`)); } catch (e) { setError(e.message); }
  };
  useEffect(() => { cargar(); }, [fecha]);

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

  return (
    <>
      <div className="page-header"><h1>Cuadre del día</h1></div>
      <form className="form-inline" onSubmit={(e) => e.preventDefault()}>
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
          <button type="button" className="btn btn-success btn-lg" onClick={cerrarCaja}>
            <i className="glyphicon glyphicon-ok"></i> Cerrar caja del día
          </button>
        </>
      )}
    </>
  );
}
