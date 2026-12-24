// Fecha de hoy en formato YYYY-MM-DD (hora local, no UTC)
export const hoyISO = () => new Date().toLocaleDateString('en-CA');

// Lunes y domingo de la semana que contiene la fecha (YYYY-MM-DD)
export function rangoSemana(fecha) {
  const f = fecha || hoyISO();
  const [y, m, d] = f.split('-').map(Number);
  const dia = new Date(y, m - 1, d).getDay();
  const offset = (dia + 6) % 7;
  const lunes = new Date(y, m - 1, d - offset);
  const domingo = new Date(y, m - 1, d - offset + 6);
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return { desde: iso(lunes), hasta: iso(domingo) };
}

// Primer y último día del mes de una fecha (YYYY-MM-DD)
export function rangoMes(fecha) {
  const f = fecha || hoyISO();
  const [y, m] = f.split('-').map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return {
    desde: `${y}-${String(m).padStart(2, '0')}-01`,
    hasta: `${y}-${String(m).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`,
  };
}

// Formato de moneda en soles
export const money = (n) =>
  'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fecha = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const ESTADO_LABEL = { pendiente: 'Pendiente', pagada: 'Pagada', anulada: 'Anulada' };

// Misma fórmula del backend: total = subtotal * (1 - desc/100) * (1 + imp/100)
export function calcular(items, descuento, impuesto) {
  const subtotal = items.reduce((s, i) => s + (Number(i.precio_unitario) || 0) * (Number(i.cantidad) || 0), 0);
  const montoDesc = subtotal * (Number(descuento) || 0) / 100;
  const montoImp = (subtotal - montoDesc) * (Number(impuesto) || 0) / 100;
  return { subtotal, montoDesc, montoImp, total: subtotal - montoDesc + montoImp };
}

// ---- Monto en letras (en español) ----
const U = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const D = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const C = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
const apocopar = (s) => s.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN');

function menorMil(n) {
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const r = n % 100;
  let s = c ? C[c] : '';
  if (r) {
    if (s) s += ' ';
    if (r < 30) s += U[r];
    else s += D[Math.floor(r / 10)] + (r % 10 ? ' Y ' + U[r % 10] : '');
  }
  return s;
}

function enteroALetras(n) {
  if (n === 0) return 'CERO';
  const mill = Math.floor(n / 1e6);
  const mil = Math.floor((n % 1e6) / 1000);
  const resto = n % 1000;
  const partes = [];
  if (mill) partes.push(mill === 1 ? 'UN MILLÓN' : apocopar(enteroALetras(mill)) + ' MILLONES');
  if (mil) partes.push(mil === 1 ? 'MIL' : apocopar(menorMil(mil)) + ' MIL');
  if (resto) partes.push(menorMil(resto));
  return partes.join(' ');
}

export function montoEnLetras(monto) {
  const total = Math.round(Number(monto || 0) * 100);
  const entero = Math.floor(total / 100);
  const cent = String(total % 100).padStart(2, '0');
  return `SON: ${enteroALetras(entero)} CON ${cent}/100 SOLES`;
}

// ---- Clases Bootstrap 3 (label-*) para los estados ----
export const ESTADO_FACTURA_CLASE = { pendiente: 'label-warning', pagada: 'label-success', anulada: 'label-default' };
export const ESTADO_PAGO_CLASE = { reservado_sin_pago: 'label-danger', adelanto_parcial: 'label-warning', pagado_completo: 'label-success' };
export const ESTADO_PAGO_LABEL = { reservado_sin_pago: 'Sin pago', adelanto_parcial: 'Adelanto parcial', pagado_completo: 'Pagado completo' };
