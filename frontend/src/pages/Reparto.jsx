import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { money, ESTADO_PAGO_CLASE, ESTADO_PAGO_LABEL } from '../lib/format.js';
import Icon from '../components/Icon.jsx';

const ESTADOS = {
  reservado: 'Reservado',
  en_preparacion: 'En preparación',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

const hoyLocal = () => new Date().toLocaleDateString('en-CA');

const fechaBonita = (valor) => {
  if (!valor) return '';
  const texto = String(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    const [y, m, d] = texto.split('-');
    return `${d}/${m}/${y}`;
  }
  // Las fechas de entrega se guardan como medianoche; mostrar solo el día.
  if (/^\d{4}-\d{2}-\d{2}[ T]00:00:00(\.0+)?$/.test(texto)) {
    const [y, m, d] = texto.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(texto.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return texto;
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' }) +
    ' ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
};

const soloDigitos = (tel) => String(tel || '').replace(/\D/g, '');

function telefonoWhatsapp(tel) {
  const d = soloDigitos(tel);
  if (!d) return '';
  return d.length === 9 ? `51${d}` : d;
}

export default function Reparto({ onCambiarArea, repartidor } = {}) {
  const esPantallaCompleta = /\/reparto\/?$/.test(window.location.pathname);
  const [pedidos, setPedidos] = useState([]);
  const [metodos, setMetodos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [busqueda, setBusqueda] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const [expandido, setExpandido] = useState(null);
  const [cobrar, setCobrar] = useState(null);
  const [metodoId, setMetodoId] = useState('');
  const [monto, setMonto] = useState('');
  const [guardandoPago, setGuardandoPago] = useState(false);
  const [red, setRed] = useState(null);
  const avisoTimer = useRef(null);

  const mostrarAviso = useCallback((texto) => {
    setAviso(texto);
    window.clearTimeout(avisoTimer.current);
    avisoTimer.current = window.setTimeout(() => setAviso(''), 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(avisoTimer.current), []);

  const cargar = useCallback(async (silencioso = false) => {
    if (silencioso) setRefrescando(true);
    else setCargando(true);
    setError('');
    try {
      const filtroRep = repartidor?.id ? `&repartidor_id=${repartidor.id}` : '';
      const [lista, mets] = await Promise.all([
        api.get(`/pedidos/reparto?filtro=todos${filtroRep}`),
        api.get('/metodos-pago'),
      ]);
      setPedidos(lista);
      setMetodos(mets);
    } catch (e) {
      setError(e.message || 'No se pudieron cargar los pedidos.');
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [repartidor?.id]);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!esPantallaCompleta) return;
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') return;
    api.get('/red').then(setRed).catch(() => {});
  }, [esPantallaCompleta]);

  const hoy = hoyLocal();

  const esDeHoy = (p) => {
    const fecha = (p.fecha_entrega || p.fecha_pedido || '').slice(0, 10);
    if (p.fecha_entrega) return fecha === hoy;
    return (p.fecha_pedido || '').slice(0, 10) === hoy;
  };

  const pendientes = useMemo(
    () => pedidos.filter((p) => p.estado === 'reservado' || p.estado === 'en_preparacion'),
    [pedidos]
  );
  const deHoy = useMemo(() => pedidos.filter(esDeHoy), [pedidos, hoy]);

  const listaFiltrada = useMemo(() => {
    let base;
    if (filtro === 'pendientes') base = pedidos.filter((p) => p.estado === 'reservado' || p.estado === 'en_preparacion');
    else if (filtro === 'hoy') base = pedidos.filter(esDeHoy);
    else base = pedidos;
    const q = busqueda.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) =>
      String(p.cliente || '').toLowerCase().includes(q) ||
      String(p.telefono || '').toLowerCase().includes(q) ||
      String(p.pedido_id).includes(q)
    );
  }, [pedidos, filtro, busqueda, hoy]);

  const cambiarEstado = async (pedido, estado) => {
    if (estado === 'cancelado' && !window.confirm(`¿Cancelar el pedido #${pedido.pedido_id} de ${pedido.cliente}?`)) return;
    setOcupado(pedido.pedido_id);
    setError('');
    try {
      await api.patch(`/pedidos/${pedido.pedido_id}/estado`, { estado });
      mostrarAviso(`Pedido #${pedido.pedido_id}: ${ESTADOS[estado]}`);
      await cargar(true);
    } catch (e) {
      setError(e.message || 'No se pudo actualizar el pedido.');
    } finally {
      setOcupado(null);
    }
  };

  const abrirCobro = (pedido) => {
    setCobrar(pedido);
    setMonto(Number(pedido.saldo) > 0 ? String(Number(pedido.saldo).toFixed(2)) : '');
    setMetodoId(metodos.length ? String(metodos[0].id) : '');
    setError('');
  };

  const registrarPago = async (e) => {
    e.preventDefault();
    if (!cobrar) return;
    const valor = Number(monto);
    if (!(valor > 0)) { setError('Ingresa un monto mayor a 0.'); return; }
    if (!metodoId) { setError('Selecciona el método de pago.'); return; }
    setGuardandoPago(true);
    setError('');
    try {
      await api.post('/pagos', {
        pedido_id: cobrar.pedido_id,
        metodo_pago_id: Number(metodoId),
        usuario_id: 1,
        monto: valor,
      });
      const nombre = cobrar.cliente;
      setCobrar(null);
      mostrarAviso(`Pago registrado para ${nombre}`);
      await cargar(true);
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago.');
    } finally {
      setGuardandoPago(false);
    }
  };

  const copiar = async (texto) => {
    try {
      await navigator.clipboard.writeText(texto);
      mostrarAviso('Dirección copiada');
    } catch {
      mostrarAviso(texto);
    }
  };

  return (
    <div className={`reparto-root ${esPantallaCompleta ? 'reparto-standalone' : ''}`}>
      <div className="reparto-shell">
        <header className="reparto-header">
          <span className="reparto-brand"><Icon name="reparto" /></span>
          <div className="reparto-titulo">
            <strong>{repartidor ? repartidor.nombre : 'Reparto'}</strong>
            <small>{repartidor ? `Repartidor · ${new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}` : `Panadería Pivalsan · ${new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}`}</small>
          </div>
          {onCambiarArea && (
            <button
              type="button"
              className="reparto-refresh"
              onClick={onCambiarArea}
              aria-label="Cambiar área"
              title="Cambiar área"
            >
              <Icon name="cambiar" />
            </button>
          )}
          <button
            type="button"
            className={`reparto-refresh ${refrescando ? 'is-spinning' : ''}`}
            onClick={() => cargar(true)}
            disabled={refrescando || cargando}
            aria-label="Actualizar pedidos"
            title="Actualizar"
          >
            <Icon name="refresh" />
          </button>
        </header>

        {red?.reparto_publico && (
          <div className="reparto-red reparto-red-remota">
            <span>Para repartidores fuera de la empresa (datos móviles):</span>
            <button type="button" onClick={() => copiar(red.reparto_publico)} title="Copiar dirección pública">
              {red.reparto_publico}
            </button>
            <small>Escribe esta dirección en la app Reparto Pivalsan. Funciona desde cualquier lugar con Internet, sin estar en el Wi-Fi de la empresa.</small>
          </div>
        )}
        {red?.reparto?.length > 0 && (
          <div className="reparto-red">
            <span>En la empresa (misma red local):</span>
            {red.reparto.map((url) => (
              <button key={url} type="button" onClick={() => copiar(url)} title="Copiar dirección">
                {url}
              </button>
            ))}
            <small>También abre esta dirección en Safari o Chrome del celular y elige “Agregar a pantalla de inicio”.</small>
          </div>
        )}

        {aviso && <div className="reparto-aviso" role="status">{aviso}</div>}
        {error && <div className="reparto-error" role="alert">{error} <button type="button" onClick={() => setError('')}>Cerrar</button></div>}

        <div className="reparto-filtros" role="tablist" aria-label="Filtrar pedidos">
          <button type="button" role="tab" aria-selected={filtro === 'pendientes'} className={filtro === 'pendientes' ? 'is-active' : ''} onClick={() => setFiltro('pendientes')}>
            Pendientes <span>{pendientes.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={filtro === 'hoy'} className={filtro === 'hoy' ? 'is-active' : ''} onClick={() => setFiltro('hoy')}>
            Hoy <span>{deHoy.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={filtro === 'todos'} className={filtro === 'todos' ? 'is-active' : ''} onClick={() => setFiltro('todos')}>
            Todos <span>{pedidos.length}</span>
          </button>
        </div>

        <div className="reparto-buscador">
          <input
            type="search"
            placeholder="Buscar cliente, teléfono o pedido…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar pedido"
          />
        </div>

        {cargando && <div className="reparto-vacio">Cargando pedidos…</div>}

        {!cargando && !error && !listaFiltrada.length && (
          <div className="reparto-vacio">
            <strong>Sin pedidos para mostrar</strong>
            <span>Cuando haya pedidos pendientes aparecerán aquí.</span>
            <button type="button" className="reparto-btn reparto-btn-sec" onClick={() => cargar(true)}>Actualizar</button>
          </div>
        )}

        <div className="reparto-lista">
          {!cargando && listaFiltrada.map((p) => {
            const ocupadoEste = ocupado === p.pedido_id;
            const items = Array.isArray(p.items) ? p.items : [];
            const expandidoEste = expandido === p.pedido_id;
            const mostrarItems = expandidoEste ? items : items.slice(0, 3);
            const saldo = Number(p.saldo) || 0;
            const wa = telefonoWhatsapp(p.telefono);
            return (
              <article key={p.pedido_id} className={`reparto-card estado-${p.estado}`}>
                <div className="reparto-card-top">
                  <span className="reparto-num">#{p.pedido_id}</span>
                  <span className={`reparto-chip estado-${p.estado}`}>{ESTADOS[p.estado] || p.estado}</span>
                  <span className={`label ${ESTADO_PAGO_CLASE[p.estado_pago] || ''}`}>{ESTADO_PAGO_LABEL[p.estado_pago] || p.estado_pago}</span>
                </div>

                <h3 className="reparto-cliente">{p.cliente}</h3>

                <div className="reparto-meta">
                  {p.fecha_entrega && <span><strong>Entrega:</strong> {fechaBonita(p.fecha_entrega)}</span>}
                  {!p.fecha_entrega && p.fecha_pedido && <span><strong>Pedido:</strong> {fechaBonita(p.fecha_pedido)}</span>}
                  {p.observaciones && <span><strong>Nota:</strong> {p.observaciones}</span>}
                </div>

                {p.telefono && (
                  <div className="reparto-contacto">
                    <span>{p.telefono}</span>
                    <a className="reparto-btn-mini" href={`tel:${soloDigitos(p.telefono)}`}>Llamar</a>
                    {wa && <a className="reparto-btn-mini wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                  </div>
                )}

                <div className="reparto-items">
                  {mostrarItems.map((it, idx) => (
                    <div key={idx} className="reparto-item">
                      <span>{it.producto} <strong>×{it.cantidad}</strong></span>
                      <span>{money(it.subtotal)}</span>
                    </div>
                  ))}
                  {!items.length && <div className="reparto-item"><span>Sin productos registrados</span></div>}
                  {items.length > 3 && (
                    <button type="button" className="reparto-ver-mas" onClick={() => setExpandido(expandidoEste ? null : p.pedido_id)}>
                      {expandidoEste ? 'Ver menos' : `Ver los ${items.length} productos`}
                    </button>
                  )}
                </div>

                <div className="reparto-totales">
                  <div><small>Total</small><strong>{money(p.total)}</strong></div>
                  <div><small>Pagado</small><strong>{money(p.total_pagado)}</strong></div>
                  <div className={saldo > 0 ? 'debe' : 'ok'}><small>Saldo</small><strong>{money(saldo)}</strong></div>
                </div>

                <div className="reparto-acciones">
                  {p.estado === 'reservado' && (
                    <button type="button" className="reparto-btn reparto-btn-sec" disabled={ocupadoEste} onClick={() => cambiarEstado(p, 'en_preparacion')}>
                      En preparación
                    </button>
                  )}
                  {(p.estado === 'reservado' || p.estado === 'en_preparacion') && (
                    <button type="button" className="reparto-btn reparto-btn-ok" disabled={ocupadoEste} onClick={() => cambiarEstado(p, 'entregado')}>
                      {ocupadoEste ? 'Guardando…' : (p.estado === 'en_preparacion' ? 'Marcar entregado' : 'Entregado')}
                    </button>
                  )}
                  {p.estado === 'entregado' && saldo <= 0 && (
                    <div className="reparto-completo">✓ Pedido entregado y pagado</div>
                  )}
                  {p.estado === 'cancelado' && (
                    <button type="button" className="reparto-btn reparto-btn-sec" disabled={ocupadoEste} onClick={() => cambiarEstado(p, 'reservado')}>
                      Reactivar pedido
                    </button>
                  )}
                  {p.estado !== 'cancelado' && saldo > 0.009 && (
                    <button type="button" className="reparto-btn reparto-btn-pago" onClick={() => abrirCobro(p)}>
                      Cobrar {money(saldo)}
                    </button>
                  )}
                  {p.estado !== 'cancelado' && (
                    <button type="button" className="reparto-btn reparto-btn-cancelar" disabled={ocupadoEste} onClick={() => cambiarEstado(p, 'cancelado')}>
                      Cancelar
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {cobrar && (
        <div className="reparto-modal" role="dialog" aria-modal="true" aria-labelledby="reparto-cobrar-titulo">
          <button type="button" className="reparto-modal-fondo" aria-label="Cerrar" onClick={() => setCobrar(null)} />
          <form className="reparto-sheet" onSubmit={registrarPago}>
            <div className="reparto-sheet-head">
              <div>
                <small>Pedido #{cobrar.pedido_id}</small>
                <h2 id="reparto-cobrar-titulo">Cobrar a {cobrar.cliente}</h2>
              </div>
              <button type="button" className="reparto-sheet-close" onClick={() => setCobrar(null)} aria-label="Cerrar">×</button>
            </div>
            <p className="reparto-sheet-saldo">Saldo pendiente: <strong>{money(cobrar.saldo)}</strong></p>
            <label className="reparto-campo">
              <span>Método de pago</span>
              <select value={metodoId} onChange={(e) => setMetodoId(e.target.value)} required>
                <option value="">Selecciona…</option>
                {metodos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </label>
            <label className="reparto-campo">
              <span>Monto (S/)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                required
              />
            </label>
            <div className="reparto-sheet-acciones">
              <button type="button" className="reparto-btn reparto-btn-sec" onClick={() => setCobrar(null)}>Cancelar</button>
              <button type="submit" className="reparto-btn reparto-btn-ok" disabled={guardandoPago}>
                {guardandoPago ? 'Guardando…' : 'Registrar pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
