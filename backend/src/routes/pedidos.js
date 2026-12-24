const router = require('express').Router();
const ctrl = require('../controllers/pedidosController');

router.post('/', ctrl.crear);
router.get('/', ctrl.listar);
router.get('/reparto', ctrl.reparto);
router.get('/cuadro-dia', ctrl.cuadroDia);
router.get('/dias', ctrl.dias);
router.get('/:id/estado', ctrl.estado);
router.post('/:id/entregar', ctrl.entregar);
router.patch('/:id/estado', ctrl.cambiarEstado);

module.exports = router;
