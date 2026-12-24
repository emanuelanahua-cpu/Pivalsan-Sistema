import { useEffect, useRef, useState } from 'react';
import Inicio from './pages/Inicio.jsx';
import Caja from './pages/Caja.jsx';
import Pedidos from './pages/Pedidos.jsx';
import Reparto from './pages/Reparto.jsx';
import Acceso from './pages/Acceso.jsx';
import Produccion from './pages/Produccion.jsx';
import Pagos from './pages/Pagos.jsx';
import Clientes from './pages/Clientes.jsx';
import Productos from './pages/Productos.jsx';
import Facturas from './pages/Facturas.jsx';
import CuadroDiario from './pages/CuadroDiario.jsx';
import RetornoCarro from './pages/RetornoCarro.jsx';
import Trabajadores from './pages/Trabajadores.jsx';
import Icon from './components/Icon.jsx';
import CroissantLoader from './components/CroissantLoader.jsx';

const TABS = [
  { id: 'inicio', label: 'Inicio', Component: Inicio },
  { id: 'caja', label: 'Caja y cierres', Component: Caja },
  { id: 'pedidos', label: 'Pedidos', Component: Pedidos },
  { id: 'cuadro', label: 'Cuadro diario', Component: CuadroDiario },
  { id: 'reparto', label: 'Reparto', Component: Reparto },
  { id: 'retorno', label: 'Retorno de carro', Component: RetornoCarro },
  { id: 'pagos', label: 'Pagos', Component: Pagos },
  { id: 'clientes', label: 'Clientes', Component: Clientes },
  { id: 'productos', label: 'Productos', Component: Productos },
  { id: 'facturas', label: 'Facturación', Component: Facturas },
  { id: 'trabajadores', label: 'Trabajadores', Component: Trabajadores },
];

export default function App() {
  // Ruta especial para el celular: http://IP:3000/reparto (sin menú lateral)
  if (/\/reparto\/?$/.test(window.location.pathname)) {
    return <AccesoMovil />;
  }
  return <AppShell />;
}

function AccesoMovil() {
  const [sesion, setSesion] = useState(null);

  if (!sesion) {
    return <Acceso onEntrar={(datos) => setSesion(datos)} />;
  }
  const cambiarArea = () => setSesion(null);
  if (sesion.area === 'produccion') {
    return <Produccion pin={sesion.pin} onCambiarArea={cambiarArea} />;
  }
  return <Reparto repartidor={sesion.repartidor} onCambiarArea={cambiarArea} />;
}

function AppShell() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('pivalsan-theme');
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
    } catch { /* Storage can be unavailable in private browsing. */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('pivalsan-theme', dark ? 'dark' : 'light'); } catch { /* Keep the toggle usable without storage. */ }
  }, [dark]);
  const [tab, setTab] = useState('inicio');
  const [abierto, setAbierto] = useState(false);
  const [params, setParams] = useState({});
  const [nav, setNav] = useState(0);
  const main = useRef(null);
  const [transitioning, setTransitioning] = useState(true);
  useEffect(() => {
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650;
    const timer = window.setTimeout(() => {
      setTransitioning(false);
      if (nav > 0) main.current?.focus({ preventScroll: true });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [nav]);
  const active = TABS.find((t) => t.id === tab);
  const Active = active.Component;
  const go = (id, p = {}) => {
    if (!TABS.some((t) => t.id === id)) return;
    setTransitioning(true);
    setTab(id); setParams(p); setNav((n) => n + 1); setAbierto(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="ios-app">
      <a className="skip-link" href="#contenido">Ir al contenido</a>
      <aside className="sidebar hidden-print">
        <button className="brand" onClick={() => go('inicio')} aria-label="Panadería Pivalsan, ir al inicio">
          <span className="brand-mark"><Icon name="productos" /></span>
          <span><strong>Pivalsan</strong><small>PANADERÍA</small></span>
        </button>
        <button className="menu-toggle" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-controls="menu-principal" aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}><Icon name={abierto ? 'close' : 'menu'} /></button>
        <nav id="menu-principal" className={`sidebar-nav ${abierto ? 'is-open' : ''}`} aria-label="Navegación principal" onKeyDown={(e) => { if (e.key === 'Escape') { setAbierto(false); document.querySelector('.menu-toggle')?.focus(); } }}>
          <p className="nav-caption">MI PANADERÍA</p>
          {TABS.map((t) => <button key={t.id} className={`nav-item ${tab === t.id ? 'is-active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}><Icon name={t.id} /><span>{t.label}</span>{tab === t.id && <span className="nav-dot" />}</button>)}
        </nav>
        <div className="sidebar-footer"><span className="avatar">P</span><span><strong>Panadería Pivalsan</strong><small>Hecho con dedicación</small></span></div>
      </aside>
      <div className="workspace">
        <header className="topbar hidden-print"><span>Mi panadería <span className="breadcrumb-divider">/</span> <strong>{active.label}</strong></span><div className="topbar-actions"><span className="workspace-badge"><Icon name="productos" /> Un buen día comienza aquí</span><button type="button" className="theme-toggle" aria-label="Modo oscuro" aria-pressed={dark} title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"} onClick={() => setDark((value) => !value)}><Icon name={dark ? "sun" : "moon"} /><span>{dark ? "Modo claro" : "Modo oscuro"}</span></button></div></header>
        <main id="contenido" ref={main} tabIndex={-1} className="page-content page-stage" aria-busy={transitioning}>
          {transitioning && <CroissantLoader key={nav} label={active.label} />}
          <div className={transitioning ? 'page-view is-transitioning' : 'page-view'}><Active key={nav} go={go} params={params} /></div>
        </main>
        <footer className="page-footer hidden-print">Panadería Pivalsan <span>·</span> Cada detalle cuenta.</footer>
      </div>
    </div>
  );
}
