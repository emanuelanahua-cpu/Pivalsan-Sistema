const BASE_URL = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const { headers: extraHeaders, ...rest } = options;
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
    ...rest,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error en la solicitud');
  return data;
}

export const api = {
  get: (path, options = {}) => request(path, options),
  post: (path, body, options = {}) => request(path, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
  validarAcceso: (area, pin) => request('/acceso', { method: 'POST', body: JSON.stringify({ area, pin }) }),
  validarRepartidor: (nombre, clave) => request('/acceso/repartidor', { method: 'POST', body: JSON.stringify({ nombre, clave }) }),
  produccion: {
    productos: (pin) => request('/produccion/productos', { headers: { 'X-Pin-Produccion': pin } }),
    hoy: (pin) => request('/produccion/hoy', { headers: { 'X-Pin-Produccion': pin } }),
    agregar: (pin, items) => request('/produccion', {
      method: 'POST',
      headers: { 'X-Pin-Produccion': pin },
      body: JSON.stringify({ items }),
    }),
  },
};
