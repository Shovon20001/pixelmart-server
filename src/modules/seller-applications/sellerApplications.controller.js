const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { validateApplication } = require('../../utils/validate');
const { parsePage, pageMeta } = require('../../utils/paginate');
const { ROLES } = require('../../config/constants');

// ---- Buyer ----
exports.apply = asyncHandler(async (req, res) => {
  const input = validateApplication(req.body);
  const existing = await col('sellerApplications').findOne({ userId: req.user.id });

  if (existing && existing.status !== 'rejected') {
    throw new ApiError(409, `You already have a ${existing.status} application`);
  }

  const now = new Date();
  if (existing) {
    await col('sellerApplications').updateOne(
      { _id: existing._id },
      {
        $set: { ...input, status: 'pending', updatedAt: now, resubmittedAt: now },
        $unset: { rejectionReason: '', reviewedAt: '', reviewedBy: '' },
      }
    );
  } else {
    await col('sellerApplications').insertOne({
      userId: req.user.id,
      userName: req.user.name,
      userEmail: req.user.email,
      userImage: req.user.image || null,
      ...input,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  }
  res.status(201).json({ success: true, message: 'Application submitted' });
});

exports.myApplication = asyncHandler(async (req, res) => {
  const application = await col('sellerApplications').findOne({ userId: req.user.id });
  res.json({ success: true, data: application });
});

// ---- Admin ----
exports.adminList = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const filter = {};
  if (['pending', 'approved', 'rejected'].includes(req.query.status)) filter.status = req.query.status;

  const [data, total] = await Promise.all([
    col('sellerApplications').find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    col('sellerApplications').countDocuments(filter),
  ]);
  res.json({ success: true, data, pagination: pageMeta(total, page, limit) });
});

exports.adminReview = asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(400, 'Invalid application id');
  const { status } = req.body;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

  if (!['approved', 'rejected'].includes(status)) throw new ApiError(400, 'Status must be approved or rejected');
  if (status === 'rejected' && reason.length < 5) throw new ApiError(400, 'A rejection reason is required');

  const update = {
    status,
    reviewedAt: new Date(),
    reviewedBy: req.user.id,
    updatedAt: new Date(),
    ...(status === 'rejected' ? { rejectionReason: reason } : {}),
  };

  const application = await col('sellerApplications').findOneAndUpdate(
    { _id: new ObjectId(req.params.id), status: 'pending' },
    { $set: update },
    { returnDocument: 'after' }
  );
  if (!application) throw new ApiError(409, 'Application not found or already reviewed');

  if (status === 'approved') {
    // Only buyers are promoted; an admin is never downgraded
    await col('user').updateOne(
      { _id: new ObjectId(application.userId), role: { $nin: [ROLES.ADMIN] } },
      { $set: { role: ROLES.SELLER, storeName: application.storeName } }
    );
  }
  res.json({ success: true, data: application });
});
