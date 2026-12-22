const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageMeta } = require('../../utils/paginate');
const { hasPurchased } = require('../orders/orders.service');

const oid = (id, label = 'id') => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, `Invalid ${label}`);
  return new ObjectId(id);
};

function validateReview(b = {}) {
  const rating = Number(b.rating);
  const comment = typeof b.comment === 'string' ? b.comment.trim() : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, 'Rating must be 1 to 5');
  if (comment.length < 5 || comment.length > 500) throw new ApiError(400, 'Comment must be 5-500 characters');
  return { rating, comment };
}

async function recalcRating(productId) {
  const [agg] = await col('reviews')
    .aggregate([
      { $match: { productId, removed: { $ne: true } } },
      { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ])
    .toArray();
  await col('products').updateOne(
    { _id: new ObjectId(productId) },
    { $set: { avgRating: agg ? Math.round(agg.avg * 10) / 10 : 0, reviewCount: agg ? agg.count : 0 } }
  );
}
exports.recalcRating = recalcRating;

exports.create = asyncHandler(async (req, res) => {
  const { rating, comment } = validateReview(req.body);
  const productId = String(req.body.productId || '');
  const product = await col('products').findOne({ _id: oid(productId, 'product id') });
  if (!product) throw new ApiError(404, 'Product not found');
  if (product.sellerId === req.user.id) throw new ApiError(403, 'You cannot review your own product');
  if (!(await hasPurchased(req.user.id, productId))) throw new ApiError(403, 'Only verified purchasers can review');

  const now = new Date();
  try {
    const { insertedId } = await col('reviews').insertOne({
      productId,
      productName: product.name,
      sellerId: product.sellerId,
      buyerId: req.user.id,
      buyerName: req.user.name,
      buyerImage: req.user.image || null,
      rating,
      comment,
      verifiedPurchase: true,
      createdAt: now,
      updatedAt: now,
    });
    await recalcRating(productId);
    res.status(201).json({ success: true, data: { _id: insertedId } });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'You have already reviewed this product');
    throw err;
  }
});

exports.update = asyncHandler(async (req, res) => {
  const { rating, comment } = validateReview(req.body);
  const review = await col('reviews').findOneAndUpdate(
    { _id: oid(req.params.id), buyerId: req.user.id, removed: { $ne: true } }, // own reviews only
    { $set: { rating, comment, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!review) throw new ApiError(404, 'Review not found');
  await recalcRating(review.productId);
  res.json({ success: true, data: review });
});

exports.remove = asyncHandler(async (req, res) => {
  const review = await col('reviews').findOneAndDelete({ _id: oid(req.params.id), buyerId: req.user.id, removed: { $ne: true } });
  if (!review) throw new ApiError(404, 'Review not found');
  await recalcRating(review.productId);
  res.json({ success: true, message: 'Review deleted' });
});

exports.myReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = { buyerId: req.user.id };
  const [data, total] = await Promise.all([
    col('reviews').find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('reviews').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

exports.eligibility = asyncHandler(async (req, res) => {
  const productId = String(req.params.productId);
  oid(productId, 'product id');
  const [purchased, existing] = await Promise.all([
    hasPurchased(req.user.id, productId),
    col('reviews').findOne({ buyerId: req.user.id, productId }),
  ]);
  res.json({
    success: true,
    data: { purchased: Boolean(purchased), reviewed: Boolean(existing), canReview: Boolean(purchased) && !existing, review: existing },
  });
});

// ---- Public ----
exports.forProduct = asyncHandler(async (req, res) => {
  const productId = String(req.params.productId);
  oid(productId, 'product id');
  const { page, limit, skip } = parsePage(req.query, 5);
  const filter = { productId, removed: { $ne: true } };
  const [data, total] = await Promise.all([
    col('reviews').find(filter, { projection: { buyerId: 0, removedBy: 0 } }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('reviews').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

exports.latest = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 6, 12);
  const data = await col('reviews')
    .find({ rating: { $gte: 4 }, removed: { $ne: true } }, { projection: { buyerId: 0, removedBy: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  res.json({ success: true, data });
});
