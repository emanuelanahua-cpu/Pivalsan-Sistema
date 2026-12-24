import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, ESTADO_PAGO_CLASE, ESTADO_PAGO_LABEL } from '../lib/format.js';
import BuscadorSelect from '../components/BuscadorSelect.jsx';

export default function Pedidos() {
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [repartidores, setRepartidores] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [clienteId, setClienteId] = useState('');
  const [repartidorId, setRepartidorId] = useState('');
  const [items, setItems] = useState([{ producto_id: '', cantidad: 1 }]);
  const [error, setError] = useState('');

  const cargarTodo = async () => {
    const [c, p, ped, rep] = await Promise.all([
      api.get('/clientes'), api.get('/productos'), api.get('/pedidos'), api.get('/trabajadores/repartidores'),
    ]);
    setClientes(c); setProductos(p); setPedidos(ped); setRepartidores(rep);
  };
  useEffect(() => { cargarTodo(); }, []);

  const actualizarItem = (idx, campo, valor) =>
    setItems(items.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it)));

  const crearPedido = async (e) => {
    e.preventDefault();
    setError('');
    if (!clienteId) { setError('Selecciona un cliente.'); return; }
    if (!repartidorId) { setError('Selecciona el repartidor responsable.'); return; }
    const itemsValidos = items.filter((i) => i.producto_id);
    if (!itemsValidos.length) { setError('Agrega al menos un producto.'); return; }
    if (itemsValidos.some((i) => !(Number(i.cantidad) > 0))) { setError('La cantidad debe ser mayor a 0.'); return; }
    try {
      await api.post('/pedidos', {
        cliente_id: Number(clienteId),
        usuario_id: 1,
        repartidor_id: Number(repartidorId),
        items: itemsValidos.map((i) => ({ producto_id: Number(i.producto_id), cantidad: Number(i.cantidad) })),
      });
      setClienteId('');
      setRepartidorId('');
      setItems([{ producto_id: '', cantidad: 1 }]);
      cargarTodo();
    } catch (err) { setError(err.message); }
  };

  return (
    <>
      <div className="page-header"><h1>Pedidos</h1></div>
      <div className="panel panel-default panel-buscador">
        <div className="panel-heading"><h3 className="panel-title">Nuevo pedido</h3></div>
        <div className="panel-body">
          <form className="form-horizontal" onSubmit={crearPedido}>
            <div className="form-group">
              <label className="col-sm-2 control-label">Cliente</label>
              <div className="col-sm-6">
                <BuscadorSelect
                  options={clientes.map((c) => ({ value: c.id, label: c.nombre }))}
                  value={clienteId}
                  onChange={setClienteId}
                  placeholder="-- Buscar cliente --"
                  ariaLabel="Buscar cliente"
                  emptyMessage="No se encontraron clientes"
                  clearLabel="Quitar cliente seleccionado"
                />
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-2 control-label">Repartidor</label>
              <div className="col-sm-6">
                <select
                  className="form-control"
                  value={repartidorId}
                  onChange={(e) => setRepartidorId(e.target.value)}
                  aria-label="Repartidor responsable"
                  required
                >
                  <option value="">-- ¿Quién es el repartidor responsable? --</option>
                  {repartidores.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </select>
                {!repartidores.length && <p className="ayuda-campo">No hay repartidores activos. Regístralos en <strong>Trabajadores</strong> con su clave de acceso.</p>}
              </div>
            </div>
            {items.map((item, idx) => (
              <div className="form-group" key={idx}>
                <label className="col-sm-2 control-label">{idx === 0 ? 'Productos' : ''}</label>
                <div className="col-sm-6">
                  <BuscadorSelect
                    options={productos.map((p) => ({ value: p.id, label: p.nombre }))}
                    value={item.producto_id}
                    onChange={(valor) => actualizarItem(idx, 'producto_id', valor)}
                    placeholder="-- Buscar producto --"
                    ariaLabel="Buscar producto"
                    emptyMessage="No se encontraron productos"
                    clearLabel="Quitar producto seleccionado"
                  />
                </div>
                <div className="col-sm-2">
                  <input type="number" min="1" className="form-control" title="Cantidad" value={item.cantidad} onChange={(e) => actualizarItem(idx, 'cantidad', e.target.value)} />
                </div>
              </div>
            ))}
            <div className="form-group">
              <div className="col-sm-offset-2 col-sm-8">
                <button type="button" className="btn btn-default" onClick={() => setItems([...items, { producto_id: '', cantidad: 1 }])}>
                  <i className="glyphicon glyphicon-plus"></i> Agregar producto
                </button>{' '}
                <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-ok"></i> Crear pedido</button>
              </div>
            </div>
          </form>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      <table className="table table-striped table-bordered table-hover">
        <thead><tr className="active"><th>#</th><th>Cliente</th><th>Repartidor responsable</th><th className="num">Total</th><th className="num">Pagado</th><th className="num">Saldo</th><th>Estado pago</th></tr></thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.pedido_id}>
              <td>{p.pedido_id}</td><td>{p.cliente}</td><td>{p.repartidor || 'Sin asignar'}</td>
              <td className="num">{money(p.total)}</td><td className="num">{money(p.total_pagado)}</td><td className="num">{money(p.saldo)}</td>
              <td><span className={`label ${ESTADO_PAGO_CLASE[p.estado_pago]}`}>{ESTADO_PAGO_LABEL[p.estado_pago]}</span></td>
            </tr>
          ))}
          {!pedidos.length && <tr><td colSpan="7" className="text-center">No hay pedidos.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
