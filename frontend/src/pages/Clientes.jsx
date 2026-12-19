import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState('');

  const cargar = async () => setClientes(await api.get('/clientes'));
  useEffect(() => { cargar(); }, []);

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/clientes', { nombre, telefono });
      setNombre(''); setTelefono('');
      cargar();
    } catch (err) { setError(err.message); }
  };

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
      <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Lista de clientes">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Nombre</th><th>Teléfono</th></tr></thead>
          <tbody>
            {clientes.map((c) => <tr key={c.id}><td>{c.nombre}</td><td>{c.telefono}</td></tr>)}
            {!clientes.length && <tr><td colSpan="2" className="text-center">No hay clientes.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
