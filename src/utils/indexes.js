const { col } = require('../config/db');

// Challenge 3: indexes on frequently queried fields
async function createIndexes() {
  const products = col('products');
  await products.createIndex({ status: 1, createdAt: -1 });
  await products.createIndex({ status: 1, category: 1 });
  await products.createIndex({ status: 1, totalSales: -1 });
  await products.createIndex({ sellerId: 1, status: 1 });
  await products.createIndex({ status: 1, fileType: 1 });
  await products.createIndex({ tags: 1 });

  await col('orders').createIndex({ transactionId: 1 }, { unique: true });
  await col('orders').createIndex({ buyerId: 1, createdAt: -1 });
  await col('orders').createIndex({ buyerId: 1, paymentStatus: 1, 'items.productId': 1 });
  await col('orders').createIndex({ 'items.sellerId': 1, paymentStatus: 1 });
  await col('orders').createIndex({ paymentStatus: 1, createdAt: -1 });

  await col('payments').createIndex({ transactionId: 1 }, { unique: true, sparse: true });
  await col('payments').createIndex({ orderId: 1 });

  await col('reviews').createIndex({ productId: 1, createdAt: -1 });
  await col('reviews').createIndex({ buyerId: 1, productId: 1 }, { unique: true });

  await col('reviews').createIndex({ sellerId: 1, createdAt: -1 });
  await col('user').createIndex({ role: 1, status: 1 });

  await col('sellerApplications').createIndex({ userId: 1 }, { unique: true });
  await col('sellerApplications').createIndex({ status: 1 });
}

module.exports = { createIndexes };
