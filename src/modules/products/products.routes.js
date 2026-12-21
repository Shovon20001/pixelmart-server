const router = require('express').Router();
const c = require('./products.controller');

router.get('/', c.list);
router.get('/featured', c.featured);
router.get('/trending', c.trending);
router.get('/categories', c.categories);
router.get('/:id', c.details);

module.exports = router;
