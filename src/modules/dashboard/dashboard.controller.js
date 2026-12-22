const { col } = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const { PRODUCT_STATUS } = require('../../config/constants');

const round = (n) => Math.round((n || 0) * 100) / 100;
const month = (field) => ({ $dateToString: { format: '%Y-%m', date: field, timezone: 'Asia/Dhaka' } });
const agg = (name, pipeline) => col(name).aggregate(pipeline).toArray();
const sinceMonths = (n) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCMonth(d.getUTCMonth() - (n - 1));
  return d;
};

exports.buyer = asyncHandler(async (req, res) => {
  const buyerId = req.user.id;
  const paid = { buyerId, paymentStatus: 'paid' };
  const [[totals], totalReviews, recentPurchases, recentDownloads] = await Promise.all([
    agg('orders', [
      { $match: paid },
      { $group: { _id: null, purchases: { $sum: 1 }, spent: { $sum: '$totalAmount' }, products: { $push: '$items.productId' } } },
    ]),
    col('reviews').countDocuments({ buyerId, removed: { $ne: true } }),
    col('orders').find(paid).sort({ paidAt: -1 }).limit(5).toArray(),
    agg('orders', [
      { $match: paid },
      { $unwind: '$items' },
      { $match: { 'items.lastDownloadedAt': { $exists: true } } },
      { $sort: { 'items.lastDownloadedAt': -1 } },
      { $limit: 5 },
      { $project: { _id: 0, productId: '$items.productId', name: '$items.name', thumbnail: '$items.thumbnail', lastDownloadedAt: '$items.lastDownloadedAt' } },
    ]),
  ]);
  res.json({
    success: true,
    data: {
      totalPurchases: totals?.purchases || 0,
      totalSpent: round(totals?.spent),
      downloadableProducts: new Set((totals?.products || []).flat()).size,
      totalReviews,
      recentPurchases,
      recentDownloads,
    },
  });
});

const sellerItems = (sellerId) => [
  { $match: { 'items.sellerId': sellerId, paymentStatus: 'paid' } },
  { $unwind: '$items' },
  { $match: { 'items.sellerId': sellerId } },
];
const money = {
  sales: { $sum: '$items.quantity' },
  gross: { $sum: '$items.price' },
  commission: { $sum: '$items.commission' },
  net: { $sum: '$items.sellerEarning' },
};
const clean = (r = {}) => ({ sales: r.sales || 0, gross: round(r.gross), commission: round(r.commission), net: round(r.net) });
const monthlyRows = (rows) => rows.map((r) => ({ month: r._id, ...clean(r) }));

exports.seller = asyncHandler(async (req, res) => {
  const sellerId = req.user.id;
  const [statusRows, [totals], monthly, bestSellers, [rating]] = await Promise.all([
    agg('products', [{ $match: { sellerId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    agg('orders', [...sellerItems(sellerId), { $group: { _id: null, ...money } }]),
    agg('orders', [
      { $match: { paidAt: { $gte: sinceMonths(12) } } },
      ...sellerItems(sellerId),
      { $group: { _id: month('$paidAt'), ...money } },
      { $sort: { _id: 1 } },
    ]),
    agg('orders', [
      ...sellerItems(sellerId),
      { $group: { _id: '$items.productId', name: { $first: '$items.name' }, ...money } },
      { $sort: { sales: -1, gross: -1 } },
      { $limit: 5 },
    ]),
    agg('reviews', [
      { $match: { sellerId, removed: { $ne: true } } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
  ]);
  const productsByStatus = Object.fromEntries(PRODUCT_STATUS.map((s) => [s, 0]));
  statusRows.forEach((r) => (productsByStatus[r._id] = r.count));
  res.json({
    success: true,
    data: {
      totalProducts: statusRows.reduce((s, r) => s + r.count, 0),
      productsByStatus,
      ...clean(totals),
      averageRating: rating ? Math.round(rating.avg * 10) / 10 : 0,
      reviewCount: rating?.count || 0,
      monthly: monthlyRows(monthly),
      bestSellers: bestSellers.map((r) => ({ productId: r._id, name: r.name, ...clean(r) })),
    },
  });
});

exports.admin = asyncHandler(async (req, res) => {
  const since = sinceMonths(12);
  const [roles, totalProducts, pendingProducts, pendingApplications, totalOrders, [revenue], monthlySales, registrations, categories] =
    await Promise.all([
      agg('user', [{ $group: { _id: { $ifNull: ['$role', 'buyer'] }, count: { $sum: 1 } } }]),
      col('products').countDocuments(),
      col('products').countDocuments({ status: 'pending' }),
      col('sellerApplications').countDocuments({ status: 'pending' }),
      col('orders').countDocuments(),
      agg('orders', [
        { $match: { paymentStatus: 'paid' } },
        { $unwind: '$items' },
        { $group: { _id: null, ...money } },
      ]),
      agg('orders', [
        { $match: { paymentStatus: 'paid', paidAt: { $gte: since } } },
        { $unwind: '$items' },
        { $group: { _id: month('$paidAt'), ...money } },
        { $sort: { _id: 1 } },
      ]),
      agg('user', [
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: month('$createdAt'), count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      agg('products', [{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    ]);
  const byRole = Object.fromEntries(roles.map((r) => [r._id, r.count]));
  res.json({
    success: true,
    data: {
      totalUsers: roles.reduce((s, r) => s + r.count, 0),
      sellers: byRole.seller || 0,
      buyers: byRole.buyer || 0,
      totalProducts,
      pendingProducts,
      pendingApplications,
      totalOrders,
      verifiedRevenue: round(revenue?.gross),
      platformCommission: round(revenue?.commission),
      monthlySales: monthlyRows(monthlySales),
      registrations: registrations.map((r) => ({ month: r._id, count: r.count })),
      categoryDistribution: categories.map((r) => ({ category: r._id, count: r.count })),
    },
  });
});
