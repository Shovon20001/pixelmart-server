const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageMeta } = require('../../utils/paginate');

// Only the signed-in seller's own order items
exports.sales = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const sellerId = req.user.id;
  const [result] = await col('orders')
    .aggregate([
      { $match: { 'items.sellerId': sellerId, paymentStatus: 'paid' } },
      { $unwind: '$items' },
      { $match: { 'items.sellerId': sellerId } },
      { $sort: { paidAt: -1 } },
      {
        $facet: {
          data: [
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: 0, orderId: '$_id', transactionId: 1, date: '$paidAt', buyerName: 1,
                productId: '$items.productId', product: '$items.name',
                gross: '$items.price', commission: '$items.commission', net: '$items.sellerEarning',
              },
            },
          ],
          total: [{ $count: 'n' }],
        },
      },
    ])
    .toArray();
  res.json({ success: true, data: result.data, pagination: pageMeta(result.total[0]?.n || 0, page, limit) });
});

// Read only: sellers cannot edit or delete reviews
exports.reviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = { sellerId: req.user.id, removed: { $ne: true } };
  if (req.query.productId) filter.productId = String(req.query.productId);
  const rating = Number(req.query.rating);
  if ([1, 2, 3, 4, 5].includes(rating)) filter.rating = rating;
  const [data, total] = await Promise.all([
    col('reviews').find(filter, { projection: { buyerId: 0 } }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('reviews').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

const PUBLIC = { name: 1, image: 1, bio: 1, storeName: 1, createdAt: 1 };

exports.featured = asyncHandler(async (req, res) => {
  const data = await col('products')
    .aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: '$sellerId', productCount: { $sum: 1 }, totalSales: { $sum: '$totalSales' } } },
      {
        $lookup: {
          from: 'user',
          let: { id: { $toObjectId: '$_id' } },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$id'] }, role: 'seller', status: { $ne: 'blocked' } } },
            { $project: PUBLIC },
          ],
          as: 'seller',
        },
      },
      { $unwind: '$seller' },
      { $sort: { totalSales: -1, productCount: -1 } },
      { $limit: 4 },
    ])
    .toArray();
  res.json({ success: true, data });
});

exports.profile = asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(400, 'Invalid seller id');
  const seller = await col('user').findOne(
    { _id: new ObjectId(req.params.id), role: 'seller', status: { $ne: 'blocked' } },
    { projection: PUBLIC }
  );
  if (!seller) throw new ApiError(404, 'Seller not found');
  const products = await col('products')
    .find({ sellerId: req.params.id, status: 'approved' }, { projection: { fileKey: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
  res.json({ success: true, data: { seller, products } });
});
