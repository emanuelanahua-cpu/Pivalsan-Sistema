import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, ESTADO_LABEL, ESTADO_FACTURA_CLASE } from '../lib/format.js';
import FacturaForm from '../components/FacturaForm.jsx';
import FacturaImprimible from '../components/FacturaImprimible.jsx';

export default function Facturas({ params = {} }) {
  // vista: { tipo: 'lista' } | { tipo: 'form', id } | { tipo: 'ver', id }
  const [vista, setVista] = useState(params.nuevo ? { tipo: 'form', id: null } : { tipo: 'lista' });
  const [facturas, setFacturas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [anios, setAnios] = useState([]);
  const [filtro, setFiltro] = useState({ estado: '', cliente_id: '', anio: '' });
  const [error, setError] = useState('');

  const cargar = async () => {
    const qs = new URLSearchParams(Object.entries(filtro).filter(([, v]) => v)).toString();
    setFacturas(await api.get(`/facturas${qs ? '?' + qs : ''}`));
  };

  useEffect(() => {
    Promise.all([api.get('/clientes'), api.get('/facturas/reportes/anios')])
      .then(([c, a]) => { setClientes(c); setAnios(a); })
      .catch((e) => setError(e.message));
  }, [vista.tipo]);

  useEffect(() => {
    if (vista.tipo === 'lista') cargar().catch((e) => setError(e.message));
  }, [filtro, vista.tipo]);

  const cambiarEstado = async (id, estado) => {
    try { await api.patch(`/facturas/${id}/estado`, { estado }); cargar(); } catch (e) { setError(e.message); }
  };

  const eliminar = async (f) => {
    if (!window.confirm(`¿Eliminar la factura ${f.codigo}? Esta acción no se puede deshacer.`)) return;
    try { await api.delete(`/facturas/${f.id}`); cargar(); } catch (e) { setError(e.message); }
  };

  if (vista.tipo === 'form') {
    return <FacturaForm id={vista.id} onGuardado={(id) => setVista({ tipo: 'ver', id })} onCancelar={() => setVista({ tipo: 'lista' })} />;
  }
  if (vista.tipo === 'ver') {
    return <FacturaImprimible id={vista.id} onVolver={() => setVista({ tipo: 'lista' })} />;
  }

  const setF = (k) => (e) => setFiltro({ ...filtro, [k]: e.target.value });

  return (
    <>
      <div className="page-header"><h1>Facturas</h1></div>

      <div className="panel panel-default">
        <div className="panel-body">
          <form className="form-inline" onSubmit={(e) => e.preventDefault()}>
            <button type="button" className="btn btn-success btn-lg" onClick={() => setVista({ tipo: 'form', id: null })}>
              <i className="glyphicon glyphicon-plus-sign"></i> Nueva factura
            </button>
            <span className="hspacer-lg"></span>
            <div className="form-group">
              <select className="form-control" value={filtro.estado} onChange={setF('estado')}>
                <option value="">Todos los estados</option>
                {Object.entries(ESTADO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>{' '}
            <div className="form-group">
              <select className="form-control" value={filtro.cliente_id} onChange={setF('cliente_id')}>
                <option value="">Todos los clientes</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>{' '}
            <div className="form-group">
              <select className="form-control" value={filtro.anio} onChange={setF('anio')}>
                <option value="">Todos los años</option>
                {anios.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </form>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="table-responsive">
        <table className="table table-striped table-bordered table-hover">
          <thead>
            <tr className="active">
              <th>Código</th><th>Cliente</th><th>Vence</th><th>Estado</th><th className="num">Total</th><th className="text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {facturas.map((f) => (
              <tr key={f.id}>
                <td>{f.codigo}</td>
                <td>{f.cliente}</td>
                <td>{fecha(f.fecha_vencimiento)}</td>
                <td><span className={`label ${ESTADO_FACTURA_CLASE[f.estado]}`}>{ESTADO_LABEL[f.estado]}</span></td>
                <td className="num">{money(f.total)}</td>
                <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                  <div className="btn-group">
                    <button type="button" className="btn btn-info btn-xs" title="Ver / Imprimir" onClick={() => setVista({ tipo: 'ver', id: f.id })}><i className="glyphicon glyphicon-print"></i> Ver</button>
                    <button type="button" className="btn btn-primary btn-xs" title="Editar" onClick={() => setVista({ tipo: 'form', id: f.id })}><i className="glyphicon glyphicon-pencil"></i> Editar</button>
                    {f.estado === 'pendiente' && <button type="button" className="btn btn-success btn-xs" title="Marcar pagada" onClick={() => cambiarEstado(f.id, 'pagada')}><i className="glyphicon glyphicon-ok"></i> Pagada</button>}
                    {f.estado !== 'anulada' && <button type="button" className="btn btn-warning btn-xs" title="Anular" onClick={() => cambiarEstado(f.id, 'anulada')}><i className="glyphicon glyphicon-ban-circle"></i> Anular</button>}
                    <button type="button" className="btn btn-danger btn-xs" title="Eliminar" onClick={() => eliminar(f)}><i className="glyphicon glyphicon-trash"></i></button>
                  </div>
                </td>
              </tr>
            ))}
            {!facturas.length && <tr><td colSpan="6" className="text-center">No hay facturas.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
