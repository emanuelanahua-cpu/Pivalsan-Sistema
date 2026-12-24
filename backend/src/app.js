require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const clientesRoutes = require('./routes/clientes');
const productosRoutes = require('./routes/productos');
const usuariosRoutes = require('./routes/usuarios');
const metodosPagoRoutes = require('./routes/metodosPago');
const pedidosRoutes = require('./routes/pedidos');
const pagosRoutes = require('./routes/pagos');
const cajaRoutes = require('./routes/caja');
const facturasRoutes = require('./routes/facturas');
const preciosRoutes = require('./routes/precios');
const datosClienteRoutes = require('./routes/datosCliente');
const accesoRoutes = require('./routes/acceso');
const produccionRoutes = require('./routes/produccion');
const trabajadoresRoutes = require('./routes/trabajadores');
const carrosRoutes = require('./routes/carros');
const cargasRoutes = require('./routes/cargas');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use('/api/clientes', clientesRoutes);
app.use('/api/productos', productosRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/metodos-pago', metodosPagoRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/caja', cajaRoutes);
app.use('/api/facturas', facturasRoutes);
app.use('/api/precios', preciosRoutes);
app.use('/api/datos-cliente', datosClienteRoutes);
app.use('/api/acceso', accesoRoutes);
app.use('/api/produccion', produccionRoutes);
app.use('/api/trabajadores', trabajadoresRoutes);
app.use('/api/carros', carrosRoutes);
app.use('/api/cargas', cargasRoutes);

// Direcciones para abrir el sistema desde el celular.
// - En local devuelve las IP de la red (Wi-Fi/Ethernet) para la misma red.
// - En la nube (Render) devuelve solo la URL publica https://...
// - Si se define PUBLIC_URL (tunel o dominio propio), esa manda.
app.get('/api/red', (req, res) => {
  const os = require('os');
  // Se prefieren las interfaces reales (Wi-Fi/Ethernet) y se ocultan las
  // virtuales (Docker, WSL, VMware, VirtualBox) para no confundir al celular.
  const virtual = /(loopback|docker|veth|br-|virbr|vmnet|vboxnet|virtualbox|vmware|hyper-v|vethernet|wsl|tailscale|zerotier|tun\d|tap\d|utun)/i;
  const todas = [];
  const reales = [];
  for (const [nombre, lista] of Object.entries(os.networkInterfaces())) {
    for (const i of lista || []) {
      if ((i.family !== 'IPv4' && i.family !== 4) || i.internal) continue;
      todas.push(i.address);
      if (!virtual.test(`${nombre} ${i.address}`)) reales.push(i.address);
    }
  }
  const ips = [...new Set(reales.length ? reales : todas)];

  // En Render la variable RENDER_EXTERNAL_URL trae la URL publica del servicio
  // (https://pivalsan.onrender.com). Si no existe, se puede fijar PUBLIC_URL
  // en backend/.env o en el panel de Render.
  const enNube = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
  let publica = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (!publica && req.headers.host) {
    // Detras de un proxy HTTPS (Render, tuneles) el host real llega en las cabeceras.
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host).split(',')[0].trim();
    const soloHost = host.replace(/:\d+$/, '');
    const esLocal = /^(localhost|127\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(soloHost);
    if (!esLocal && (proto === 'https' || req.headers['x-forwarded-proto'])) {
      publica = `${proto}://${host}`;
    }
  }

  // En la nube las IP del contenedor (10.x.x.x) no sirven a los celulares.
  const ipsUtiles = enNube ? [] : ips;
  res.json({
    puerto: PORT,
    ips: ipsUtiles,
    reparto: ipsUtiles.map((ip) => `http://${ip}:${PORT}/reparto`),
    publica: publica || null,
    reparto_publico: publica ? `${publica}/reparto` : null,
  });
});

// Verificación de salud usada por el acceso directo del escritorio
app.get('/api/health', async (req, res) => {
  try {
    const pool = require('./config/db');
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'conectada', version: '1.2.0' });
  } catch (e) {
    res.status(503).json({ ok: false, db: 'no disponible', error: e.message });
  }
});

// Politica de privacidad y soporte (requerida para la App Store de iOS)
app.get('/privacidad', (req, res) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Privacidad y soporte - Reparto Pivalsan</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:760px;margin:0 auto;padding:24px;line-height:1.55;color:#202632}h1{color:#7a3f1d}h2{color:#7a3f1d;margin-top:28px}</style></head>
<body>
<h1>Reparto Pivalsan - Privacidad y soporte</h1>
<p>Ultima actualizacion: 20 de diciembre de 2026.</p>
<p>Aplicacion movil y sistema web de gestion de pedidos, entregas, cobros y produccion de la panaderia Pivalsan (Tacna, Peru).</p>
<h2>Datos que se usan</h2>
<p>La aplicacion sirve solo al personal autorizado de la panaderia. Se registran los datos necesarios para el reparto: nombre, telefono y direccion del cliente, productos pedidos, importes, metodos de pago y cantidades producidas. El acceso esta protegido con un PIN por area.</p>
<h2>Uso y almacenamiento</h2>
<p>Los datos se usan exclusivamente para la operacion de la panaderia (preparar pedidos, entregar, cobrar y controlar stock). Se almacenan en la base de datos del sistema de la panaderia (servidor en la nube con conexion cifrada HTTPS). No se venden ni se comparten con terceros.</p>
<h2>Permisos del dispositivo</h2>
<p>La aplicacion guarda solo la direccion del servidor en el dispositivo y no usa rastreo, publicidad ni ubicacion. No requiere acceder a contactos, camara ni archivos.</p>
<h2>Soporte</h2>
<p>Para soporte o para solicitar la correccion o eliminacion de datos, contacta al administrador del sistema de la panaderia Pivalsan.</p>
</body></html>`);
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta de API no encontrada' });
});

const fs = require('fs');

// Frontend de React ya compilado (npm run build en /frontend genera /frontend/dist)
const frontendPath = [
  path.join(__dirname, '..', '..', 'frontend', 'dist'),
  path.join(__dirname, '..', 'dist'),
  path.join(__dirname, '..', 'public')
].find((p) => fs.existsSync(p)) || path.join(__dirname, '..', '..', 'frontend', 'dist');

app.use(express.static(frontendPath));
app.get('*', (req, res) => {
  const indexPath = path.join(frontendPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  res.status(200).send(`
    <h2>API de Panadería Pivalsan en funcionamiento</h2>
    <p>La API está activa en el puerto ${PORT || 3000}.</p>
    <p>Para ver la interfaz gráfica, compila el frontend ejecutando:</p>
    <pre>cd ../frontend && npm install && npm run build</pre>
  `);
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Error interno del servidor' });
});

app.listen(PORT, () => console.log(`Servidor escuchando en puerto ${PORT}`));
