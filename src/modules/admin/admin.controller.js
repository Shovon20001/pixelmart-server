const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageMeta } = require('../../utils/paginate');
const { recalcRating } = require('../reviews/reviews.controller');
const { ROLES } = require('../../config/constants');

const oid = (id) => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, 'Invalid id');
  return new ObjectId(id);
};
const rx = (s) => new RegExp(String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const USER_FIELDS = { name: 1, email: 1, image: 1, role: 1, status: 1, createdAt: 1 };

async function paginated(res, req, name, filter, projection) {
  const { page, limit, skip } = parsePage(req.query);
  const [data, total] = await Promise.all([
    col(name).find(filter, projection ? { projection } : {}).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col(name).countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
}

exports.users = asyncHandler(async (req, res) => {
  const filter = {};
  const { search, role } = req.query;
  if (search) filter.$or = [{ name: rx(search) }, { email: rx(search) }];
  if (Object.values(ROLES).includes(role)) filter.role = role;
  await paginated(res, req, 'user', filter, USER_FIELDS);
});

/** Applies a role/status change, and undoes it if no active admin would be left. */
async function changeUser(id, $set) {
  const _id = oid(id);
  const before = await col('user').findOne({ _id });
  if (!before) throw new ApiError(404, 'User not found');
  await col('user').updateOne({ _id }, { $set: { ...$set, updatedAt: new Date() } });
  const admins = await col('user').countDocuments({ role: ROLES.ADMIN, status: { $ne: 'blocked' } });
  if (before.role === ROLES.ADMIN && admins === 0) {
    await col('user').updateOne({ _id }, { $set: { role: before.role, status: before.status || 'active' } });
    throw new ApiError(409, 'You cannot remove or demote the only active Admin');
  }
}

exports.changeRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!Object.values(ROLES).includes(role)) throw new ApiError(400, 'Invalid role');
  await changeUser(req.params.id, { role });
  res.json({ success: true, message: 'Role updated' });
});

exports.changeStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'blocked'].includes(status)) throw new ApiError(400, 'Status must be active or blocked');
  await changeUser(req.params.id, { status });
  res.json({ success: true, message: `User ${status}` });
});

// Read only: there is deliberately no route that marks an order as paid
exports.orders = asyncHandler(async (req, res) => {
  const filter = {};
  const { search, paymentStatus } = req.query;
  if (search) {
    const s = String(search).trim();
    filter.$or = [{ buyerEmail: rx(s) }, { transactionId: rx(s) }];
    if (/^[a-f0-9]{24}$/i.test(s)) filter.$or.push({ _id: new ObjectId(s) });
  }
  if (['paid', 'unpaid', 'failed', 'cancelled'].includes(paymentStatus)) filter.paymentStatus = paymentStatus;
  await paginated(res, req, 'orders', filter);
});

exports.orderDetails = asyncHandler(async (req, res) => {
  const order = await col('orders').findOne({ _id: oid(req.params.id) });
  if (!order) throw new ApiError(404, 'Order not found');
  const payment = await col('payments').findOne({ transactionId: order.transactionId }, { projection: { valId: 0, bankTranId: 0 } });
  res.json({ success: true, data: { ...order, payment } });
});

exports.payments = asyncHandler(async (req, res) => {
  const filter = {};
  const { search, status } = req.query;
  if (search) filter.$or = [{ transactionId: rx(search) }, { orderId: rx(search) }, { buyerEmail: rx(search) }];
  if (['PENDING', 'VALID', 'FAILED', 'CANCELLED'].includes(status)) filter.status = status;
  await paginated(res, req, 'payments', filter, { valId: 0, bankTranId: 0, cardType: 0 });
});

exports.reviews = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.search) filter.$or = [{ productName: rx(req.query.search) }, { comment: rx(req.query.search) }];
  await paginated(res, req, 'reviews', filter);
});

// Soft delete, so the moderation reason is kept and the buyer cannot simply repost
exports.removeReview = asyncHandler(async (req, res) => {
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 5) throw new ApiError(400, 'A moderation reason is required');
  const review = await col('reviews').findOneAndUpdate(
    { _id: oid(req.params.id), removed: { $ne: true } },
    { $set: { removed: true, moderationReason: reason, removedBy: req.user.id, removedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!review) throw new ApiError(404, 'Review not found or already removed');
  await recalcRating(review.productId);
  res.json({ success: true, message: 'Review removed' });
});
