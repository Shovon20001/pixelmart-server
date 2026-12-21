const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { parsePage, pageMeta } = require('../../utils/paginate');
const { deleteFile } = require('../seller-products/files');
const { PRODUCT_STATUS } = require('../../config/constants');

const HIDE = { fileKey: 0 };
const oid = (id) => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, 'Invalid product id');
  return new ObjectId(id);
};

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (PRODUCT_STATUS.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search?.trim()) {
    const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { sellerName: rx }];
  }
  const [data, total] = await Promise.all([
    col('products').find(filter, { projection: HIDE }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('products').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

exports.details = asyncHandler(async (req, res) => {
  const product = await col('products').findOne({ _id: oid(req.params.id) }, { projection: HIDE });
  if (!product) throw new ApiError(404, 'Product not found');
  res.json({ success: true, data: product });
});

const setStatus = (status, extra = () => ({}), unset = {}) =>
  asyncHandler(async (req, res) => {
    const update = {
      $set: { status, reviewedAt: new Date(), reviewedBy: req.user.id, updatedAt: new Date(), ...extra(req) },
    };
    if (Object.keys(unset).length) update.$unset = unset;
    const result = await col('products').updateOne({ _id: oid(req.params.id) }, update);
    if (!result.matchedCount) throw new ApiError(404, 'Product not found');
    res.json({ success: true, message: `Product ${status}` });
  });

exports.approve = setStatus('approved', () => ({}), { rejectionReason: '' });
exports.archive = setStatus('archived');

exports.reject = asyncHandler(async (req, res) => {
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 5) throw new ApiError(400, 'A rejection reason is required');
  const result = await col('products').updateOne(
    { _id: oid(req.params.id) },
    { $set: { status: 'rejected', rejectionReason: reason, reviewedAt: new Date(), reviewedBy: req.user.id, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new ApiError(404, 'Product not found');
  res.json({ success: true, message: 'Product rejected' });
});

exports.remove = asyncHandler(async (req, res) => {
  const product = await col('products').findOneAndDelete({ _id: oid(req.params.id) });
  if (!product) throw new ApiError(404, 'Product not found');
  await deleteFile(product.fileKey);
  res.json({ success: true, message: 'Product deleted' });
});
