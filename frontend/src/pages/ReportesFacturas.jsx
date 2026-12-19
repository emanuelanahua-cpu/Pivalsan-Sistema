import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, MESES, ESTADO_LABEL, ESTADO_FACTURA_CLASE } from '../lib/format.js';
import Stat from '../components/Stat.jsx';

const REPORTES = [
  { tipo: 'vencidas', label: 'Vencidas', clase: 'btn-warning' },
  { tipo: 'del-mes', label: 'Por cobrar este mes', clase: 'btn-info' },
  { tipo: 'proximas', label: 'Próximas (mes siguiente)', clase: 'btn-info' },
  { tipo: 'del-mes-y-proximas', label: 'Este mes y próximas', clase: 'btn-info' },
];

// Reportes de facturación
export default function ReportesFacturas({ params = {} }) {
  const [clientes, setClientes] = useState([]);
  const [anios, setAnios] = useState([]);
  const [clienteId, setClienteId] = useState('');
  const [anio, setAnio] = useState('');
  const [res, setRes] = useState(null); // { modo: 'lista'|'cliente'|'anio', ... }
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/clientes'), api.get('/facturas/reportes/anios')])
      .then(([c, a]) => { setClientes(c); setAnios(a); })
      .catch((e) => setError(e.message));
    if (params.reporte) verLista(params.reporte);
  }, []);

  const correr = async (fn) => {
    setError('');
    try { setRes(await fn()); } catch (e) { setError(e.message); }
  };

  const verLista = (tipo) => correr(async () => ({ modo: 'lista', ...(await api.get(`/facturas/reportes/${tipo}`)) }));
  const verCliente = (id) => id && correr(async () => ({ modo: 'cliente', ...(await api.get(`/facturas/reportes/por-cliente/${id}`)) }));
  const verAnio = (a) => a && correr(async () => ({ modo: 'anio', ...(await api.get(`/facturas/reportes/por-anio/${a}`)) }));

  return (
    <>
      <div className="page-header"><h1>Reportes de facturas</h1></div>

      <div className="panel panel-info">
        <div className="panel-body">
          {REPORTES.map((r) => (
            <span key={r.tipo}>
              <button type="button" className={`btn ${r.clase}`} onClick={() => verLista(r.tipo)}>{r.label}</button>{' '}
            </span>
          ))}
          <div className="vspacer-lg"></div>
          <form className="form-inline" onSubmit={(e) => e.preventDefault()}>
            <div className="form-group">
              <select className="form-control" value={clienteId} onChange={(e) => { setClienteId(e.target.value); verCliente(e.target.value); }}>
                <option value="">-- Por cliente --</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>{' '}
            <div className="form-group">
              <select className="form-control" value={anio} onChange={(e) => { setAnio(e.target.value); verAnio(e.target.value); }}>
                <option value="">-- Por año --</option>
                {anios.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </form>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {res?.modo === 'lista' && (
        <>
          <h3>{res.titulo}</h3>
          {res.filas.length ? (
            <table className="table table-striped table-bordered table-hover">
              <thead><tr className="active"><th>Código</th><th>Cliente</th><th>Vence</th><th className="num">Total</th></tr></thead>
              <tbody>
                {res.filas.map((f) => (
                  <tr key={f.id}><td>{f.codigo}</td><td>{f.cliente}</td><td>{fecha(f.fecha_vencimiento)}</td><td className="num">{money(f.total)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr className="active"><th colSpan="3" className="num">{res.filas.length} facturas — Total</th><th className="num">{money(res.total)}</th></tr></tfoot>
            </table>
          ) : <div className="alert alert-info">No hay facturas en este reporte.</div>}
        </>
      )}

      {res?.modo === 'cliente' && (
        <>
          <h3>Facturas de {res.cliente}</h3>
          <div className="row">
            <Stat col="col-sm-2" label="Pagado" value={money(res.totales.pagado)} tipo="success" />
            <Stat col="col-sm-2" label="Vencido" value={money(res.totales.vencido)} tipo="danger" />
            <Stat col="col-sm-3" label="Por cobrar este mes" value={money(res.totales.del_mes)} tipo="warning" />
            <Stat col="col-sm-3" label="Próximo mes" value={money(res.totales.proximo)} />
            <Stat col="col-sm-2" label="Anulado" value={money(res.totales.anulado)} tipo="default" />
          </div>
          <table className="table table-striped table-bordered table-hover">
            <thead><tr className="active"><th>Código</th><th>Vence</th><th>Estado</th><th className="num">Total</th></tr></thead>
            <tbody>
              {res.filas.map((f) => (
                <tr key={f.id}><td>{f.codigo}</td><td>{fecha(f.fecha_vencimiento)}</td>
                  <td><span className={`label ${ESTADO_FACTURA_CLASE[f.estado]}`}>{ESTADO_LABEL[f.estado]}</span></td>
                  <td className="num">{money(f.total)}</td></tr>
              ))}
              {!res.filas.length && <tr><td colSpan="4" className="text-center">Este cliente no tiene facturas.</td></tr>}
            </tbody>
          </table>
        </>
      )}

      {res?.modo === 'anio' && (
        <>
          <h3>Cobrado vs. pendiente — {res.anio}</h3>
          <table className="table table-striped table-bordered table-hover">
            <thead><tr className="active"><th>Mes</th><th className="num">Pagado</th><th className="num">Pendiente</th></tr></thead>
            <tbody>
              {MESES.map((m, i) => (
                <tr key={m}><td>{m}</td><td className="num">{money(res.pagado[i])}</td><td className="num">{money(res.pendiente[i])}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="active"><th>Total</th>
                <th className="num">{money(res.pagado.reduce((a, b) => a + b, 0))}</th>
                <th className="num">{money(res.pendiente.reduce((a, b) => a + b, 0))}</th></tr>
            </tfoot>
          </table>
        </>
      )}
    </>
  );
}
