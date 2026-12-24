const router = require('express').Router();
const ctrl = require('../controllers/trabajadoresController');

router.get('/pagos', ctrl.listarPagos);
router.post('/pagos', ctrl.crearPago);
router.delete('/pagos/:id', ctrl.eliminarPago);

router.get('/repartidores', ctrl.listarRepartidores);
router.get('/', ctrl.listar);
router.post('/', ctrl.crear);
router.put('/:id', ctrl.actualizar);
router.delete('/:id', ctrl.eliminar);

module.exports = router;
