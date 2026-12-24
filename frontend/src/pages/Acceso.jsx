import { useState } from 'react';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const AREAS = [
  { id: 'reparto', titulo: 'Reparto', texto: 'Pedidos, entregas y cobros', icono: 'reparto' },
  { id: 'produccion', titulo: 'Producción', texto: 'Stock y producción del día', icono: 'productos' },
];

export default function Acceso({ onEntrar }) {
  const [area, setArea] = useState(null);
  const [modo, setModo] = useState('repartidor'); // repartidor | encargado (solo Reparto)
  const [pin, setPin] = useState('');
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [validando, setValidando] = useState(false);

  const elegir = (id) => {
    setArea(id);
    setModo(id === 'reparto' ? 'repartidor' : 'encargado');
    setPin('');
    setUsuario('');
    setClave('');
    setError('');
  };

  const cambiarModo = (nuevo) => {
    setModo(nuevo);
    setError('');
  };

  const entrar = async (e) => {
    e.preventDefault();
    if (!area) return;
    setValidando(true);
    setError('');
    try {
      if (area === 'reparto' && modo === 'repartidor') {
        if (!usuario.trim() || !clave.trim()) { setError('Escribe tu nombre y tu clave.'); setValidando(false); return; }
        const r = await api.validarRepartidor(usuario.trim(), clave.trim());
        onEntrar({ area: 'reparto', pin: '', repartidor: r.repartidor });
        return;
      }
      if (!pin.trim()) { setError('Ingresa el PIN.'); setValidando(false); return; }
      await api.validarAcceso(area, pin.trim());
      onEntrar({ area, pin: pin.trim(), repartidor: null });
    } catch (err) {
      setError(err.message || 'No se pudo ingresar');
      setPin('');
      setClave('');
    } finally {
      setValidando(false);
    }
  };

  const esRepartidorPropio = area === 'reparto' && modo === 'repartidor';

  const areaActual = AREAS.find((a) => a.id === area);

  return (
    <div className="reparto-root reparto-standalone">
      <div className="reparto-shell">
        <header className="reparto-header">
          <span className="reparto-brand"><Icon name="productos" /></span>
          <div className="reparto-titulo">
            <strong>Pivalsan</strong>
            <small>Elige tu área de trabajo</small>
          </div>
        </header>

        {!area ? (
          <div className="acceso-opciones">
            {AREAS.map((a) => (
              <button key={a.id} type="button" className="acceso-card" onClick={() => elegir(a.id)}>
                <span className="acceso-icono"><Icon name={a.icono} /></span>
                <span className="acceso-texto">
                  <strong>{a.titulo}</strong>
                  <small>{a.texto}</small>
                </span>
                <span className="acceso-flecha">›</span>
              </button>
            ))}
          </div>
        ) : (
          <form className="acceso-pin" onSubmit={entrar}>
            <button type="button" className="acceso-volver" onClick={() => setArea(null)}>‹ Cambiar área</button>
            <span className="acceso-icono grande"><Icon name={areaActual.icono} /></span>
            <h1>{esRepartidorPropio ? 'Ingresar como repartidor' : `Ingresar a ${areaActual.titulo}`}</h1>
            {area === 'reparto' ? (
              <div className="acceso-modos" role="tablist" aria-label="Tipo de acceso">
                <button type="button" role="tab" aria-selected={modo === 'repartidor'} className={modo === 'repartidor' ? 'is-active' : ''} onClick={() => cambiarModo('repartidor')}>Repartidor</button>
                <button type="button" role="tab" aria-selected={modo === 'encargado'} className={modo === 'encargado' ? 'is-active' : ''} onClick={() => cambiarModo('encargado')}>Encargado (PIN)</button>
              </div>
            ) : null}
            {esRepartidorPropio ? (
              <>
                <p>Entra con tu nombre y tu clave personal.</p>
                <input type="text" autoComplete="username" autoFocus value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="Tu nombre o usuario" aria-label="Nombre o usuario del repartidor" />
                <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="Tu clave" aria-label="Clave del repartidor" style={{ marginTop: 10 }} />
              </>
            ) : (
              <>
                <p>Escribe el PIN de {areaActual.titulo.toLowerCase()} para continuar.</p>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  maxLength={12}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="PIN"
                  aria-label={`PIN de ${areaActual.titulo}`}
                />
              </>
            )}
            {error && <div className="reparto-error" role="alert">{error}</div>}
            <button type="submit" className="reparto-btn reparto-btn-ok acceso-entrar" disabled={validando || (esRepartidorPropio ? (!usuario.trim() || !clave.trim()) : !pin)}>
              {validando ? 'Verificando…' : 'Entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
