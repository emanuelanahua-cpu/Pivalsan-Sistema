import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha as fmtFecha, hoyISO } from '../lib/format.js';

const FUNCIONES = ['Repartidor', 'Vendedor', 'Maestro panadero', 'Ayudante', 'Cajero', 'Limpieza', 'Administrador', 'Otro'];
const FORM_VACIO = { nombre: '', funcion: 'Repartidor', telefono: '', usuario: '', clave: '' };
const PAGO_VACIO = { trabajador_id: '', monto: '', fecha: hoyISO(), descripcion: '' };

export default function Trabajadores() {
  const [trabajadores, setTrabajadores] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [totalPagos, setTotalPagos] = useState(0);
  const [form, setForm] = useState(FORM_VACIO);
  const [editando, setEditando] = useState(null);
  const [pago, setPago] = useState(PAGO_VACIO);
  const [error, setError] = useState('');
  const [errorPago, setErrorPago] = useState('');
  const [ok, setOk] = useState('');

  const cargar = async () => {
    const [t, p] = await Promise.all([api.get('/trabajadores'), api.get('/trabajadores/pagos')]);
    setTrabajadores(t);
    setPagos(p.pagos || []);
    setTotalPagos(p.total || 0);
  };
  useEffect(() => { cargar().catch((e) => setError(e.message)); }, []);

  const guardarTrabajador = async (e) => {
    e.preventDefault();
    setError(''); setOk('');
    try {
      const body = {
        nombre: form.nombre,
        funcion: form.funcion,
        telefono: form.telefono,
        usuario: form.usuario,
      };
      // En edición, la clave vacía significa "mantener la actual"
      if (form.clave) body.clave = form.clave;
      else if (!editando) body.clave = '';
      if (editando) {
        await api.put(`/trabajadores/${editando.id}`, body);
        setOk('Trabajador actualizado');
      } else {
        await api.post('/trabajadores', body);
        setOk('Trabajador registrado');
      }
      setForm(FORM_VACIO);
      setEditando(null);
      await cargar();
    } catch (err) { setError(err.message); }
  };

  const editar = (t) => {
    setEditando(t);
    setForm({ nombre: t.nombre || '', funcion: t.funcion || 'Repartidor', telefono: t.telefono || '', usuario: t.usuario || '', clave: '' });
    setOk('');
  };

  const cancelarEdicion = () => { setEditando(null); setForm(FORM_VACIO); };

  const desactivar = async (t) => {
    if (!window.confirm(`¿Desactivar a ${t.nombre}? Ya no aparecerá para nuevos pagos ni carros.`)) return;
    try { await api.delete(`/trabajadores/${t.id}`); await cargar(); } catch (e) { setError(e.message); }
  };

  const reactivar = async (t) => {
    try { await api.put(`/trabajadores/${t.id}`, { activo: true }); await cargar(); } catch (e) { setError(e.message); }
  };

  const registrarPago = async (e) => {
    e.preventDefault();
    setErrorPago(''); setOk('');
    try {
      await api.post('/trabajadores/pagos', {
        trabajador_id: Number(pago.trabajador_id),
        monto: Number(pago.monto),
        fecha: pago.fecha,
        descripcion: pago.descripcion,
      });
      setPago({ ...PAGO_VACIO, fecha: pago.fecha, trabajador_id: pago.trabajador_id });
      setOk('Pago registrado. Se descontará de la ganancia del cierre semanal/mensual.');
      await cargar();
    } catch (err) { setErrorPago(err.message); }
  };

  const eliminarPago = async (p) => {
    if (!window.confirm(`¿Eliminar el pago de ${money(p.monto)} a ${p.nombre}?`)) return;
    try { await api.delete(`/trabajadores/pagos/${p.id}`); await cargar(); } catch (e) { setErrorPago(e.message); }
  };

  const activos = trabajadores.filter((t) => t.activo);

  return (
    <>
      <div className="page-header"><h1>Trabajadores y pagos</h1></div>
      {error && <div className="alert alert-danger">{error}</div>}
      {ok && <div className="alert alert-success">{ok}</div>}

      <div className="panel panel-default">
        <div className="panel-heading">
          <h3 className="panel-title">{editando ? `Editar trabajador: ${editando.nombre}` : 'Registrar trabajador'}</h3>
        </div>
        <div className="panel-body">
          <form className="form-inline" onSubmit={guardarTrabajador}>
            <div className="form-group"><input className="form-control" placeholder="Nombre" aria-label="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required /></div>{' '}
            <div className="form-group">
              <select className="form-control" aria-label="Función" value={form.funcion} onChange={(e) => setForm({ ...form, funcion: e.target.value })}>
                {FUNCIONES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>{' '}
            <div className="form-group"><input className="form-control" placeholder="Teléfono (opcional)" aria-label="Teléfono" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} /></div>{' '}
            <div className="form-group"><input className="form-control" placeholder="Usuario app (opcional)" aria-label="Usuario de acceso a la app" title="Usuario para entrar a la app; si lo dejas vacío usa su nombre" value={form.usuario} onChange={(e) => setForm({ ...form, usuario: e.target.value })} /></div>{' '}
            <div className="form-group"><input className="form-control" type="password" autoComplete="new-password" placeholder={editando ? 'Clave (dejar para mantener)' : 'Clave de acceso a la app'} aria-label="Clave de acceso a la app" value={form.clave} onChange={(e) => setForm({ ...form, clave: e.target.value })} required={!editando && /repartidor/i.test(form.funcion)} /></div>{' '}
            <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-plus"></i> {editando ? 'Guardar cambios' : 'Registrar'}</button>
            {editando && <button type="button" className="btn btn-default" onClick={cancelarEdicion}>Cancelar</button>}
          </form>
          <p className="ayuda-campo">Cada <strong>repartidor</strong> necesita una <strong>clave</strong> (mínimo 4 caracteres) para entrar a la app con su nombre y ver sus pedidos. El usuario es opcional: si lo dejas vacío, entrará con su nombre. En edición, deja la clave en blanco para mantener la actual.</p>
        </div>
      </div>

      <h3>Personal registrado</h3>
      <div className="tabla-scroll">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Nombre</th><th>Función</th><th>Teléfono</th><th>Acceso app</th><th>Estado</th><th className="acciones">Acciones</th></tr></thead>
          <tbody>
            {trabajadores.map((t) => (
              <tr key={t.id} className={t.activo ? undefined : 'fila-inactiva'}>
                <td>{t.nombre}</td>
                <td>{t.funcion}</td>
                <td>{t.telefono || '—'}</td>
                <td>
                  {t.usuario ? <><strong>{t.usuario}</strong><br /></> : null}
                  <span className={`label ${t.tiene_clave ? 'label-info' : 'label-default'}`}>{t.tiene_clave ? 'Clave lista' : 'Sin clave'}</span>
                </td>
                <td><span className={`label ${t.activo ? 'label-success' : 'label-default'}`}>{t.activo ? 'Activo' : 'Inactivo'}</span></td>
                <td className="acciones">
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => editar(t)}><i className="glyphicon glyphicon-pencil"></i> Editar</button>{' '}
                  {t.activo
                    ? <button type="button" className="btn btn-danger btn-xs" onClick={() => desactivar(t)}><i className="glyphicon glyphicon-trash"></i> Desactivar</button>
                    : <button type="button" className="btn btn-success btn-xs" onClick={() => reactivar(t)}><i className="glyphicon glyphicon-ok"></i> Reactivar</button>}
                </td>
              </tr>
            ))}
            {!trabajadores.length && <tr><td colSpan="6" className="text-center">Aún no hay trabajadores registrados.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="panel panel-default">
        <div className="panel-heading"><h3 className="panel-title">Registrar pago a trabajador</h3></div>
        <div className="panel-body">
          {errorPago && <div className="alert alert-danger">{errorPago}</div>}
          <form className="form-inline" onSubmit={registrarPago}>
            <div className="form-group">
              <select className="form-control" aria-label="Trabajador" value={pago.trabajador_id} onChange={(e) => setPago({ ...pago, trabajador_id: e.target.value })} required>
                <option value="">-- Trabajador --</option>
                {(activos.length ? activos : trabajadores).map((t) => <option key={t.id} value={t.id}>{t.nombre} — {t.funcion}</option>)}
              </select>
            </div>{' '}
            <div className="form-group">
              <input type="number" min="0.01" step="0.01" className="form-control" placeholder="Monto S/" aria-label="Monto" value={pago.monto} onChange={(e) => setPago({ ...pago, monto: e.target.value })} required />
            </div>{' '}
            <div className="form-group">
              <input type="date" className="form-control" aria-label="Fecha del pago" value={pago.fecha} onChange={(e) => setPago({ ...pago, fecha: e.target.value })} required />
            </div>{' '}
            <div className="form-group">
              <input className="form-control" placeholder="Descripción (ej. semanal, adelanto)" aria-label="Descripción" value={pago.descripcion} onChange={(e) => setPago({ ...pago, descripcion: e.target.value })} />
            </div>{' '}
            <button type="submit" className="btn btn-success"><i className="glyphicon glyphicon-usd"></i> Registrar pago</button>
          </form>
          <p className="ayuda-campo">El pago se descuenta automáticamente de la ganancia en el <strong>cierre semanal</strong> y <strong>mensual</strong> de Caja.</p>
        </div>
      </div>

      <h3>Pagos realizados</h3>
      <div className="tabla-scroll">
        <table className="table table-striped table-bordered table-hover">
          <thead><tr className="active"><th>Fecha</th><th>Trabajador</th><th>Función</th><th>Descripción</th><th className="num">Monto</th><th className="acciones">Acción</th></tr></thead>
          <tbody>
            {pagos.map((p) => (
              <tr key={p.id}>
                <td>{fmtFecha(p.fecha)}</td><td>{p.nombre}</td><td>{p.funcion}</td><td>{p.descripcion || '—'}</td>
                <td className="num">{money(p.monto)}</td>
                <td className="acciones">
                  <button type="button" className="btn btn-danger btn-xs" onClick={() => eliminarPago(p)}><i className="glyphicon glyphicon-trash"></i> Eliminar</button>
                </td>
              </tr>
            ))}
            {!pagos.length && <tr><td colSpan="6" className="text-center">Todavía no hay pagos registrados.</td></tr>}
          </tbody>
          <tfoot><tr className="active"><th colSpan="4" className="num">Total pagado</th><th className="num">{money(totalPagos)}</th><th></th></tr></tfoot>
        </table>
      </div>
    </>
  );
}
