const router = require('express').Router();
const ctrl = require('../controllers/cajaController');

router.get('/resumen', ctrl.resumenDia);
router.post('/cerrar', ctrl.cerrarDia);
router.get('/cierre', ctrl.cierrePeriodo);

module.exports = router;
