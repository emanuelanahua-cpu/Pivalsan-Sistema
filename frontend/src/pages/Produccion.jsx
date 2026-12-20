import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

export default function Produccion({ pin, onCambiarArea }) {
  const [productos, setProductos] = useState([]);
  const [hoy, setHoy] = useState([]);
  const [cantidades, setCantidades] = useState({});
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async (silencioso = false) => {
    if (silencioso) setRefrescando(true);
    else setCargando(true);
    setError('');
    try {
      const [prods, hoyLista] = await Promise.all([
        api.produccion.productos(pin),
        api.produccion.hoy(pin),
      ]);
      setProductos(prods);
      setHoy(hoyLista);
    } catch (e) {
      setError(e.message || 'No se pudo cargar la producción.');
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [pin]);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!aviso) return undefined;
    const t = window.setTimeout(() => setAviso(''), 3500);
    return () => window.clearTimeout(t);
  }, [aviso]);

  const cambiar = (id, delta) => {
    setCantidades((prev) => {
      const siguiente = Math.max(0, Math.min(1000000, (prev[id] || 0) + delta));
      if (siguiente === 0) {
        const copia = { ...prev };
        delete copia[id];
        return copia;
      }
      return { ...prev, [id]: siguiente };
    });
  };

  const totalUnidades = useMemo(
    () => Object.values(cantidades).reduce((acc, n) => acc + n, 0),
    [cantidades]
  );

  const guardar = async () => {
    const items = Object.entries(cantidades)
      .filter(([, cantidad]) => cantidad > 0)
      .map(([id, cantidad]) => ({ producto_id: Number(id), cantidad }));
    if (!items.length) {
      setError('Agrega al menos un producto con su cantidad.');
      return;
    }
    setGuardando(true);
    setError('');
    try {
      const res = await api.produccion.agregar(pin, items);
      setCantidades({});
      setAviso(`Producción guardada (${res.productos?.length || items.length} productos)`);
      await cargar(true);
    } catch (e) {
      setError(e.message || 'No se pudo guardar la producción.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="reparto-root reparto-standalone">
      <div className="reparto-shell">
        <header className="reparto-header">
          <span className="reparto-brand"><Icon name="productos" /></span>
          <div className="reparto-titulo">
            <strong>Producción</strong>
            <small>Panadería Pivalsan · {new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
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
            aria-label="Actualizar producción"
            title="Actualizar"
          >
            <Icon name="refresh" />
          </button>
        </header>

        {aviso && <div className="reparto-aviso" role="status">{aviso}</div>}
        {error && <div className="reparto-error" role="alert">{error} <button type="button" onClick={() => setError('')}>Cerrar</button></div>}

        {cargando ? (
          <div className="reparto-vacio">Cargando productos…</div>
        ) : (
          <>
            <section className="prod-seccion">
              <h2>Producción de hoy</h2>
              {hoy.length ? (
                <div className="prod-hoy">
                  {hoy.map((h) => (
                    <div key={h.producto_id} className="prod-hoy-item">
                      <span>{h.producto}</span>
                      <strong>+{h.cantidad}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="prod-vacio-hoy">Todavía no se registró producción hoy.</p>
              )}
            </section>

            <section className="prod-seccion">
              <h2>Agregar producción</h2>
              <div className="prod-lista">
                {productos.map((p) => {
                  const cant = cantidades[p.id] || 0;
                  return (
                    <div key={p.id} className={`prod-card ${cant > 0 ? 'is-activo' : ''}`}>
                      <div className="prod-info">
                        <strong>{p.nombre}</strong>
                        <small>Stock actual: {p.stock}</small>
                      </div>
                      <div className="prod-stepper">
                        <button type="button" onClick={() => cambiar(p.id, -1)} disabled={cant <= 0} aria-label={`Quitar uno de ${p.nombre}`}>−</button>
                        <span aria-live="polite">{cant}</span>
                        <button type="button" onClick={() => cambiar(p.id, 1)} aria-label={`Agregar uno de ${p.nombre}`}>+</button>
                      </div>
                    </div>
                  );
                })}
                {!productos.length && <div className="reparto-vacio">No hay productos activos.</div>}
              </div>
            </section>

            <div className="prod-guardar-wrap">
              <button
                type="button"
                className="reparto-btn reparto-btn-ok"
                onClick={guardar}
                disabled={guardando || totalUnidades <= 0}
              >
                {guardando ? 'Guardando…' : `Guardar producción${totalUnidades > 0 ? ` (+${totalUnidades})` : ''}`}
              </button>
              <p>Al guardar, las cantidades se suman al stock automáticamente.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
