import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, fecha, montoEnLetras, ESTADO_LABEL } from '../lib/format.js';

// Vista de impresión de la factura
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
      <button type="button" className="btn btn-info hidden-print btn-lg" onClick={onVolver}>
        <i className="glyphicon glyphicon-chevron-left"></i> Volver
      </button>
      <button type="button" className="btn btn-primary hidden-print btn-lg hspacer-lg" onClick={() => window.print()}>
        <i className="glyphicon glyphicon-print"></i> Imprimir
      </button>

      <div style={{ margin: '30px 0 40px' }}>
        <h1 style={{ margin: 0 }}>🍞 Panadería Pivalsan</h1>
      </div>

      <div style={{ fontWeight: 'bold', fontSize: 16 }}>
        <p>Factura N° {f.codigo}</p>
        <p>Cliente: {f.cliente}</p>
        {f.contacto && <p>Contacto: {f.contacto}{f.cargo ? ` (${f.cargo})` : ''}</p>}
        {f.direccion && <p>Dirección: {f.direccion}{f.ciudad ? `, ${f.ciudad}` : ''}{f.pais ? `, ${f.pais}` : ''}</p>}
        {(f.telefono || f.email) && <p>Teléfono / Email: {[f.telefono, f.email].filter(Boolean).join(' · ')}</p>}
        <p>Fecha de vencimiento: {fecha(f.fecha_vencimiento)} &nbsp; Estado: {ESTADO_LABEL[f.estado]}</p>
      </div>

      <div className="vspacer-lg"></div>

      <table className="table table-hover table-bordered">
        <thead>
          <tr className="active">
            <th className="text-center text-primary">Descripción</th>
            <th className="text-center text-primary">Precio unitario</th>
            <th className="text-center text-primary">Cantidad</th>
            <th className="text-center text-primary">Importe</th>
          </tr>
        </thead>
        <tbody>
          {f.items.map((i) => (
            <tr key={i.id}>
              <td className="text-left">{i.producto}</td>
              <td className="text-right">{money(i.precio_unitario)}</td>
              <td className="text-right">{Number(i.cantidad)}</td>
              <td className="text-right">{money(i.precio)}</td>
            </tr>
          ))}

          {(conDesc && conImp) && (
            <>
              <tr className="active"><td colSpan="4"></td></tr>
              <tr><th colSpan="3" className="text-right">Subtotal</th><th className="text-right active">{money(f.subtotal)}</th></tr>
            </>
          )}
          {conDesc && (
            <tr><th colSpan="3" className="text-right">Descuento ({Number(f.descuento)}%)</th><th className="text-right active">({money(f.monto_descuento)})</th></tr>
          )}
          {conImp && (
            <tr><th colSpan="3" className="text-right">Impuesto ({Number(f.impuesto)}%)</th><th className="text-right active">{money(f.monto_impuesto)}</th></tr>
          )}

          <tr className="active"><td colSpan="4"></td></tr>
          <tr className="active"><th colSpan="3" className="text-right">Total</th><th className="text-right">{money(f.total)}</th></tr>
          <tr className="active"><th colSpan="4" className="text-right">{montoEnLetras(f.total)}</th></tr>
        </tbody>
      </table>

      {f.comentarios && <p><strong>Comentarios:</strong> {f.comentarios}</p>}
      <h4 className="text-center"><i>¡Gracias por su preferencia!</i></h4>
    </>
  );
}
