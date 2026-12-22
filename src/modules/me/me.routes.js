const router = require('express').Router();
const { verifyToken } = require('../../middleware/auth');
const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');

// Returns the verified identity + DB role (used by the client for RBAC redirects)
router.get('/', verifyToken, (req, res) => res.json({ success: true, data: req.user }));

// Only these fields are editable; role and status can never be changed here
router.patch('/', verifyToken, asyncHandler(async (req, res) => {
  const limits = { name: 60, image: 500, phone: 20, bio: 300 };
  const $set = {};
  for (const [key, max] of Object.entries(limits)) {
    if (typeof req.body[key] !== 'string') continue;
    const value = req.body[key].trim();
    if (value.length > max) throw new ApiError(400, `${key} is too long`);
    if (key === 'name' && value.length < 2) throw new ApiError(400, 'Name is too short');
    if (key === 'image' && value && !/^https?:\/\//.test(value)) throw new ApiError(400, 'Image must be a URL');
    $set[key] = value;
  }
  if (!Object.keys($set).length) throw new ApiError(400, 'Nothing to update');
  await col('user').updateOne({ _id: new ObjectId(req.user.id) }, { $set: { ...$set, updatedAt: new Date() } });
  res.json({ success: true, message: 'Profile updated' });
}));

router.get('/profile', verifyToken, asyncHandler(async (req, res) => {
  const data = await col('user').findOne(
    { _id: new ObjectId(req.user.id) },
    { projection: { name: 1, email: 1, image: 1, phone: 1, bio: 1, role: 1, status: 1 } }
  );
  res.json({ success: true, data });
}));

module.exports = router;
