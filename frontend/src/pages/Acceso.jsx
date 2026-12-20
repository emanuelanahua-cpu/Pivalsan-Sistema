import { useState } from 'react';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const AREAS = [
  { id: 'reparto', titulo: 'Reparto', texto: 'Pedidos, entregas y cobros', icono: 'reparto' },
  { id: 'produccion', titulo: 'Producción', texto: 'Stock y producción del día', icono: 'productos' },
];

export default function Acceso({ onEntrar }) {
  const [area, setArea] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [validando, setValidando] = useState(false);

  const elegir = (id) => {
    setArea(id);
    setPin('');
    setError('');
  };

  const entrar = async (e) => {
    e.preventDefault();
    if (!area) return;
    if (!pin.trim()) { setError('Ingresa el PIN.'); return; }
    setValidando(true);
    setError('');
    try {
      await api.validarAcceso(area, pin.trim());
      onEntrar(area, pin.trim());
    } catch (err) {
      setError(err.message || 'PIN incorrecto');
      setPin('');
    } finally {
      setValidando(false);
    }
  };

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
            <h1>Ingresar a {areaActual.titulo}</h1>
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
            {error && <div className="reparto-error" role="alert">{error}</div>}
            <button type="submit" className="reparto-btn reparto-btn-ok acceso-entrar" disabled={validando || !pin}>
              {validando ? 'Verificando…' : 'Entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
