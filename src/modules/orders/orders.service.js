const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { COMMISSION_RATE } = require('../../config/constants');

const round = (n) => Math.round(n * 100) / 100;

/** Pricing is ALWAYS computed here from the database. Client prices are never trusted. */
async function buildCart(productIds, user) {
  if (!Array.isArray(productIds) || productIds.length === 0) throw new ApiError(400, 'Your cart is empty');
  const ids = [...new Set(productIds.map(String))];
  if (ids.length > 20) throw new ApiError(400, 'Too many items in one order');
  if (!ids.every((id) => ObjectId.isValid(id))) throw new ApiError(400, 'Invalid product in cart');

  const products = await col('products')
    .find({ _id: { $in: ids.map((id) => new ObjectId(id)) }, status: 'approved' })
    .toArray();
  if (products.length !== ids.length) throw new ApiError(400, 'Some products are no longer available');
  if (products.some((p) => p.sellerId === user.id)) throw new ApiError(400, 'You cannot buy your own product');

  const owned = await col('orders').findOne({
    buyerId: user.id,
    paymentStatus: 'paid',
    'items.productId': { $in: ids },
  });
  if (owned) throw new ApiError(409, 'You have already purchased one of these products');

  const items = products.map((p) => {
    const hasDiscount = p.discountPrice && p.discountPrice < p.price;
    const unit = hasDiscount ? p.discountPrice : p.price;
    const commission = round(unit * COMMISSION_RATE);
    return {
      productId: String(p._id),
      name: p.name,
      thumbnail: p.thumbnail,
      category: p.category,
      sellerId: p.sellerId,
      sellerName: p.sellerName,
      originalPrice: p.price,
      price: unit,
      quantity: 1,
      commission,
      sellerEarning: round(unit - commission),
    };
  });

  const subtotal = round(items.reduce((s, i) => s + i.originalPrice, 0));
  const totalAmount = round(items.reduce((s, i) => s + i.price, 0));
  return { items, subtotal, discount: round(subtotal - totalAmount), totalAmount };
}

const hasPurchased = (buyerId, productId) =>
  col('orders').findOne({ buyerId, paymentStatus: 'paid', 'items.productId': String(productId) });

module.exports = { buildCart, hasPurchased, round };
