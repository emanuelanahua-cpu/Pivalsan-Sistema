import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { money } from '../lib/format.js';

const FORM_VACIO = { nombre: '', precio: '', stock: '' };

export default function Productos() {
  const [productos, setProductos] = useState([]);
  const [form, setForm] = useState(FORM_VACIO);
  const [editando, setEditando] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const panelRef = useRef(null);

  const cargar = async () => setProductos(await api.get('/productos'));
  useEffect(() => { cargar(); }, []);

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
      };
      if (editando) {
        await api.put(`/productos/${editando.id}`, datos);
      } else {
        await api.post('/productos', datos);
      }
      cancelarEdicion();
      await cargar();
    } catch (err) { setError(err.message); } finally { setGuardando(false); }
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
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Lista de productos">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Producto</th><th className="num">Precio</th><th className="num">Stock</th><th className="acciones">Acciones</th></tr></thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id} className={editando?.id === p.id ? 'warning' : undefined}>
                <td>{p.nombre}</td>
                <td className="num">{money(p.precio)}</td>
                <td className="num">{p.stock}</td>
                <td className="acciones">
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => editar(p)} title={`Editar ${p.nombre}`}>
                    <i className="glyphicon glyphicon-pencil"></i> Editar
                  </button>
                </td>
              </tr>
            ))}
            {!productos.length && <tr><td colSpan="4" className="text-center">No hay productos.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
