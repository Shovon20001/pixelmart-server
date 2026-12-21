const router = require('express').Router();
const c = require('./orders.controller');
const { verifyBuyer } = require('../../middleware/auth');

router.use(verifyBuyer);
router.post('/preview', c.preview);
router.get('/my', c.myOrders);
router.get('/:id', c.details);

module.exports = router;
