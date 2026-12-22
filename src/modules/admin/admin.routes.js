const router = require('express').Router();
const c = require('./admin.controller');
const { verifyAdmin } = require('../../middleware/auth');

router.get('/users', verifyAdmin, c.users);
router.patch('/users/:id/role', verifyAdmin, c.changeRole);
router.patch('/users/:id/status', verifyAdmin, c.changeStatus);
router.get('/orders', verifyAdmin, c.orders);
router.get('/orders/:id', verifyAdmin, c.orderDetails);
router.get('/payments', verifyAdmin, c.payments);
router.get('/reviews', verifyAdmin, c.reviews);
router.delete('/reviews/:id', verifyAdmin, c.removeReview);

module.exports = router;
