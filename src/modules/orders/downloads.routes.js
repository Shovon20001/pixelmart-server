const router = require('express').Router();
const c = require('./orders.controller');
const { verifyBuyer } = require('../../middleware/auth');

router.use(verifyBuyer);
router.get('/', c.myDownloads);
router.get('/:productId/file', c.downloadFile);

module.exports = router;
