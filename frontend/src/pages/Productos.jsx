import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, hoyISO } from '../lib/format.js';

const FORM_VACIO = { nombre: '', precio: '', stock: '', unidades_por_caja: '1' };

export default function Productos() {
  const [productos, setProductos] = useState([]);
  const [form, setForm] = useState(FORM_VACIO);
  const [editando, setEditando] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const panelRef = useRef(null);

  // Gestión de precios (reemplaza la antigua sección Precios)
  const [preciosDe, setPreciosDe] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [precioNuevo, setPrecioNuevo] = useState({ precio: '', fecha: hoyISO() });
  const [errorPrecio, setErrorPrecio] = useState('');
  const preciosRef = useRef(null);

  const cargar = async () => setProductos(await api.get('/productos'));
  const cargarHistorial = async (id) => {
    if (!id) { setHistorial([]); return; }
    try {
      setHistorial(await api.get(`/precios?producto_id=${id}`));
    } catch (e) { setErrorPrecio(e.message); }
  };

  useEffect(() => { cargar().catch((e) => setError(e.message)); }, []);

  const cancelarEdicion = () => {
    setEditando(null);
    setForm(FORM_VACIO);
    setError('');
  };

  const editar = (p) => {
    setError('');
    setEditando(p);
    setForm({
      nombre: p.nombre ?? '',
      precio: p.precio != null ? String(p.precio) : '',
      stock: p.stock != null ? String(p.stock) : '',
      unidades_por_caja: p.unidades_por_caja != null ? String(p.unidades_por_caja) : '1',
    });
    if (panelRef.current) panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const datos = {
        nombre: form.nombre.trim(),
        precio: Number(form.precio),
        stock: Number(form.stock || 0),
        unidades_por_caja: Number(form.unidades_por_caja || 1),
      };
      if (editando) {
        await api.put(`/productos/${editando.id}`, datos);
      } else {
        await api.post('/productos', datos);
      }
      cancelarEdicion();
      await cargar();
      if (preciosDe && editando && preciosDe.id === editando.id) {
        await abrirPrecios({ ...editando, ...datos });
      }
    } catch (err) { setError(err.message); } finally { setGuardando(false); }
  };

  const eliminarProducto = async (p) => {
    if (!window.confirm(`¿Eliminar el producto "${p.nombre}"? Dejará de aparecer en pedidos y cargas.`)) return;
    setError('');
    try {
      await api.delete(`/productos/${p.id}`);
      if (preciosDe?.id === p.id) { setPreciosDe(null); setHistorial([]); }
      await cargar();
    } catch (err) { setError(err.message); }
  };

  const abrirPrecios = async (p) => {
    setErrorPrecio('');
    setPreciosDe(p);
    setPrecioNuevo({ precio: p.precio != null ? String(p.precio) : '', fecha: hoyISO() });
    await cargarHistorial(p.id);
    if (preciosRef.current) preciosRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const registrarPrecio = async (e) => {
    e.preventDefault();
    if (!preciosDe) return;
    setErrorPrecio('');
    try {
      const valor = Number(precioNuevo.precio);
      if (!Number.isFinite(valor) || valor < 0) { setErrorPrecio('Ingresa un precio válido.'); return; }
      await api.post('/precios', { producto_id: preciosDe.id, precio: valor, fecha: precioNuevo.fecha || hoyISO() });
      await Promise.all([cargar(), cargarHistorial(preciosDe.id)]);
      const actualizado = (await api.get('/productos')).find((x) => x.id === preciosDe.id);
      if (actualizado) setPreciosDe(actualizado);
    } catch (err) { setErrorPrecio(err.message); }
  };

  const eliminarPrecio = async (h) => {
    if (!window.confirm(`¿Eliminar el precio ${money(h.precio)} del ${fecha(h.fecha)}?`)) return;
    setErrorPrecio('');
    try {
      await api.delete(`/precios/${h.id}`);
      await Promise.all([cargar(), cargarHistorial(preciosDe.id)]);
      const actualizado = (await api.get('/productos')).find((x) => x.id === preciosDe.id);
      if (actualizado) setPreciosDe(actualizado);
    } catch (err) { setErrorPrecio(err.message); }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="page-header"><h1>Productos</h1></div>
      <div className="panel panel-default" ref={panelRef}>
        <div className="panel-heading">
          <h3 className="panel-title">{editando ? `Editar producto: ${editando.nombre}` : 'Nuevo producto'}</h3>
        </div>
        <div className="panel-body">
          <form className="form-inline" onSubmit={guardar}>
            <div className="form-group"><input className="form-control" placeholder="Nombre" aria-label="Nombre" value={form.nombre} onChange={set('nombre')} required /></div>{' '}
            <div className="form-group"><input className="form-control" type="number" step="0.01" min="0" placeholder="Precio" aria-label="Precio" value={form.precio} onChange={set('precio')} required /></div>{' '}
            <div className="form-group"><input className="form-control" type="number" min="1" step="1" placeholder="Unid. por caja" aria-label="Unidades por caja" title="Unidades que trae una caja" value={form.unidades_por_caja} onChange={set('unidades_por_caja')} required /></div>{' '}
            <div className="form-group"><input className="form-control" type="number" min="0" placeholder="Stock" aria-label="Stock" value={form.stock} onChange={set('stock')} /></div>{' '}
            <button type="submit" className="btn btn-success" disabled={guardando}>
              <i className={`glyphicon ${editando ? 'glyphicon-floppy-disk' : 'glyphicon-plus'}`}></i>{' '}
              {guardando ? 'Guardando…' : (editando ? 'Guardar cambios' : 'Agregar')}
            </button>{' '}
            {editando && (
              <button type="button" className="btn btn-default" onClick={cancelarEdicion} disabled={guardando}>
                <i className="glyphicon glyphicon-remove"></i> Cancelar
              </button>
            )}
          </form>
          <p className="ayuda-campo">Las <strong>unidades por caja</strong> sirven para cargar los carros por caja y por unidad.</p>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Lista de productos">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Producto</th><th className="num">Precio</th><th className="num">Unid. / caja</th><th className="num">Stock</th><th className="acciones">Acciones</th></tr></thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id} className={editando?.id === p.id ? 'warning' : undefined}>
                <td>{p.nombre}</td>
                <td className="num">{money(p.precio)}</td>
                <td className="num">{p.unidades_por_caja || 1}</td>
                <td className="num">{p.stock}</td>
                <td className="acciones">
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => editar(p)} title={`Editar ${p.nombre}`}>
                    <i className="glyphicon glyphicon-pencil"></i> Editar
                  </button>{' '}
                  <button type="button" className="btn btn-info btn-xs" onClick={() => abrirPrecios(p)} title={`Cambiar o eliminar precios de ${p.nombre}`}>
                    <i className="glyphicon glyphicon-tag"></i> Precios
                  </button>{' '}
                  <button type="button" className="btn btn-danger btn-xs" onClick={() => eliminarProducto(p)} title={`Eliminar ${p.nombre}`}>
                    <i className="glyphicon glyphicon-trash"></i> Eliminar
                  </button>
                </td>
              </tr>
            ))}
            {!productos.length && <tr><td colSpan="5" className="text-center">No hay productos.</td></tr>}
          </tbody>
        </table>
      </div>

      {preciosDe && (
        <div className="panel panel-info" ref={preciosRef}>
          <div className="panel-heading panel-heading-flex">
            <h3 className="panel-title">Precios de {preciosDe.nombre}</h3>
            <button type="button" className="btn btn-default btn-xs" onClick={() => { setPreciosDe(null); setHistorial([]); setErrorPrecio(''); }}>Cerrar</button>
          </div>
          <div className="panel-body">
            <p className="precio-actual">Precio actual: <strong>{money(preciosDe.precio)}</strong></p>
            <form className="form-inline" onSubmit={registrarPrecio}>
              <div className="form-group">
                <label>Nuevo precio (S/)&nbsp;</label>
                <input type="number" min="0" step="0.01" className="form-control" value={precioNuevo.precio}
                  onChange={(e) => setPrecioNuevo({ ...precioNuevo, precio: e.target.value })} required />
              </div>{' '}
              <div className="form-group">
                <label>Vigente desde&nbsp;</label>
                <input type="date" className="form-control" value={precioNuevo.fecha}
                  onChange={(e) => setPrecioNuevo({ ...precioNuevo, fecha: e.target.value })} required />
              </div>{' '}
              <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-plus"></i> Cambiar precio</button>
            </form>
            {errorPrecio && <div className="alert alert-danger vspacer-lg">{errorPrecio}</div>}
            <div className="tabla-scroll vspacer-lg">
              <table className="table table-striped table-bordered table-hover">
                <thead><tr className="active"><th>Desde</th><th className="num">Precio</th><th style={{ width: 120 }}>Acción</th></tr></thead>
                <tbody>
                  {historial.map((h) => (
                    <tr key={h.id}>
                      <td>{fecha(h.fecha)}</td>
                      <td className="num">{money(h.precio)}</td>
                      <td className="text-center">
                        <button type="button" className="btn btn-danger btn-xs" onClick={() => eliminarPrecio(h)}>
                          <i className="glyphicon glyphicon-trash"></i> Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!historial.length && <tr><td colSpan="3" className="text-center">Sin cambios de precio registrados.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
