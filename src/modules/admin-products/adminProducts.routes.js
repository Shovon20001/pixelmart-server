const router = require('express').Router();
const c = require('./adminProducts.controller');
const { verifyAdmin } = require('../../middleware/auth');

router.use(verifyAdmin);

router.get('/', c.list);
router.get('/:id', c.details);
router.patch('/:id/approve', c.approve);
router.patch('/:id/reject', c.reject);
router.patch('/:id/archive', c.archive);
router.delete('/:id', c.remove);

module.exports = router;
