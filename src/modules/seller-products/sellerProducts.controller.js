const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { validateProduct } = require('../../utils/validate');
const { parsePage, pageMeta } = require('../../utils/paginate');
const files = require('./files');

const HIDE = { fileKey: 0 };
// Changing any of these sends an approved/rejected product back for re-approval
const IMPORTANT = ['name', 'category', 'shortDescription', 'description', 'thumbnail', 'previewImages', 'tags', 'price', 'discountPrice', 'fileKey'];

const oid = (id) => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, 'Invalid product id');
  return new ObjectId(id);
};

exports.uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded');
  const ext = files.extOf(req.file.originalname);
  if (!files.ALLOWED_EXT.includes(ext)) {
    throw new ApiError(400, `File type .${ext || '?'} is not allowed`);
  }
  const fileKey = await files.uploadBuffer(req.file, req.user.id);
  res.status(201).json({
    success: true,
    data: {
      fileKey: String(fileKey),
      fileName: req.file.originalname,
      fileType: ext.toUpperCase(),
      fileSize: req.file.size,
    },
  });
});

exports.create = asyncHandler(async (req, res) => {
  const input = validateProduct(req.body);
  const info = await files.getOwnedFile(input.fileKey, req.user.id);
  const now = new Date();

  const doc = {
    ...input,
    ...info,
    sellerId: req.user.id, // from the verified token only
    sellerName: req.user.name,
    sellerImage: req.user.image || null,
    status: 'pending', // sellers can never approve their own product
    totalSales: 0,
    avgRating: 0,
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const result = await col('products').insertOne(doc);
  res.status(201).json({ success: true, data: { _id: result.insertedId, status: 'pending' } });
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = { sellerId: req.user.id };
  if (['pending', 'approved', 'rejected', 'archived'].includes(req.query.status)) filter.status = req.query.status;
  if (req.query.search?.trim()) {
    filter.name = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  const [data, total] = await Promise.all([
    col('products').find(filter, { projection: HIDE }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('products').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

exports.details = asyncHandler(async (req, res) => {
  const product = await col('products').findOne({ _id: oid(req.params.id), sellerId: req.user.id }, { projection: HIDE });
  if (!product) throw new ApiError(404, 'Product not found');
  res.json({ success: true, data: product });
});

exports.update = asyncHandler(async (req, res) => {
  const existing = await col('products').findOne({ _id: oid(req.params.id), sellerId: req.user.id });
  if (!existing) throw new ApiError(404, 'Product not found');
  if (existing.status === 'archived') throw new ApiError(400, 'Archived products cannot be edited');

  const input = validateProduct(req.body);
  const fileChanged = input.fileKey !== existing.fileKey;
  const info = fileChanged
    ? await files.getOwnedFile(input.fileKey, req.user.id)
    : { fileName: existing.fileName, fileType: existing.fileType, fileSize: existing.fileSize };

  const changedImportant = IMPORTANT.some(
    (k) => JSON.stringify(input[k] ?? null) !== JSON.stringify(existing[k] ?? null)
  );
  const status = changedImportant ? 'pending' : existing.status;

  const $set = { ...input, ...info, status, updatedAt: new Date() };
  const update = { $set };
  if (status === 'pending') update.$unset = { rejectionReason: '' };

  await col('products').updateOne({ _id: existing._id }, update);
  if (fileChanged) await files.deleteFile(existing.fileKey);

  res.json({ success: true, data: { status } });
});

// Soft delete = archive (keeps order history intact)
exports.archive = asyncHandler(async (req, res) => {
  const result = await col('products').updateOne(
    { _id: oid(req.params.id), sellerId: req.user.id },
    { $set: { status: 'archived', updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new ApiError(404, 'Product not found');
  res.json({ success: true, message: 'Product archived' });
});
