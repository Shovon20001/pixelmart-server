const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageMeta } = require('../../utils/paginate');
const { buildCart } = require('./orders.service');
const files = require('../seller-products/files');

exports.preview = asyncHandler(async (req, res) => {
  const cart = await buildCart(req.body.productIds, req.user);
  res.json({ success: true, data: cart });
});

exports.myOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = { buyerId: req.user.id };
  if (['paid', 'unpaid', 'failed', 'cancelled'].includes(req.query.paymentStatus)) {
    filter.paymentStatus = req.query.paymentStatus;
  }
  const [data, total] = await Promise.all([
    col('orders').find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('orders').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

// id can be the order _id or the transaction id (used by the payment result pages)
exports.details = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const filter = ObjectId.isValid(id) && id.length === 24 ? { _id: new ObjectId(id) } : { transactionId: id };
  const order = await col('orders').findOne({ ...filter, buyerId: req.user.id }); // own orders only
  if (!order) throw new ApiError(404, 'Order not found');

  const payment = await col('payments').findOne(
    { transactionId: order.transactionId },
    { projection: { valId: 0 } } // never expose gateway internals
  );
  res.json({ success: true, data: { ...order, payment } });
});

// ---- Downloads (only for purchased products) ----
exports.myDownloads = asyncHandler(async (req, res) => {
  const data = await col('orders')
    .aggregate([
      { $match: { buyerId: req.user.id, paymentStatus: 'paid' } },
      { $unwind: '$items' },
      { $sort: { paidAt: -1 } },
      {
        $group: {
          _id: '$items.productId',
          orderId: { $first: '$_id' },
          purchasedAt: { $first: '$paidAt' },
          name: { $first: '$items.name' },
          thumbnail: { $first: '$items.thumbnail' },
          lastDownloadedAt: { $max: '$items.lastDownloadedAt' },
        },
      },
      {
        $lookup: {
          from: 'products',
          let: { pid: { $toObjectId: '$_id' } },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$pid'] } } },
            { $project: { fileName: 1, fileType: 1, fileSize: 1, updatedAt: 1 } },
          ],
          as: 'product',
        },
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      { $sort: { purchasedAt: -1 } },
    ])
    .toArray();
  res.json({ success: true, data });
});

exports.downloadFile = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!ObjectId.isValid(productId)) throw new ApiError(400, 'Invalid product id');

  const order = await col('orders').findOne({
    buyerId: req.user.id,
    paymentStatus: 'paid',
    'items.productId': productId,
  });
  if (!order) throw new ApiError(403, 'Purchase this product to download it');

  const product = await col('products').findOne({ _id: new ObjectId(productId) });
  if (!product?.fileKey) throw new ApiError(404, 'File not available');

  await col('orders').updateOne(
    { _id: order._id, 'items.productId': productId },
    { $set: { 'items.$.lastDownloadedAt': new Date() } }
  );

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(product.fileName)}`);
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  const stream = files.openDownload(product.fileKey);
  stream.on('error', () => (res.headersSent ? res.end() : res.status(404).json({ success: false, message: 'File missing' })));
  stream.pipe(res);
});
