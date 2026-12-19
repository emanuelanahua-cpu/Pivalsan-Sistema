// Fecha de hoy en la zona horaria local de la computadora (YYYY-MM-DD).
// No se usa toISOString() porque devuelve la fecha en UTC y por las noches
// en Perú (UTC-5) adelantaría un día.
function hoyLocal() {
  return new Date().toLocaleDateString('en-CA');
}

module.exports = { hoyLocal };
