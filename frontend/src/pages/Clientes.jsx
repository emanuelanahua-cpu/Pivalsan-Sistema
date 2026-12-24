import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha as fmtFecha, hoyISO, ESTADO_PAGO_CLASE, ESTADO_PAGO_LABEL } from '../lib/format.js';
import Stat from '../components/Stat.jsx';

const ESTADOS = {
  reservado: 'Reservado',
  en_preparacion: 'En preparación',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export default function Clientes({ go }) {
  const [clientes, setClientes] = useState([]);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState('');

  const [seleccionado, setSeleccionado] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState('');

  const cargar = async () => setClientes(await api.get('/clientes'));
  useEffect(() => { cargar().catch((e) => setError(e.message)); }, []);

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/clientes', { nombre, telefono });
      setNombre(''); setTelefono('');
      cargar();
    } catch (err) { setError(err.message); }
  };

  const verHistorial = async (cliente) => {
    setSeleccionado(cliente);
    setDetalle(null);
    setErrorDetalle('');
    setCargandoDetalle(true);
    try {
      setDetalle(await api.get(`/clientes/${cliente.id}/historial`));
    } catch (e) {
      setErrorDetalle(e.message);
    } finally {
      setCargandoDetalle(false);
    }
  };

  const volver = () => {
    setSeleccionado(null);
    setDetalle(null);
    setErrorDetalle('');
  };

  if (seleccionado) {
    const pedidos = detalle?.pedidos || [];
    const resumen = detalle?.resumen;
    const lineasTabla = [];
    for (const p of pedidos) {
      if (p.items?.length) {
        p.items.forEach((it, idx) => {
          lineasTabla.push({
            fecha: p.fecha_pedido,
            pedido: p.pedido_id,
            estado: ESTADOS[p.estado] || p.estado,
            producto: it.producto,
            cantidad: it.cantidad,
            precio: it.precio_unitario,
            subtotal: it.subtotal,
            totalPedido: idx === 0 ? p.total : null,
            clienteEstado: idx === 0 ? (ESTADO_PAGO_LABEL[p.estado_pago] || p.estado_pago) : '',
          });
        });
      } else {
        lineasTabla.push({
          fecha: p.fecha_pedido, pedido: p.pedido_id, estado: ESTADOS[p.estado] || p.estado,
          producto: 'Sin productos registrados', cantidad: '', precio: '', subtotal: '',
          totalPedido: p.total, clienteEstado: ESTADO_PAGO_LABEL[p.estado_pago] || p.estado_pago,
        });
      }
    }

    return (
      <>
        <div className="hidden-print">
          <div className="page-header page-header-flex">
            <div>
              <button type="button" className="btn btn-default btn-sm" onClick={volver}>
                <i className="glyphicon glyphicon-chevron-left"></i> Volver a clientes
              </button>
              <h1>{seleccionado.nombre}</h1>
              {seleccionado.telefono && <p className="subtitulo">{seleccionado.telefono}</p>}
            </div>
            <div className="acciones-header">
              <button type="button" className="btn btn-success" onClick={() => go('facturas', { clienteId: seleccionado.id, fecha: hoyISO() })}>
                <i className="glyphicon glyphicon-file"></i> Generar factura
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <i className="glyphicon glyphicon-print"></i> Imprimir tabla A4
              </button>
            </div>
          </div>

          {errorDetalle && <div className="alert alert-danger">{errorDetalle}</div>}
          {cargandoDetalle && <p>Cargando historial…</p>}

          {detalle && (
            <>
              <div className="row">
                <Stat col="col-sm-3" label="Pedidos" value={resumen.pedidos} />
                <Stat col="col-sm-3" label="Total vendido" value={money(resumen.total_vendido)} tipo="info" />
                <Stat col="col-sm-3" label="Pagado" value={money(resumen.total_pagado)} tipo="success" />
                <Stat col="col-sm-3" label="Saldo pendiente" value={money(resumen.saldo_pendiente)} tipo="warning" />
              </div>

              <h3>Historial de pedidos y ventas</h3>
              <div className="tabla-scroll">
                <table className="table table-striped table-bordered table-hover">
                  <thead>
                    <tr className="active">
                      <th>Fecha</th><th>Pedido</th><th>Productos</th><th className="num">Total</th>
                      <th className="num">Pagado</th><th className="num">Saldo</th><th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedidos.map((p) => (
                      <tr key={p.pedido_id}>
                        <td>{fmtFecha(p.fecha_pedido)}{p.hora_pedido ? ` ${p.hora_pedido}` : ''}</td>
                        <td>#{p.pedido_id}</td>
                        <td>
                          {p.items?.length
                            ? p.items.map((it, i) => (
                              <div key={i} className="linea-producto">
                                {it.producto} <strong>×{it.cantidad}</strong> — {money(it.subtotal)}
                              </div>
                            ))
                            : <span className="muted">Sin productos</span>}
                        </td>
                        <td className="num">{money(p.total)}</td>
                        <td className="num">{money(p.total_pagado)}</td>
                        <td className="num">{Number(p.saldo) > 0.009 ? money(p.saldo) : '—'}</td>
                        <td>
                          <span className={`label ${ESTADO_PAGO_CLASE[p.estado_pago] || ''}`}>{ESTADO_PAGO_LABEL[p.estado_pago] || p.estado_pago}</span>
                          <div className="estado-pedido">{ESTADOS[p.estado] || p.estado}</div>
                        </td>
                      </tr>
                    ))}
                    {!pedidos.length && <tr><td colSpan="7" className="text-center">Este cliente todavía no tiene pedidos.</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Tabla A4 imprimible: cliente + productos pedidos en una sola tabla */}
        <article className="doc-a4 solo-impresion">
          <header className="doc-header">
            <div>
              <h1>Panadería Pivalsan</h1>
              <p>Tabla de pedidos y productos por cliente</p>
            </div>
            <div className="doc-header-right">
              <strong>{seleccionado.nombre}</strong>
              <span>Emitido: {fmtFecha(hoyISO())}</span>
              {resumen && <span>Total vendido: {money(resumen.total_vendido)}</span>}
            </div>
          </header>
          <table className="doc-tabla">
            <thead>
              <tr>
                <th>Cliente</th><th>Fecha</th><th>Pedido</th><th>Producto</th>
                <th className="num">Cant.</th><th className="num">P. unit.</th>
                <th className="num">Subtotal</th><th className="num">Total pedido</th><th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {lineasTabla.map((l, i) => (
                <tr key={i}>
                  <td>{seleccionado.nombre}</td>
                  <td>{fmtFecha(l.fecha)}</td>
                  <td>#{l.pedido}</td>
                  <td>{l.producto}</td>
                  <td className="num">{l.cantidad}</td>
                  <td className="num">{l.precio !== '' ? money(l.precio) : ''}</td>
                  <td className="num">{l.subtotal !== '' ? money(l.subtotal) : ''}</td>
                  <td className="num">{l.totalPedido != null ? money(l.totalPedido) : ''}</td>
                  <td>{l.estado}{l.clienteEstado ? ` · ${l.clienteEstado}` : ''}</td>
                </tr>
              ))}
              {!lineasTabla.length && <tr><td colSpan="9" className="text-center">Sin pedidos registrados.</td></tr>}
            </tbody>
            {resumen && (
              <tfoot>
                <tr>
                  <th colSpan="7" className="num">TOTAL VENDIDO</th>
                  <th className="num">{money(resumen.total_vendido)}</th>
                  <th></th>
                </tr>
                <tr>
                  <th colSpan="7" className="num">PAGADO / SALDO PENDIENTE</th>
                  <th className="num">{money(resumen.total_pagado)}</th>
                  <th>Saldo: {money(resumen.saldo_pendiente)}</th>
                </tr>
              </tfoot>
            )}
          </table>
          <footer className="doc-footer">Panadería Pivalsan · Hecho con dedicación</footer>
        </article>
      </>
    );
  }

  return (
    <>
      <div className="page-header"><h1>Clientes</h1></div>
      <div className="panel panel-default">
        <div className="panel-heading"><h3 className="panel-title">Nuevo cliente</h3></div>
        <div className="panel-body">
          <form className="form-inline" onSubmit={crear}>
            <div className="form-group"><input className="form-control" placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required /></div>{' '}
            <div className="form-group"><input className="form-control" placeholder="Teléfono" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></div>{' '}
            <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-plus"></i> Agregar</button>
          </form>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      <p className="ayuda-campo">Pulsa el nombre de un cliente para ver su historial de pedidos y ventas.</p>
      <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Lista de clientes">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Nombre</th><th>Teléfono</th><th className="acciones">Historial</th></tr></thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.id}>
                <td><button type="button" className="enlace-cliente" onClick={() => verHistorial(c)}>{c.nombre}</button></td>
                <td>{c.telefono}</td>
                <td className="acciones">
                  <button type="button" className="btn btn-info btn-xs" onClick={() => verHistorial(c)}>
                    <i className="glyphicon glyphicon-list-alt"></i> Ver ventas
                  </button>
                </td>
              </tr>
            ))}
            {!clientes.length && <tr><td colSpan="3" className="text-center">No hay clientes.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
