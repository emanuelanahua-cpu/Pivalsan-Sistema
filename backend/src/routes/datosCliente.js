const router = require('express').Router();
const ctrl = require('../controllers/datosClienteController');

router.get('/:clienteId', ctrl.obtener);
router.put('/:clienteId', ctrl.guardar);

module.exports = router;
