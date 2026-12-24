import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { money, fecha as fmtFecha, hoyISO } from '../lib/format.js';

const CARRO_VACIO = { nombre: '', repartidor_id: '' };
const CARGA_VACIA = { carro_id: '', fecha: hoyISO(), observaciones: '' };
const ITEM_VACIO = { producto_id: '', cajas: '', unidades: '' };

const ESTADOS = { abierta: 'Abierta', retornada: 'Retornada', pagada: 'Pagada' };

function unidadesDe(item, prod) {
  const upc = Number(prod?.unidades_por_caja || 1);
  return Number(item.cajas || 0) * upc + Number(item.unidades || 0);
}

export default function RetornoCarro({ go }) {
  const [carros, setCarros] = useState([]);
  const [trabajadores, setTrabajadores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargas, setCargas] = useState([]);
  const [metodos, setMetodos] = useState([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [carroForm, setCarroForm] = useState(CARRO_VACIO);
  const [editandoCarro, setEditandoCarro] = useState(null);

  const [nueva, setNueva] = useState(CARGA_VACIA);
  const [items, setItems] = useState([{ ...ITEM_VACIO }]);
  const [guardandoCarga, setGuardandoCarga] = useState(false);

  const [filtro, setFiltro] = useState('hoy');

  // Modales de retorno y pago
  const [retornoDe, setRetornoDe] = useState(null);
  const [retornoValores, setRetornoValores] = useState({});
  const [guardandoRetorno, setGuardandoRetorno] = useState(false);
  const [pagoDe, setPagoDe] = useState(null);
  const [metodoId, setMetodoId] = useState('');
  const [guardandoPago, setGuardandoPago] = useState(false);

  const cargar = async () => {
    const [ca, t, p, cg, m] = await Promise.all([
      api.get('/carros'),
      api.get('/trabajadores'),
      api.get('/productos'),
      api.get('/cargas'),
      api.get('/metodos-pago'),
    ]);
    setCarros(ca);
    setTrabajadores(t);
    setProductos(p);
    setCargas(cg);
    setMetodos(m);
  };

  useEffect(() => { cargar().catch((e) => setError(e.message)); }, []);

  const repartidores = useMemo(() => trabajadores.filter((t) => t.activo), [trabajadores]);
  const carrosActivos = useMemo(() => carros.filter((c) => c.activo), [carros]);
  const prodPorId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  const mostrarAviso = (texto) => {
    setAviso(texto);
    window.setTimeout(() => setAviso(''), 4500);
  };

  // ---- Carros ----
  const guardarCarro = async (e) => {
    e.preventDefault();
    setError(''); setAviso('');
    const body = { nombre: carroForm.nombre.trim(), repartidor_id: carroForm.repartidor_id || null };
    try {
      if (editandoCarro) {
        await api.put(`/carros/${editandoCarro.id}`, body);
        mostrarAviso('Carro actualizado');
      } else {
        await api.post('/carros', body);
        mostrarAviso('Carro registrado');
      }
      setCarroForm(CARRO_VACIO);
      setEditandoCarro(null);
      await cargar();
    } catch (err) { setError(err.message); }
  };

  const editarCarro = (c) => {
    setEditandoCarro(c);
    setCarroForm({ nombre: c.nombre, repartidor_id: c.repartidor_id ? String(c.repartidor_id) : '' });
  };

  const eliminarCarro = async (c) => {
    if (!window.confirm(`¿Desactivar el carro "${c.nombre}"?`)) return;
    try { await api.delete(`/carros/${c.id}`); await cargar(); } catch (e) { setError(e.message); }
  };

  // ---- Nueva carga ----
  const setItem = (idx, campo, valor) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it)));

  const crearCarga = async (e) => {
    e.preventDefault();
    setError(''); setAviso('');
    if (!nueva.carro_id) { setError('Selecciona el carro.'); return; }
    const validos = items.filter((it) => it.producto_id && (Number(it.cajas || 0) > 0 || Number(it.unidades || 0) > 0));
    if (!validos.length) { setError('Agrega al menos un producto con cajas o unidades.'); return; }
    setGuardandoCarga(true);
    try {
      const r = await api.post('/cargas', {
        carro_id: Number(nueva.carro_id),
        fecha: nueva.fecha || hoyISO(),
        observaciones: nueva.observaciones,
        items: validos.map((it) => ({
          producto_id: Number(it.producto_id),
          cajas: Number(it.cajas || 0),
          unidades: Number(it.unidades || 0),
        })),
      });
      mostrarAviso(`Carga registrada. Pago pendiente el ${fmtFecha(r.fecha_pago)} (día siguiente).`);
      setNueva({ ...CARGA_VACIA, fecha: nueva.fecha });
      setItems([{ ...ITEM_VACIO }]);
      await cargar();
    } catch (err) { setError(err.message); } finally { setGuardandoCarga(false); }
  };

  const totalNueva = useMemo(() => items.reduce((s, it) => {
    const prod = prodPorId.get(Number(it.producto_id));
    return s + unidadesDe(it, prod);
  }, 0), [items, prodPorId]);

  const montoNueva = useMemo(() => items.reduce((s, it) => {
    const prod = prodPorId.get(Number(it.producto_id));
    return s + unidadesDe(it, prod) * Number(prod?.precio || 0);
  }, 0), [items, prodPorId]);

  // ---- Lista de cargas ----
  const hoy = hoyISO();
  const cargasFiltradas = useMemo(() => {
    if (filtro === 'hoy') return cargas.filter((c) => c.fecha === hoy);
    if (filtro === 'por_pagar') return cargas.filter((c) => c.estado === 'retornada' && !c.pagado);
    return cargas;
  }, [cargas, filtro, hoy]);

  const conteo = useMemo(() => ({
    hoy: cargas.filter((c) => c.fecha === hoy).length,
    por_pagar: cargas.filter((c) => c.estado === 'retornada' && !c.pagado).length,
    todas: cargas.length,
  }), [cargas, hoy]);

  // ---- Retorno ----
  const abrirRetorno = (carga) => {
    setRetornoDe(carga);
    const vals = {};
    for (const d of carga.detalle || []) vals[d.id] = String(d.unidades_retornadas || 0);
    setRetornoValores(vals);
    setError('');
  };

  const calcularRetorno = () => {
    if (!retornoDe) return { unidades: 0, monto: 0, detalle: [] };
    let unidades = 0; let monto = 0;
    const detalle = (retornoDe.detalle || []).map((d) => {
      const cargadas = Number(d.cajas) * Number(d.unidades_por_caja) + Number(d.unidades);
      const ret = Math.min(cargadas, Math.max(0, Math.floor(Number(retornoValores[d.id] || 0))));
      const vendidas = cargadas - ret;
      unidades += vendidas;
      monto += vendidas * Number(d.precio_unitario);
      return { ...d, cargadas, ret, vendidas };
    });
    return { unidades, monto, detalle };
  };
  const retornoPreview = calcularRetorno();

  const guardarRetorno = async (e) => {
    e.preventDefault();
    if (!retornoDe) return;
    setGuardandoRetorno(true);
    setError('');
    try {
      for (const d of retornoPreview.detalle) {
        if (d.ret > d.cargadas) {
          setError(`Las unidades retornadas de ${d.producto} no pueden superar ${d.cargadas}.`);
          setGuardandoRetorno(false);
          return;
        }
      }
      await api.post(`/cargas/${retornoDe.id}/retorno`, {
        items: retornoPreview.detalle.map((d) => ({ detalle_id: d.id, unidades_retornadas: d.ret })),
      });
      setRetornoDe(null);
      mostrarAviso('Retorno registrado. Ya puedes registrar el pago.');
      await cargar();
    } catch (err) { setError(err.message); } finally { setGuardandoRetorno(false); }
  };

  // ---- Pago ----
  const abrirPago = (carga) => {
    setPagoDe(carga);
    setMetodoId(metodos.length ? String(metodos[0].id) : '');
    setError('');
  };

  const registrarPago = async (e) => {
    e.preventDefault();
    if (!pagoDe) return;
    if (!metodoId) { setError('Selecciona el método de pago.'); return; }
    setGuardandoPago(true);
    setError('');
    try {
      await api.post(`/cargas/${pagoDe.id}/pagar`, { metodo_pago_id: Number(metodoId) });
      setPagoDe(null);
      mostrarAviso('Pago del carro registrado');
      await cargar();
    } catch (err) { setError(err.message); } finally { setGuardandoPago(false); }
  };

  const eliminarCarga = async (c) => {
    if (!window.confirm(`¿Eliminar la carga del carro ${c.carro} del ${fmtFecha(c.fecha)}?`)) return;
    try { await api.delete(`/cargas/${c.id}`); await cargar(); } catch (e) { setError(e.message); }
  };

  return (
    <>
      <div className="page-header"><h1>Retorno de carro</h1></div>
      <p className="ayuda-campo">Asigna repartidores por carro, registra cuántos productos se llevan por <strong>caja</strong> y por <strong>unidad</strong>, anota lo que retorna sin vender y cobra el pago al día siguiente de la entrega.</p>

      {aviso && <div className="alert alert-success">{aviso}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {/* 1) Carros y repartidores */}
      <div className="panel panel-default">
        <div className="panel-heading panel-heading-flex">
          <h3 className="panel-title">{editandoCarro ? `Editar carro: ${editandoCarro.nombre}` : 'Carros y repartidores asignados'}</h3>
          {!repartidores.length && (
            <button type="button" className="btn btn-info btn-xs" onClick={() => go?.('trabajadores')}>
              <i className="glyphicon glyphicon-user"></i> Registrar repartidores en Trabajadores
            </button>
          )}
        </div>
        <div className="panel-body">
          <form className="form-inline" onSubmit={guardarCarro}>
            <div className="form-group">
              <input className="form-control" placeholder="Nombre o placa del carro (ej. Carro 1)" aria-label="Nombre del carro" value={carroForm.nombre}
                onChange={(e) => setCarroForm({ ...carroForm, nombre: e.target.value })} required />
            </div>{' '}
            <div className="form-group">
              <select className="form-control" aria-label="Repartidor asignado" value={carroForm.repartidor_id}
                onChange={(e) => setCarroForm({ ...carroForm, repartidor_id: e.target.value })}>
                <option value="">-- Repartidor asignado --</option>
                {repartidores.map((t) => <option key={t.id} value={t.id}>{t.nombre} — {t.funcion}</option>)}
              </select>
            </div>{' '}
            <button type="submit" className="btn btn-success"><i className={`glyphicon ${editandoCarro ? 'glyphicon-floppy-disk' : 'glyphicon-plus'}`}></i> {editandoCarro ? 'Guardar' : 'Agregar carro'}</button>
            {editandoCarro && <button type="button" className="btn btn-default" onClick={() => { setEditandoCarro(null); setCarroForm(CARRO_VACIO); }}>Cancelar</button>}
          </form>
          {!repartidores.length && <p className="ayuda-campo">Aún no hay repartidores activos. Regístralos en la pestaña <strong>Trabajadores</strong> (nombre una vez y función) para poder asignarlos a un carro.</p>}
          {carros.length > 0 && (
            <div className="tabla-scroll vspacer-lg">
              <table className="table table-striped table-bordered table-hover">
                <thead><tr className="active"><th>Carro</th><th>Repartidor asignado</th><th>Estado</th><th className="acciones">Acciones</th></tr></thead>
                <tbody>
                  {carros.map((c) => (
                    <tr key={c.id} className={c.activo ? undefined : 'fila-inactiva'}>
                      <td><strong>{c.nombre}</strong></td>
                      <td>{c.repartidor || <span className="muted">Sin asignar</span>}</td>
                      <td><span className={`label ${c.activo ? 'label-success' : 'label-default'}`}>{c.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td className="acciones">
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => editarCarro(c)}><i className="glyphicon glyphicon-pencil"></i> Editar</button>{' '}
                        {c.activo && <button type="button" className="btn btn-danger btn-xs" onClick={() => eliminarCarro(c)}><i className="glyphicon glyphicon-trash"></i> Desactivar</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2) Nueva carga */}
      <div className="panel panel-default">
        <div className="panel-heading"><h3 className="panel-title">Cargar carro (cajas y unidades)</h3></div>
        <div className="panel-body">
          <form onSubmit={crearCarga}>
            <div className="form-inline">
              <div className="form-group">
                <label>Carro&nbsp;</label>
                <select className="form-control" value={nueva.carro_id} onChange={(e) => setNueva({ ...nueva, carro_id: e.target.value })} required>
                  <option value="">-- Selecciona carro --</option>
                  {carrosActivos.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.repartidor ? ` — ${c.repartidor}` : ''}</option>)}
                </select>
              </div>{' '}
              <div className="form-group">
                <label>Fecha de entrega&nbsp;</label>
                <input type="date" className="form-control" value={nueva.fecha} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} required />
              </div>{' '}
              <div className="form-group">
                <label>Observaciones&nbsp;</label>
                <input className="form-control" placeholder="Opcional" value={nueva.observaciones} onChange={(e) => setNueva({ ...nueva, observaciones: e.target.value })} />
              </div>
            </div>

            <div className="tabla-scroll vspacer-lg">
              <table className="table table-bordered table-hover retorno-tabla">
                <thead>
                  <tr className="active"><th>Producto</th><th className="num">Unid. / caja</th><th style={{ width: 110 }}>Cajas</th><th style={{ width: 110 }}>Unidades</th><th className="num">Total unid.</th><th className="num">Precio</th><th className="num">Monto</th><th style={{ width: 42 }}></th></tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => {
                    const prod = prodPorId.get(Number(it.producto_id));
                    const total = unidadesDe(it, prod);
                    const monto = total * Number(prod?.precio || 0);
                    return (
                      <tr key={idx}>
                        <td>
                          <select className="form-control" value={it.producto_id} onChange={(e) => setItem(idx, 'producto_id', e.target.value)} required>
                            <option value="">-- Producto --</option>
                            {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                          </select>
                        </td>
                        <td className="num">{prod ? (prod.unidades_por_caja || 1) : '—'}</td>
                        <td><input type="number" min="0" step="1" className="form-control" value={it.cajas} onChange={(e) => setItem(idx, 'cajas', e.target.value)} placeholder="0" /></td>
                        <td><input type="number" min="0" step="1" className="form-control" value={it.unidades} onChange={(e) => setItem(idx, 'unidades', e.target.value)} placeholder="0" /></td>
                        <td className="num"><strong>{total || '—'}</strong></td>
                        <td className="num">{prod ? money(prod.precio) : '—'}</td>
                        <td className="num">{money(monto)}</td>
                        <td className="text-center">
                          {items.length > 1 && <button type="button" className="btn btn-danger btn-xs" onClick={() => setItems(items.filter((_, i) => i !== idx))} title="Quitar fila"><i className="glyphicon glyphicon-remove"></i></button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="active">
                    <th colSpan="4" className="num">Total de la carga</th>
                    <th className="num">{totalNueva} unid.</th>
                    <th></th>
                    <th className="num">{money(montoNueva)}</th>
                    <th></th>
                  </tr>
                </tfoot>
              </table>
            </div>
            <button type="button" className="btn btn-default" onClick={() => setItems([...items, { ...ITEM_VACIO }])}>
              <i className="glyphicon glyphicon-plus"></i> Agregar producto
            </button>{' '}
            <button type="submit" className="btn btn-success" disabled={guardandoCarga || !carrosActivos.length}>
              <i className="glyphicon glyphicon-ok"></i> {guardandoCarga ? 'Guardando…' : 'Registrar carga'}
            </button>
            {!carrosActivos.length && <span className="ayuda-campo"> Primero agrega un carro activo.</span>}
            <p className="ayuda-campo">El pago de esta carga se registrará al día siguiente de la fecha de entrega.</p>
          </form>
        </div>
      </div>

      {/* 3) Cargas y retornos */}
      <div className="panel panel-default">
        <div className="panel-heading panel-heading-flex">
          <h3 className="panel-title">Cargas y pagos</h3>
          <div className="caja-tabs caja-tabs-mini">
            <button type="button" className={filtro === 'hoy' ? 'is-active' : ''} onClick={() => setFiltro('hoy')}>Hoy <span>{conteo.hoy}</span></button>
            <button type="button" className={filtro === 'por_pagar' ? 'is-active' : ''} onClick={() => setFiltro('por_pagar')}>Por pagar <span>{conteo.por_pagar}</span></button>
            <button type="button" className={filtro === 'todas' ? 'is-active' : ''} onClick={() => setFiltro('todas')}>Todas <span>{conteo.todas}</span></button>
          </div>
        </div>
        <div className="panel-body">
          {!cargasFiltradas.length && <div className="alert alert-info">No hay cargas para mostrar en este filtro.</div>}
          <div className="retorno-lista">
            {cargasFiltradas.map((c) => (
              <article key={c.id} className={`retorno-card estado-${c.estado} ${c.vencida ? 'is-vencida' : ''}`}>
                <div className="retorno-card-head">
                  <div>
                    <h4>{c.carro} <small>· {c.repartidor}</small></h4>
                    <p>
                      Entrega: <strong>{fmtFecha(c.fecha)}</strong> · Pago: <strong>{fmtFecha(c.fecha_pago)}</strong>
                      {c.observaciones ? ` · ${c.observaciones}` : ''}
                    </p>
                  </div>
                  <div className="retorno-chips">
                    <span className={`retorno-chip estado-${c.estado}`}>{ESTADOS[c.estado] || c.estado}</span>
                    {c.estado === 'retornada' && !c.pagado && c.vencida && <span className="retorno-chip chip-vencida">Pago vencido</span>}
                    {c.pago_hoy && <span className="retorno-chip chip-hoy">Pagar hoy</span>}
                  </div>
                </div>

                <div className="tabla-scroll retorno-detalle">
                  <table className="table table-bordered table-striped">
                    <thead>
                      <tr className="active">
                        <th>Producto</th><th className="num">Cajas</th><th className="num">Unid.</th>
                        <th className="num">Cargadas</th><th className="num">Retornadas</th><th className="num">Vendidas</th>
                        <th className="num">P. unit.</th><th className="num">Monto vendido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(c.detalle || []).map((d) => (
                        <tr key={d.id}>
                          <td>{d.producto} <small className="muted">({d.unidades_por_caja} por caja)</small></td>
                          <td className="num">{d.cajas}</td>
                          <td className="num">{d.unidades}</td>
                          <td className="num">{d.unidades_cargadas}</td>
                          <td className="num">{d.unidades_retornadas}</td>
                          <td className="num"><strong>{d.unidades_vendidas}</strong></td>
                          <td className="num">{money(d.precio_unitario)}</td>
                          <td className="num">{money(d.monto_vendido)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="retorno-totales">
                  <div><small>Unid. cargadas</small><strong>{c.total_unidades_cargadas}</strong></div>
                  <div><small>Retornadas</small><strong>{c.total_unidades_retornadas}</strong></div>
                  <div><small>Vendidas</small><strong>{c.total_unidades_vendidas}</strong></div>
                  <div><small>Monto cargado</small><strong>{money(c.monto_total)}</strong></div>
                  <div className="destacado"><small>A pagar</small><strong>{money(c.monto_vendido)}</strong></div>
                  {c.pagado && <div className="ok"><small>Pagado {fmtFecha(c.pagado_en)}</small><strong>{money(c.monto_pagado)} · {c.metodo_pago || '—'}</strong></div>}
                </div>

                <div className="retorno-acciones">
                  {c.estado === 'abierta' && (
                    <>
                      <button type="button" className="btn btn-primary" onClick={() => abrirRetorno(c)}>
                        <i className="glyphicon glyphicon-share-alt"></i> Registrar retorno
                      </button>
                      <button type="button" className="btn btn-danger" onClick={() => eliminarCarga(c)}>
                        <i className="glyphicon glyphicon-trash"></i> Eliminar carga
                      </button>
                    </>
                  )}
                  {c.estado === 'retornada' && !c.pagado && (
                    <button type="button" className="btn btn-success" onClick={() => abrirPago(c)}>
                      <i className="glyphicon glyphicon-usd"></i> Registrar pago {money(c.monto_vendido)}
                    </button>
                  )}
                  {c.estado === 'pagada' && <span className="retorno-pagado"><i className="glyphicon glyphicon-ok"></i> Carga pagada</span>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* Modal retorno */}
      {retornoDe && (
        <div className="reparto-modal" role="dialog" aria-modal="true" aria-labelledby="retorno-titulo">
          <button type="button" className="reparto-modal-fondo" aria-label="Cerrar" onClick={() => setRetornoDe(null)} />
          <form className="reparto-sheet retorno-modal" onSubmit={guardarRetorno}>
            <div className="reparto-sheet-head">
              <div>
                <small>{retornoDe.carro} · {fmtFecha(retornoDe.fecha)}</small>
                <h2 id="retorno-titulo">Registrar retorno del carro</h2>
              </div>
              <button type="button" className="reparto-sheet-close" onClick={() => setRetornoDe(null)} aria-label="Cerrar">×</button>
            </div>
            <p className="reparto-sheet-saldo">Indica cuántas unidades regresaron sin vender de cada producto.</p>
            <div className="retorno-modal-lista">
              {retornoPreview.detalle.map((d) => (
                <label key={d.id} className="retorno-modal-fila">
                  <span>
                    <strong>{d.producto}</strong>
                    <small>Cargadas: {d.cargadas} · Vendidas: {d.vendidas}</small>
                  </span>
                  <input
                    type="number"
                    min="0"
                    max={d.cargadas}
                    step="1"
                    value={retornoValores[d.id] ?? '0'}
                    onChange={(e) => setRetornoValores({ ...retornoValores, [d.id]: e.target.value })}
                    aria-label={`Unidades retornadas de ${d.producto}`}
                  />
                </label>
              ))}
            </div>
            <div className="retorno-modal-resumen">
              <span>Unidades vendidas: <strong>{retornoPreview.unidades}</strong></span>
              <span>Total a pagar: <strong>{money(retornoPreview.monto)}</strong></span>
            </div>
            <div className="reparto-sheet-acciones">
              <button type="button" className="reparto-btn reparto-btn-sec" onClick={() => setRetornoDe(null)}>Cancelar</button>
              <button type="submit" className="reparto-btn reparto-btn-ok" disabled={guardandoRetorno}>
                {guardandoRetorno ? 'Guardando…' : 'Guardar retorno'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal pago */}
      {pagoDe && (
        <div className="reparto-modal" role="dialog" aria-modal="true" aria-labelledby="pago-titulo">
          <button type="button" className="reparto-modal-fondo" aria-label="Cerrar" onClick={() => setPagoDe(null)} />
          <form className="reparto-sheet" onSubmit={registrarPago}>
            <div className="reparto-sheet-head">
              <div>
                <small>{pagoDe.carro} · {fmtFecha(pagoDe.fecha)}</small>
                <h2 id="pago-titulo">Registrar pago del carro</h2>
              </div>
              <button type="button" className="reparto-sheet-close" onClick={() => setPagoDe(null)} aria-label="Cerrar">×</button>
            </div>
            <p className="reparto-sheet-saldo">Monto a pagar (día siguiente de la entrega): <strong>{money(pagoDe.monto_vendido)}</strong></p>
            {pagoDe.vencida && <div className="alert alert-warning">Este pago estaba programado para el {fmtFecha(pagoDe.fecha_pago)}.</div>}
            <label className="reparto-campo">
              <span>Método de pago</span>
              <select value={metodoId} onChange={(e) => setMetodoId(e.target.value)} required>
                <option value="">Selecciona…</option>
                {metodos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </label>
            <div className="reparto-sheet-acciones">
              <button type="button" className="reparto-btn reparto-btn-sec" onClick={() => setPagoDe(null)}>Cancelar</button>
              <button type="submit" className="reparto-btn reparto-btn-ok" disabled={guardandoPago}>
                {guardandoPago ? 'Guardando…' : 'Confirmar pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
