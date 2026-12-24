const router = require('express').Router();
const ctrl = require('../controllers/facturasController');

// Las rutas fijas van antes que '/:id'
router.get('/precio', ctrl.precio);
router.get('/ventas-dia', ctrl.ventasDia);
router.get('/cliente/:id/dia', ctrl.borradorCliente);
router.get('/reportes/anios', ctrl.anios);
router.get('/reportes/por-cliente/:id', ctrl.reportePorCliente);
router.get('/reportes/por-anio/:anio', ctrl.reportePorAnio);
router.get('/reportes/:tipo', ctrl.reporte);

router.get('/', ctrl.listar);
router.post('/', ctrl.crear);
router.get('/:id', ctrl.obtener);
router.put('/:id', ctrl.actualizar);
router.patch('/:id/estado', ctrl.cambiarEstado);
router.delete('/:id', ctrl.eliminar);

module.exports = router;
