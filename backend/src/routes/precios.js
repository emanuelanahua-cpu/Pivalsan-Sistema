const router = require('express').Router();
const ctrl = require('../controllers/preciosController');

router.get('/', ctrl.listar);
router.post('/', ctrl.crear);
router.delete('/:id', ctrl.eliminar);

module.exports = router;
