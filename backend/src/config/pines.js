// PINes simples de acceso por área dentro de la app.
// Se pueden cambiar en Render (o en backend/.env) con PIN_REPARTO y PIN_PRODUCCION.
const PIN_REPARTO = String(process.env.PIN_REPARTO || '2468').trim();
const PIN_PRODUCCION = String(process.env.PIN_PRODUCCION || '1357').trim();

module.exports = { PIN_REPARTO, PIN_PRODUCCION };
