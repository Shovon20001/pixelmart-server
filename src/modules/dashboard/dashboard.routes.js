const router = require('express').Router();
const c = require('./dashboard.controller');
const { verifyBuyer, verifySeller, verifyAdmin } = require('../../middleware/auth');

router.get('/buyer', verifyBuyer, c.buyer);
router.get('/seller', verifySeller, c.seller);
router.get('/admin', verifyAdmin, c.admin);

module.exports = router;
