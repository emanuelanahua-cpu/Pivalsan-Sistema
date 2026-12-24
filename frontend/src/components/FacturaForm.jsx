import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, calcular, ESTADO_LABEL, hoyISO } from '../lib/format.js';
import Stat from './Stat.jsx';

const LINEA_VACIA = { producto_id: '', cantidad: 1, precio_unitario: '' };
const DATOS_VACIOS = { contacto: '', cargo: '', direccion: '', ciudad: '', pais: '', email: '', sitio_web: '', comentarios: '' };

// Crear / editar factura. id = null -> nueva.
// Si viene clienteId/fecha, precarga los productos pedidos por el cliente ese día.
export default function FacturaForm({ id, clienteId: clienteInicial, fecha: fechaInicial, onGuardado, onCancelar }) {
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clienteId, setClienteId] = useState(clienteInicial ? String(clienteInicial) : '');
  const [fechaFactura, setFechaFactura] = useState(fechaInicial || hoyISO());
  const [codigo, setCodigo] = useState('');
  const [estado, setEstado] = useState('pendiente');
  const [aplicarDescuento, setAplicarDescuento] = useState(false);
  const [descuento, setDescuento] = useState('0');
  const [impuesto, setImpuesto] = useState(0);
  const [comentarios, setComentarios] = useState('');
  const [items, setItems] = useState([{ ...LINEA_VACIA }]);
  const [datos, setDatos] = useState(DATOS_VACIOS);
  const [msgDatos, setMsgDatos] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const productosConActuales = (lista, adicionales = []) => {
    const faltan = adicionales.filter((i) => !lista.some((x) => x.id === i.producto_id));
    return [...lista, ...faltan.map((i) => ({ id: i.producto_id, nombre: i.producto }))];
  };

  useEffect(() => {
    (async () => {
      const [c, p] = await Promise.all([api.get('/clientes'), api.get('/productos')]);
      setClientes(c);
      let prods = p;
      if (id) {
        const f = await api.get(`/facturas/${id}`);
        setClienteId(String(f.cliente_id));
        setFechaFactura(f.fecha_vencimiento);
        setCodigo(f.codigo || '');
        setEstado(f.estado);
        const desc = Number(f.descuento) || 0;
        setAplicarDescuento(desc !== 0);
        setDescuento(String(desc));
        setImpuesto(Number(f.impuesto) || 0);
        setComentarios(f.comentarios || '');
        setItems(f.items.map((i) => ({ producto_id: String(i.producto_id), cantidad: Number(i.cantidad), precio_unitario: Number(i.precio_unitario) })));
        setDatos({
          ...DATOS_VACIOS,
          contacto: f.contacto || '', cargo: f.cargo || '', direccion: f.direccion || '',
          ciudad: f.ciudad || '', pais: f.pais || '', email: f.email || '',
          sitio_web: f.sitio_web || '', comentarios: f.comentarios_cliente || '',
        });
        prods = productosConActuales(p, f.items);
      } else if (clienteInicial) {
        setCargando(true);
        const d = await api.get(`/facturas/cliente/${clienteInicial}/dia?fecha=${fechaInicial || hoyISO()}`);
        if (d.items?.length) {
          setItems(d.items.map((i) => ({ producto_id: String(i.producto_id), cantidad: Number(i.cantidad), precio_unitario: Number(i.precio_unitario) })));
          prods = productosConActuales(p, d.items);
        }
        if (d.datos_facturacion) {
          setDatos({ ...DATOS_VACIOS, ...Object.fromEntries(Object.entries(d.datos_facturacion).filter(([k, v]) => k in DATOS_VACIOS && v != null)) });
        }
        setCargando(false);
      }
      setProductos(prods);
    })().catch((e) => { setError(e.message); setCargando(false); });
  }, [id]);

  // Carga los datos de facturación del cliente elegido
  const cargarDatosCliente = async (cid) => {
    if (!cid) { setDatos(DATOS_VACIOS); return; }
    try {
      const d = await api.get(`/datos-cliente/${cid}`);
      setDatos({ ...DATOS_VACIOS, ...Object.fromEntries(Object.entries(d).filter(([k, v]) => k in DATOS_VACIOS && v != null)) });
    } catch { setDatos(DATOS_VACIOS); }
  };

  const cargarBorrador = async (cid, f) => {
    if (!cid) return;
    setCargando(true);
    setError('');
    try {
      const d = await api.get(`/facturas/cliente/${cid}/dia?fecha=${f}`);
      if (d.items?.length) {
        setItems(d.items.map((i) => ({ producto_id: String(i.producto_id), cantidad: Number(i.cantidad), precio_unitario: Number(i.precio_unitario) })));
        setProductos((prev) => productosConActuales(prev, d.items));
      } else {
        setItems([{ ...LINEA_VACIA }]);
      }
      if (d.datos_facturacion) {
        setDatos({ ...DATOS_VACIOS, ...Object.fromEntries(Object.entries(d.datos_facturacion).filter(([k, v]) => k in DATOS_VACIOS && v != null)) });
      } else {
        await cargarDatosCliente(cid);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const cambiarCliente = async (valor) => {
    setClienteId(valor);
    setMsgDatos('');
    if (id) {
      await cargarDatosCliente(valor);
    } else {
      await cargarBorrador(valor, fechaFactura);
    }
  };

  const cambiarFecha = async (valor) => {
    setFechaFactura(valor);
    if (!id && clienteId) await cargarBorrador(clienteId, valor);
  };

  const cambiarLinea = (idx, campo, valor) =>
    setItems((prev) => prev.map((l, i) => (i === idx ? { ...l, [campo]: valor } : l)));

  // Al elegir producto, sugiere el precio vigente a la fecha de la factura
  const elegirProducto = async (idx, productoId) => {
    cambiarLinea(idx, 'producto_id', productoId);
    if (!productoId) return;
    const prod = productos.find((p) => String(p.id) === String(productoId));
    if (prod && Number(prod.precio) > 0) {
      cambiarLinea(idx, 'precio_unitario', Number(prod.precio));
    }
    try {
      const { precio } = await api.get(`/facturas/precio?producto_id=${productoId}&fecha=${fechaFactura}`);
      cambiarLinea(idx, 'precio_unitario', precio);
    } catch (e) { if (!prod) setError(e.message); }
  };

  const guardarDatos = async () => {
    if (!clienteId) return;
    setMsgDatos('');
    try {
      await api.put(`/datos-cliente/${clienteId}`, datos);
      setMsgDatos('Datos del cliente guardados');
    } catch (e) { setError(e.message); }
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    if (!clienteId) return setError('Selecciona un cliente.');
    const lineas = items.filter((l) => l.producto_id);
    if (!lineas.length) return setError('Agrega al menos un producto');
    const desc = aplicarDescuento ? (Number(descuento) || 0) : 0;
    if (aplicarDescuento && (desc < 0 || desc > 100)) return setError('El descuento debe estar entre 0 y 100%.');
    const body = {
      codigo: codigo || undefined,
      cliente_id: Number(clienteId),
      estado,
      fecha_vencimiento: fechaFactura || hoyISO(),
      descuento: desc,
      impuesto: Number(impuesto) || 0,
      comentarios,
      items: lineas.map((l) => ({
        producto_id: Number(l.producto_id),
        cantidad: Number(l.cantidad),
        precio_unitario: l.precio_unitario === '' ? undefined : Number(l.precio_unitario),
      })),
    };
    try {
      const r = id ? await api.put(`/facturas/${id}`, body) : await api.post('/facturas', body);
      onGuardado(r.id);
    } catch (err) { setError(err.message); }
  };

  const descuentoEfectivo = aplicarDescuento ? Number(descuento) || 0 : 0;
  const t = calcular(items.filter((l) => l.producto_id), descuentoEfectivo, impuesto);
  const setD = (campo) => (e) => setDatos({ ...datos, [campo]: e.target.value });

  return (
    <>
      <div className="page-header"><h1>{id ? `Editar factura ${codigo}` : 'Nueva factura'}</h1></div>
      {cargando && <p>Cargando productos del día…</p>}

      <form className="form-horizontal" onSubmit={guardar}>
        <div className="panel panel-default">
          <div className="panel-heading"><h3 className="panel-title">Datos de la factura</h3></div>
          <div className="panel-body">
            <div className="form-group">
              <label className="col-sm-3 control-label">Cliente</label>
              <div className="col-sm-6">
                <select className="form-control" value={clienteId} onChange={(e) => cambiarCliente(e.target.value)} required>
                  <option value="">-- Cliente --</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-3 control-label">Código</label>
              <div className="col-sm-3">
                <input className="form-control" placeholder="(automático)" value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={20} />
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-3 control-label">Fecha de la factura</label>
              <div className="col-sm-3">
                <input type="date" className="form-control" value={fechaFactura} onChange={(e) => cambiarFecha(e.target.value)} required />
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-3 control-label">Estado</label>
              <div className="col-sm-3">
                <select className="form-control" value={estado} onChange={(e) => setEstado(e.target.value)}>
                  {Object.entries(ESTADO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>

        {clienteId && (
          <div className="panel panel-info">
            <div className="panel-heading"><h3 className="panel-title">Datos de facturación del cliente</h3></div>
            <div className="panel-body">
              {[['contacto', 'Contacto'], ['cargo', 'Cargo'], ['email', 'Email'], ['direccion', 'Dirección'], ['ciudad', 'Ciudad'], ['pais', 'País']].map(([k, label]) => (
                <div className="form-group" key={k}>
                  <label className="col-sm-3 control-label">{label}</label>
                  <div className="col-sm-6"><input className="form-control" value={datos[k]} onChange={setD(k)} /></div>
                </div>
              ))}
              <div className="form-group">
                <div className="col-sm-offset-3 col-sm-9">
                  <button type="button" className="btn btn-info" onClick={guardarDatos}><i className="glyphicon glyphicon-floppy-disk"></i> Guardar datos del cliente</button>
                  {msgDatos && <span className="text-success hspacer-lg">{msgDatos}</span>}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="panel panel-default">
          <div className="panel-heading"><h3 className="panel-title">Productos</h3></div>
          <div className="panel-body">
            <table className="table table-bordered table-hover">
              <thead>
                <tr className="active"><th>Producto</th><th style={{ width: 110 }}>Cantidad</th><th style={{ width: 140 }}>Precio unitario</th><th className="num" style={{ width: 120 }}>Importe</th><th style={{ width: 40 }}></th></tr>
              </thead>
              <tbody>
                {items.map((l, idx) => (
                  <tr key={idx}>
                    <td>
                      <select className="form-control" value={l.producto_id} onChange={(e) => elegirProducto(idx, e.target.value)}>
                        <option value="">-- Producto --</option>
                        {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      </select>
                    </td>
                    <td><input type="number" min="0.01" step="0.01" className="form-control" value={l.cantidad} onChange={(e) => cambiarLinea(idx, 'cantidad', e.target.value)} /></td>
                    <td><input type="number" min="0" step="0.01" className="form-control" placeholder="Precio" value={l.precio_unitario} onChange={(e) => cambiarLinea(idx, 'precio_unitario', e.target.value)} /></td>
                    <td className="num"><strong>{money((Number(l.precio_unitario) || 0) * (Number(l.cantidad) || 0))}</strong></td>
                    <td className="text-center">
                      {items.length > 1 && <button type="button" className="btn btn-danger btn-xs" title="Quitar línea" onClick={() => setItems(items.filter((_, i) => i !== idx))}><i className="glyphicon glyphicon-remove"></i></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="btn btn-default" onClick={() => setItems([...items, { ...LINEA_VACIA }])}>
              <i className="glyphicon glyphicon-plus"></i> Agregar línea
            </button>
          </div>
        </div>

        <div className="panel panel-default">
          <div className="panel-heading"><h3 className="panel-title">Descuento y datos de impresión</h3></div>
          <div className="panel-body">
            <div className="form-group">
              <label className="col-sm-3 control-label">¿Aplicar descuento?</label>
              <div className="col-sm-6">
                <label className="opcion-check"><input type="checkbox" checked={aplicarDescuento} onChange={(e) => setAplicarDescuento(e.target.checked)} /> Sí, aplicar descuento en esta factura</label>
              </div>
            </div>
            {aplicarDescuento && (
              <div className="form-group">
                <label className="col-sm-3 control-label">Descuento %</label>
                <div className="col-sm-2"><input type="number" min="0" max="100" step="0.01" className="form-control" value={descuento} onChange={(e) => setDescuento(e.target.value)} /></div>
              </div>
            )}
            {Number(impuesto) !== 0 && (
              <div className="form-group">
                <label className="col-sm-3 control-label">Impuesto %</label>
                <div className="col-sm-2"><input type="number" min="0" step="0.01" className="form-control" value={impuesto} onChange={(e) => setImpuesto(e.target.value)} /></div>
              </div>
            )}
            <div className="form-group">
              <label className="col-sm-3 control-label">Comentarios</label>
              <div className="col-sm-6"><textarea className="form-control" rows={2} value={comentarios} onChange={(e) => setComentarios(e.target.value)} /></div>
            </div>
          </div>
        </div>

        <div className="row">
          <Stat col="col-sm-3" label="Subtotal" value={money(t.subtotal)} />
          <Stat col="col-sm-3" label={`Descuento ${aplicarDescuento ? `(${descuento || 0}%)` : '(No aplicado)'}`} value={`-${money(t.montoDesc)}`} tipo="warning" />
          <Stat col="col-sm-3" label="Impuesto" value={money(t.montoImp)} />
          <Stat col="col-sm-3" label="Total" value={money(t.total)} tipo="success" />
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        <div className="vspacer-lg">
          <button type="submit" className="btn btn-success btn-lg" disabled={cargando}><i className="glyphicon glyphicon-ok"></i> Guardar factura</button>
          <span className="hspacer-lg"></span>
          <button type="button" className="btn btn-default btn-lg" onClick={onCancelar}><i className="glyphicon glyphicon-remove"></i> Cancelar</button>
        </div>
      </form>
    </>
  );
}
