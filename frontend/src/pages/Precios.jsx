import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha } from '../lib/format.js';

const hoy = () => new Date().toLocaleDateString('en-CA');

// Historial de precios por producto.
// Al registrar un precio, el precio actual del producto pasa a ser el vigente a la fecha de hoy.
export default function Precios() {
  const [productos, setProductos] = useState([]);
  const [productoId, setProductoId] = useState('');
  const [historial, setHistorial] = useState([]);
  const [precio, setPrecio] = useState('');
  const [fechaP, setFechaP] = useState(hoy());
  const [error, setError] = useState('');

  const cargarProductos = async () => setProductos(await api.get('/productos'));
  const cargarHistorial = async (id) => setHistorial(id ? await api.get(`/precios?producto_id=${id}`) : []);

  useEffect(() => { cargarProductos().catch((e) => setError(e.message)); }, []);
  useEffect(() => { cargarHistorial(productoId).catch((e) => setError(e.message)); }, [productoId]);

  const agregar = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/precios', { producto_id: Number(productoId), precio: Number(precio), fecha: fechaP });
      setPrecio('');
      await Promise.all([cargarHistorial(productoId), cargarProductos()]);
    } catch (err) { setError(err.message); }
  };

  const eliminar = async (id) => {
    try {
      await api.delete(`/precios/${id}`);
      await Promise.all([cargarHistorial(productoId), cargarProductos()]);
    } catch (err) { setError(err.message); }
  };

  const actual = productos.find((p) => String(p.id) === productoId);

  return (
    <>
      <div className="page-header"><h1>Historial de precios</h1></div>
      <div className="panel panel-default">
        <div className="panel-body">
          <form className="form-inline" onSubmit={agregar}>
            <div className="form-group">
              <select className="form-control" value={productoId} onChange={(e) => setProductoId(e.target.value)} required>
                <option value="">-- Producto --</option>
                {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>{' '}
            <div className="form-group"><input type="number" min="0" step="0.01" className="form-control" placeholder="Nuevo precio" value={precio} onChange={(e) => setPrecio(e.target.value)} required /></div>{' '}
            <div className="form-group"><input type="date" className="form-control" value={fechaP} onChange={(e) => setFechaP(e.target.value)} required /></div>{' '}
            <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-plus"></i> Registrar precio</button>
          </form>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {actual && <div className="alert alert-info">Precio actual de <strong>{actual.nombre}</strong>: <strong>{money(actual.precio)}</strong></div>}
      {productoId && (
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Desde</th><th className="num">Precio</th><th style={{ width: 90 }}></th></tr></thead>
          <tbody>
            {historial.map((h) => (
              <tr key={h.id}>
                <td>{fecha(h.fecha)}</td><td className="num">{money(h.precio)}</td>
                <td className="text-center">
                  <button type="button" className="btn btn-danger btn-xs" onClick={() => eliminar(h.id)}><i className="glyphicon glyphicon-trash"></i> Eliminar</button>
                </td>
              </tr>
            ))}
            {!historial.length && <tr><td colSpan="3" className="text-center">Sin cambios de precio registrados.</td></tr>}
          </tbody>
        </table>
      )}
    </>
  );
}
