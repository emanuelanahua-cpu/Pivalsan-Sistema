const router = require('express').Router();
const ctrl = require('../controllers/produccionController');
const { requierePinProduccion } = require('../controllers/accesoController');

router.use(requierePinProduccion);
router.get('/productos', ctrl.productos);
router.get('/hoy', ctrl.hoy);
router.post('/', ctrl.agregar);

module.exports = router;
