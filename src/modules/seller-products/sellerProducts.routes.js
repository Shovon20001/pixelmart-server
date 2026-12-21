const router = require('express').Router();
const multer = require('multer');
const c = require('./sellerProducts.controller');
const { verifySeller } = require('../../middleware/auth');
const { MAX_BYTES } = require('./files');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

router.use(verifySeller);

router.post('/upload', upload.single('file'), c.uploadFile);
router.post('/', c.create);
router.get('/', c.list);
router.get('/:id', c.details);
router.put('/:id', c.update);
router.delete('/:id', c.archive);

module.exports = router;
