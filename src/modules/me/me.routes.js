const router = require('express').Router();
const { verifyToken } = require('../../middleware/auth');

// Returns the verified identity + DB role (used by the client for RBAC redirects)
router.get('/', verifyToken, (req, res) => res.json({ success: true, data: req.user }));

module.exports = router;
