const router = require('express').Router();
const ctrl = require('../controllers/accesoController');

router.post('/', ctrl.validar);
router.post('/repartidor', ctrl.validarRepartidor);

module.exports = router;
