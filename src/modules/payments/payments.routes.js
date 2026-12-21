const router = require('express').Router();
const c = require('./payments.controller');
const { verifyBuyer } = require('../../middleware/auth');

router.post('/init', verifyBuyer, c.init);

// Called by SSLCommerz (no user session); trust comes from server-side validation
router.all('/success', c.success);
router.all('/fail', c.fail);
router.all('/cancel', c.cancel);
router.post('/ipn', c.ipn);

module.exports = router;
