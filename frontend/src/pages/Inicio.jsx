import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const MODULES = [
  { id: 'pedidos', title: 'Pedidos', desc: 'Cada pedido, en su lugar.', color: 'blue' },
  { id: 'cuadro', title: 'Cuadro diario', desc: 'Clientes, productos y pago por día.', color: 'green' },
  { id: 'pagos', title: 'Pagos', desc: 'Pagos y adelantos al día.', color: 'green' },
  { id: 'clientes', title: 'Clientes', desc: 'Historial de ventas de cada cliente.', color: 'purple' },
  { id: 'productos', title: 'Productos', desc: 'Precios, stock y unidades por caja.', color: 'orange' },
  { id: 'facturas', title: 'Facturación', desc: 'Facturas del día listas para imprimir.', color: 'blue' },
  { id: 'retorno', title: 'Retorno de carro', desc: 'Carros, cajas, retorno y pagos.', color: 'pink' },
];
export default function Inicio({ go }) {
  const [reports, setReports] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError(false);
    Promise.all([api.get('/facturas/reportes/vencidas'), api.get('/facturas/reportes/proximas')])
      .then(([v, p]) => { if (live) setReports({ vencidas: v.filas.length, proximas: p.filas.length }); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [attempt]);
  const date = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return (
    <div className="home-page">
      <section className="welcome">
        <div><p className="eyebrow">TU NEGOCIO, EN ORDEN</p><h1>Todo listo para un gran día<span>.</span></h1><p className="welcome-copy">Un vistazo a tu panadería. Todo lo que necesitas, a mano.</p></div>
        <span className="date-pill">{date}</span>
      </section>
      <div className="overview-grid">
        <section className="daily-card">
          <div className="daily-content"><span className="section-tag"><span /> EL DÍA A DÍA</span><h2>Buenas cuentas.<br />Mejores días.</h2><p>Revisa lo vendido, lo cobrado y lo que<br className="desktop-break" /> queda pendiente en tu caja.</p><button className="btn btn-primary" onClick={() => go('caja')}>Ver caja del día <Icon name="arrow" /></button></div>
          <div className="bread-art" aria-hidden="true"><div className="bread-shadow"/><div className="loaf"><i/><i/><i/></div><span className="bread-caption">Hecho con dedicación</span></div>
        </section>
        <section className="billing-card" aria-label="Resumen de facturas"><div className="card-heading"><span className="icon-tile blue"><Icon name="facturas" /></span><h2>Facturas a la vista</h2></div>
          <p className="muted">Un pequeño vistazo a tus cobros.</p>
          <div aria-live="polite">
            {error ? <div className="report-error"><p>No pudimos cargar el resumen.</p><button className="text-button" onClick={() => setAttempt((n) => n + 1)}>Volver a intentar</button></div> : <div className="report-counts"><button onClick={() => go('facturas')}><strong>{reports?.vencidas ?? '—'}</strong><span><i className="status-dot orange"/>Vencidas</span></button><button onClick={() => go('facturas')}><strong>{reports?.proximas ?? '—'}</strong><span><i className="status-dot blue"/>Próximas</span></button>{!reports && <span className="sr-only">Cargando resumen</span>}</div>}
          </div>
          <button className="report-link" onClick={() => go('facturas')}>Ver facturación <Icon name="arrow" /></button>
        </section>
      </div>
      <section className="modules-section" aria-labelledby="modules-title"><div className="section-heading"><div><h2 id="modules-title">Tu panadería, a un toque</h2><p className="muted">Menos vueltas. Más tiempo para lo que importa.</p></div><span className="section-label">ACCESOS RÁPIDOS</span></div>
        <div className="module-grid">{MODULES.map((m) => <button key={m.id} className="module-card" onClick={() => go(m.id)}><span className={`icon-tile ${m.color}`}><Icon name={m.id}/></span><span className="module-text"><strong>{m.title}</strong><span>{m.desc}</span></span><Icon name="arrow" className="module-arrow"/></button>)}</div>
      </section>
      <section className="quick-note"><span className="icon-tile orange"><Icon name="plus" /></span><div><strong>Deja la siguiente factura lista.</strong><p>Crea una factura y continúa con tu día.</p></div><button className="btn btn-default" onClick={() => go('facturas', { nuevo: true })}>Nueva factura <Icon name="plus" /></button></section>
    </div>
  );
}
