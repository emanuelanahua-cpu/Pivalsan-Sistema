const router = require('express').Router();
const ctrl = require('../controllers/accesoController');

router.post('/', ctrl.validar);

module.exports = router;
