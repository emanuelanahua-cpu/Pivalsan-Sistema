import { useEffect, useId, useMemo, useRef, useState } from 'react';

// Selector con búsqueda y lista desplazable. Se usa cuando hay muchos
// clientes y un <select> normal se vuelve incómodo.
export default function BuscadorSelect({
  options = [],
  value,
  onChange,
  placeholder = '-- Seleccionar --',
  ariaLabel = 'Buscar',
  emptyMessage = 'Sin resultados',
  clearLabel = 'Quitar selección',
  id
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const contenedor = useRef(null);
  const autoId = useId();
  const inputId = id || `buscador-${autoId}`;

  const seleccionada = options.find((o) => String(o.value) === String(value));

  const normalizar = (s) =>
    String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const filtradas = useMemo(() => {
    const q = normalizar(texto.trim());
    if (!q) return options;
    return options.filter((o) => normalizar(o.label).includes(q));
  }, [options, texto]);

  useEffect(() => {
    const fuera = (e) => {
      if (contenedor.current && !contenedor.current.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  useEffect(() => { setActivo(0); }, [texto, abierto]);

  const abrir = () => {
    setAbierto(true);
    setTexto('');
  };

  const elegir = (opcion) => {
    onChange(opcion.value);
    setTexto('');
    setAbierto(false);
  };

  const alTeclear = (e) => {
    const { key } = e;
    if (key === 'ArrowDown') {
      e.preventDefault();
      setAbierto(true);
      setActivo((i) => Math.min(i + 1, filtradas.length - 1));
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      setActivo((i) => Math.max(i - 1, 0));
    } else if (key === 'Enter') {
      e.preventDefault();
      if (abierto && filtradas[activo]) elegir(filtradas[activo]);
    } else if (key === 'Escape') {
      setAbierto(false);
    }
  };

  const valorVisible = abierto ? texto : (seleccionada ? seleccionada.label : '');

  return (
    <div className="buscador-select" ref={contenedor}>
      <div className="buscador-campo">
        <input
          id={inputId}
          type="text"
          className="form-control buscador-input"
          value={valorVisible}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={abierto}
          aria-controls={`${inputId}-lista`}
          aria-autocomplete="list"
          aria-activedescendant={abierto && filtradas[activo] ? `${inputId}-op-${activo}` : undefined}
          onFocus={abrir}
          onClick={() => { if (!abierto) abrir(); }}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            if (seleccionada) onChange('');
          }}
          onKeyDown={alTeclear}
        />
        {seleccionada && !abierto ? (
          <button
            type="button"
            className="buscador-limpiar"
            aria-label={clearLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { onChange(''); setTexto(''); }}
          >
            ×
          </button>
        ) : null}
      </div>

      {abierto && (
        <div className="buscador-lista" id={`${inputId}-lista`} role="listbox" aria-label={ariaLabel}>
          {filtradas.length ? (
            filtradas.map((opcion, i) => (
              <button
                key={opcion.value}
                id={`${inputId}-op-${i}`}
                type="button"
                role="option"
                aria-selected={String(opcion.value) === String(value)}
                className={`buscador-opcion ${i === activo ? 'is-active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActivo(i)}
                onClick={() => elegir(opcion)}
              >
                {opcion.label}
              </button>
            ))
          ) : (
            <p className="buscador-vacio">{emptyMessage}</p>
          )}
        </div>
      )}
    </div>
  );
}
