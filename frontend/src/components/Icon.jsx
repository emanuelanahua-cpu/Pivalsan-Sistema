const paths = {
  inicio: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></>,
  caja: <><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18M7 15h4m6 0h.01"/></>,
  pedidos: <><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/></>,
  pagos: <><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/></>,
  clientes: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 4v2"/></>,
  productos: <><path d="M5 11a5 5 0 0 1 0-10h14a5 5 0 0 1 0 10v9H5Z" transform="translate(0 2) scale(1 .9)"/><path d="m9 7 2 3m3-3 2 3"/></>,
  facturas: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2ZM9 8h6m-6 4h6"/></>,
  cuadro: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4m8-4v4M7 13h4m-4 4h7m4-4h-2m2 4h-2"/></>,
  'reportes-facturas': <><path d="M4 3v18h17M9 16v-5m5 5V7m5 9V4"/></>,
  precios: <><path d="M3 3h8l10 10-8 8L3 11Z"/><circle cx="7.5" cy="7.5" r=".8"/></>,
  retorno: <><path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 4 6 7l3 3"/></>,
  trabajadores: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2"/><path d="M16 11h5m-2.5-2.5v5"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z"/>,
  arrow: <g transform="rotate(-35 12 12)"><rect x="2" y="8" width="20" height="8" rx="4" fill="#e3ad62" stroke="#9c622c" strokeWidth="1.2"/><path d="m7 9 2 3m3-3 2 3m3-3 2 3" stroke="#fff0c6" strokeWidth="1.8"/></g>, plus: <path d="M12 5v14M5 12h14"/>,
  reparto: <><path d="M3 7h11v8H3zM14 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></>,
  cambiar: <><path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>, close: <path d="m6 6 12 12M6 18 18 6"/>,
};
export default function Icon({ name, className = '' }) {
  return <svg className={`app-icon ${className}`} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.inicio}</svg>;
}
