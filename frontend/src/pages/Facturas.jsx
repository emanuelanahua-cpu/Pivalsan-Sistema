import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, hoyISO, ESTADO_LABEL, ESTADO_FACTURA_CLASE } from '../lib/format.js';
import FacturaForm from '../components/FacturaForm.jsx';
import FacturaImprimible from '../components/FacturaImprimible.jsx';

export default function Facturas({ params = {} }) {
  // vista: { tipo: 'lista' } | { tipo: 'form', id, clienteId, fecha } | { tipo: 'ver', id }
  const [vista, setVista] = useState(() => {
    if (params.clienteId) {
      return { tipo: 'form', id: null, clienteId: params.clienteId, fecha: params.fecha || hoyISO() };
    }
    return params.nuevo ? { tipo: 'form', id: null, fecha: params.fecha || hoyISO() } : { tipo: 'lista' };
  });
  const [fechaDia, setFechaDia] = useState(hoyISO());
  const [ventas, setVentas] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [clienteManual, setClienteManual] = useState('');
  const [error, setError] = useState('');

  const cargarFacturas = async () => {
    try { setFacturas(await api.get('/facturas')); } catch (e) { setError(e.message); }
  };
  const cargarVentas = async (f) => {
    try {
      const r = await api.get(`/facturas/ventas-dia?fecha=${f}`);
      setVentas(r.clientes || []);
    } catch (e) { setError(e.message); }
  };

  useEffect(() => {
    api.get('/clientes').then(setClientes).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (vista.tipo === 'lista') {
      setError('');
      cargarVentas(fechaDia);
      cargarFacturas();
    }
  }, [vista.tipo, fechaDia]);

  const cambiarEstado = async (id, estado) => {
    try { await api.patch(`/facturas/${id}/estado`, { estado }); cargarFacturas(); } catch (e) { setError(e.message); }
  };

  const eliminar = async (f) => {
    if (!window.confirm(`¿Eliminar la factura ${f.codigo}? Esta acción no se puede deshacer.`)) return;
    try { await api.delete(`/facturas/${f.id}`); cargarFacturas(); } catch (e) { setError(e.message); }
  };

  if (vista.tipo === 'form') {
    return (
      <FacturaForm
        id={vista.id}
        clienteId={vista.clienteId}
        fecha={vista.fecha}
        onGuardado={(id) => setVista({ tipo: 'ver', id })}
        onCancelar={() => setVista({ tipo: 'lista' })}
      />
    );
  }
  if (vista.tipo === 'ver') {
    return <FacturaImprimible id={vista.id} onVolver={() => setVista({ tipo: 'lista' })} />;
  }

  const generar = (clienteId, f = fechaDia) => {
    if (!clienteId) { setError('Selecciona un cliente para generar la factura.'); return; }
    setVista({ tipo: 'form', id: null, clienteId: Number(clienteId), fecha: f });
  };

  return (
    <>
      <div className="page-header"><h1>Facturación</h1></div>

      <div className="panel panel-default">
        <div className="panel-heading panel-heading-flex">
          <h3 className="panel-title">Facturas del día</h3>
          <input type="date" className="form-control input-compacto" value={fechaDia} onChange={(e) => setFechaDia(e.target.value)} aria-label="Fecha de ventas" />
        </div>
        <div className="panel-body">
          <p className="ayuda-campo">Pulsa el nombre de un cliente para generar su factura con los productos pedidos ese día. Luego podrás aplicar o no descuento y guardarla para imprimir en A4.</p>
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="tabla-scroll">
            <table className="table table-striped table-bordered table-hover">
              <thead>
                <tr className="active"><th>Cliente</th><th>Teléfono</th><th className="num">Pedidos</th><th className="num">Unidades</th><th className="num">Total del día</th><th className="acciones">Factura</th></tr>
              </thead>
              <tbody>
                {ventas.map((v) => (
                  <tr key={v.cliente_id}>
                    <td><button type="button" className="enlace-cliente" onClick={() => generar(v.cliente_id)}>{v.cliente}</button></td>
                    <td>{v.telefono || '—'}</td>
                    <td className="num">{v.pedidos}</td>
                    <td className="num">{v.unidades}</td>
                    <td className="num">{money(v.total)}</td>
                    <td className="acciones">
                      <button type="button" className="btn btn-success btn-xs" onClick={() => generar(v.cliente_id)}>
                        <i className="glyphicon glyphicon-file"></i> Generar factura
                      </button>
                    </td>
                  </tr>
                ))}
                {!ventas.length && <tr><td colSpan="6" className="text-center">No hay ventas registradas para {fecha(fechaDia)}.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="form-inline">
            <div className="form-group">
              <select className="form-control" value={clienteManual} onChange={(e) => setClienteManual(e.target.value)} aria-label="Cliente para factura manual">
                <option value="">-- Otro cliente (factura manual) --</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>{' '}
            <button type="button" className="btn btn-primary" onClick={() => generar(clienteManual)}>
              <i className="glyphicon glyphicon-plus"></i> Nueva factura
            </button>
          </div>
        </div>
      </div>

      <h3>Facturas emitidas</h3>
      <div className="tabla-scroll">
        <table className="table table-striped table-bordered table-hover">
          <thead>
            <tr className="active">
              <th>Código</th><th>Cliente</th><th>Fecha</th><th>Estado</th><th className="num">Total</th><th className="text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {facturas.map((f) => (
              <tr key={f.id}>
                <td>{f.codigo}</td>
                <td><button type="button" className="enlace-cliente" onClick={() => setVista({ tipo: 'ver', id: f.id })}>{f.cliente}</button></td>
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
