import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, montoEnLetras, ESTADO_LABEL } from '../lib/format.js';

// Vista de impresión de la factura en hoja A4 (21 x 29.7 cm)
export default function FacturaImprimible({ id, onVolver }) {
  const [f, setF] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/facturas/${id}`).then(setF).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!f) return <p>Cargando…</p>;

  const conDesc = Number(f.descuento) !== 0;
  const conImp = Number(f.impuesto) !== 0;

  return (
    <>
      <div className="hidden-print barra-impresion">
        <button type="button" className="btn btn-info btn-lg" onClick={onVolver}>
          <i className="glyphicon glyphicon-chevron-left"></i> Volver
        </button>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
          <i className="glyphicon glyphicon-print"></i> Imprimir en A4
        </button>
      </div>

      <article className="factura-a4">
        <header className="factura-cabecera">
          <div className="factura-marca">
            <div className="factura-logo" aria-hidden="true">🥖</div>
            <div>
              <h1>Panadería Pivalsan</h1>
              <p>Panadería y pastelería artesanal · Tacna, Perú</p>
            </div>
          </div>
          <div className="factura-numero">
            <span>FACTURA</span>
            <strong>{f.codigo}</strong>
            <em className={`factura-estado estado-${f.estado}`}>{ESTADO_LABEL[f.estado]}</em>
          </div>
        </header>

        <section className="factura-datos">
          <div className="factura-bloque">
            <h2>Datos de factura</h2>
            <table>
              <tbody>
                <tr><th>Cliente</th><td>{f.cliente}</td></tr>
                {f.contacto && <tr><th>Contacto</th><td>{f.contacto}{f.cargo ? ` (${f.cargo})` : ''}</td></tr>}
                {f.direccion && <tr><th>Dirección</th><td>{[f.direccion, f.ciudad, f.pais].filter(Boolean).join(', ')}</td></tr>}
                {(f.telefono || f.email) && <tr><th>Teléfono / Email</th><td>{[f.telefono, f.email].filter(Boolean).join(' · ')}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="factura-bloque factura-bloque-der">
            <h2>Datos de emisión</h2>
            <table>
              <tbody>
                <tr><th>Fecha</th><td>{fecha(f.fecha_vencimiento)}</td></tr>
                {f.fecha_emision && <tr><th>Emitida</th><td>{fecha(f.fecha_emision)}</td></tr>}
                <tr><th>Descuento aplicado</th><td>{conDesc ? `Sí (${Number(f.descuento)}%)` : 'No'}</td></tr>
                {conImp && <tr><th>Impuesto</th><td>{Number(f.impuesto)}%</td></tr>}
                <tr><th>Moneda</th><td>Soles (S/)</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <table className="factura-tabla">
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Descripción</th>
              <th className="num">Cantidad</th>
              <th className="num">Precio unitario</th>
              <th className="num">Importe</th>
            </tr>
          </thead>
          <tbody>
            {f.items.map((i, idx) => (
              <tr key={i.id}>
                <td className="num">{idx + 1}</td>
                <td>{i.producto}</td>
                <td className="num">{Number(i.cantidad)}</td>
                <td className="num">{money(i.precio_unitario)}</td>
                <td className="num">{money(i.precio)}</td>
              </tr>
            ))}
            {!f.items.length && <tr><td colSpan="5" className="factura-vacio">Sin productos</td></tr>}
            {f.items.length < 9 && Array.from({ length: 9 - f.items.length }).map((_, i) => (
              <tr key={`v-${i}`} className="factura-fila-vacia"><td colSpan="5">&nbsp;</td></tr>
            ))}
          </tbody>
        </table>

        <section className="factura-resumen">
          <div className="factura-letras">
            <span>Importe en letras</span>
            <strong>{montoEnLetras(f.total)}</strong>
            {f.comentarios && <p><strong>Comentarios:</strong> {f.comentarios}</p>}
          </div>
          <table className="factura-totales">
            <tbody>
              <tr><th>Subtotal</th><td>{money(f.subtotal)}</td></tr>
              <tr><th>Descuento aplicado</th><td>{conDesc ? `-${money(f.monto_descuento)} (${Number(f.descuento)}%)` : 'No'}</td></tr>
              {conImp && <tr><th>Impuesto ({Number(f.impuesto)}%)</th><td>{money(f.monto_impuesto)}</td></tr>}
              <tr className="factura-total-final"><th>TOTAL</th><td>{money(f.total)}</td></tr>
            </tbody>
          </table>
        </section>

        <footer className="factura-pie">
          <p>¡Gracias por su preferencia!</p>
          <span>Panadería Pivalsan · Hecho con dedicación</span>
        </footer>
      </article>
    </>
  );
}
