const { col } = require('../../config/db');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTS = {
  price_asc: { effectivePrice: 1, _id: 1 },
  price_desc: { effectivePrice: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
  popular: { totalSales: -1, _id: 1 },
};

const PUBLIC_FIELDS = {
  fileKey: 0, // private file storage key is never exposed
  fileUrl: 0,
};

/** Search + filter + sort + pagination, all in one MongoDB aggregation. */
async function listApprovedProducts(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 9, 1), 48);
  const skip = (page - 1) * limit;

  const match = { status: 'approved' };

  if (query.search?.trim()) {
    const rx = new RegExp(escapeRegex(query.search.trim()), 'i');
    match.$or = [
      { name: rx },
      { shortDescription: rx },
      { description: rx },
      { tags: rx },
      { sellerName: rx },
      { category: rx },
      { fileType: rx },
    ];
  }
  if (query.category) match.category = query.category;
  if (query.fileType) match.fileType = new RegExp(`^${escapeRegex(query.fileType)}$`, 'i');
  if (query.rating) match.avgRating = { $gte: Number(query.rating) || 0 };

  const priceMatch = {};
  if (query.minPrice !== undefined && query.minPrice !== '') priceMatch.$gte = Number(query.minPrice);
  if (query.maxPrice !== undefined && query.maxPrice !== '') priceMatch.$lte = Number(query.maxPrice);

  const pipeline = [
    { $match: match },
    {
      $addFields: {
        effectivePrice: {
          $cond: [
            { $and: [{ $gt: ['$discountPrice', 0] }, { $lt: ['$discountPrice', '$price'] }] },
            '$discountPrice',
            '$price',
          ],
        },
      },
    },
  ];
  if (Object.keys(priceMatch).length) pipeline.push({ $match: { effectivePrice: priceMatch } });

  pipeline.push({
    $facet: {
      data: [
        { $sort: SORTS[query.sort] || SORTS.newest },
        { $skip: skip },
        { $limit: limit },
        { $project: PUBLIC_FIELDS },
      ],
      total: [{ $count: 'count' }],
    },
  });

  const [result] = await col('products').aggregate(pipeline).toArray();
  const totalItems = result.total[0]?.count || 0;

  return {
    data: result.data,
    pagination: {
      totalItems,
      currentPage: page,
      pageSize: limit,
      totalPages: Math.max(Math.ceil(totalItems / limit), 1),
    },
  };
}

const featured = (limit = 6) =>
  col('products')
    .find({ status: 'approved' }, { projection: PUBLIC_FIELDS })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

const trending = (limit = 8) =>
  col('products')
    .find({ status: 'approved' }, { projection: PUBLIC_FIELDS })
    .sort({ totalSales: -1, avgRating: -1 })
    .limit(limit)
    .toArray();

module.exports = { listApprovedProducts, featured, trending, PUBLIC_FIELDS };
