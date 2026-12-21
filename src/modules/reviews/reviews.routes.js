const router = require('express').Router();
const c = require('./reviews.controller');
const { verifyBuyer } = require('../../middleware/auth');

// Public
router.get('/latest', c.latest);
router.get('/product/:productId', c.forProduct);

// Buyer only
router.get('/my', verifyBuyer, c.myReviews);
router.get('/eligibility/:productId', verifyBuyer, c.eligibility);
router.post('/', verifyBuyer, c.create);
router.put('/:id', verifyBuyer, c.update);
router.delete('/:id', verifyBuyer, c.remove);

module.exports = router;
