const router = require('express').Router();
const ctrl = require('../controllers/cargasController');

router.get('/', ctrl.listar);
router.post('/', ctrl.crear);
router.get('/:id', ctrl.obtener);
router.post('/:id/retorno', ctrl.registrarRetorno);
router.post('/:id/pagar', ctrl.pagar);
router.delete('/:id', ctrl.eliminar);

module.exports = router;
