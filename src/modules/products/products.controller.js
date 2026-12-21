const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const service = require('./products.service');
const { CATEGORIES } = require('../../config/constants');

exports.list = asyncHandler(async (req, res) => {
  const { data, pagination } = await service.listApprovedProducts(req.query);
  res.json({ success: true, data, pagination });
});

exports.featured = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.featured(6) });
});

exports.trending = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.trending(8) });
});

exports.categories = (req, res) => res.json({ success: true, data: CATEGORIES });

exports.details = asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(400, 'Invalid product id');
  const product = await col('products').findOne(
    { _id: new ObjectId(req.params.id), status: 'approved' },
    { projection: service.PUBLIC_FIELDS }
  );
  if (!product) throw new ApiError(404, 'Product not found');
  res.json({ success: true, data: product });
});
