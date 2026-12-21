const crypto = require('crypto');
const env = require('../../config/env');
const { col } = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const { buildCart } = require('../orders/orders.service');
const sslc = require('./sslcommerz');
const { finalizeOrder, markUnpaid } = require('./payments.service');

const clientBase = env.clientUrl.split(',')[0].trim().replace(/\/$/, '');
const data = (req) => ({ ...req.query, ...req.body });

exports.init = asyncHandler(async (req, res) => {
  const cart = await buildCart(req.body.productIds, req.user);
  const tranId = `PX${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date();

  const { insertedId } = await col('orders').insertOne({
    buyerId: req.user.id,
    buyerName: req.user.name,
    buyerEmail: req.user.email,
    items: cart.items,
    subtotal: cart.subtotal,
    discount: cart.discount,
    totalAmount: cart.totalAmount,
    currency: 'BDT',
    transactionId: tranId,
    paymentStatus: 'unpaid',
    orderStatus: 'pending',
    createdAt: now,
    updatedAt: now,
  });
  await col('payments').insertOne({
    transactionId: tranId,
    orderId: String(insertedId),
    buyerId: req.user.id,
    buyerName: req.user.name,
    buyerEmail: req.user.email,
    gateway: 'SSLCommerz',
    amount: cart.totalAmount,
    currency: 'BDT',
    status: 'PENDING',
    createdAt: now,
  });

  const phone = typeof req.body.phone === 'string' && req.body.phone.trim() ? req.body.phone.trim() : '01700000000';
  try {
    const gatewayUrl = await sslc.initSession({
      total_amount: cart.totalAmount.toFixed(2),
      currency: 'BDT',
      tran_id: tranId,
      success_url: `${env.serverUrl}/api/payments/success`,
      fail_url: `${env.serverUrl}/api/payments/fail`,
      cancel_url: `${env.serverUrl}/api/payments/cancel`,
      ipn_url: `${env.serverUrl}/api/payments/ipn`,
      cus_name: req.user.name,
      cus_email: req.user.email,
      cus_add1: 'Dhaka',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      cus_phone: phone,
      shipping_method: 'NO',
      product_name: cart.items.map((i) => i.name).join(', ').slice(0, 200),
      product_category: 'Digital Products',
      product_profile: 'non-physical-goods',
    });
    res.json({ success: true, data: { gatewayUrl, transactionId: tranId, orderId: insertedId } });
  } catch (err) {
    await markUnpaid(tranId, 'failed', 'FAILED');
    throw err;
  }
});

// Browser redirects from SSLCommerz (POST). Final status is decided by server-side validation.
exports.success = asyncHandler(async (req, res) => {
  const { tran_id: tranId, val_id: valId } = data(req);
  try {
    const result = await finalizeOrder(tranId, valId);
    if (result.ok) return res.redirect(303, `${clientBase}/payment/success?tran_id=${encodeURIComponent(tranId)}`);
  } catch (err) {
    console.error('Payment validation error', err.message);
  }
  res.redirect(303, `${clientBase}/payment/failed?tran_id=${encodeURIComponent(tranId || '')}`);
});

exports.fail = asyncHandler(async (req, res) => {
  const { tran_id: tranId } = data(req);
  if (tranId) await markUnpaid(tranId, 'failed', 'FAILED');
  res.redirect(303, `${clientBase}/payment/failed?tran_id=${encodeURIComponent(tranId || '')}`);
});

exports.cancel = asyncHandler(async (req, res) => {
  const { tran_id: tranId } = data(req);
  if (tranId) await markUnpaid(tranId, 'cancelled', 'CANCELLED');
  res.redirect(303, `${clientBase}/payment/cancelled?tran_id=${encodeURIComponent(tranId || '')}`);
});

// Server-to-server notification from SSLCommerz
exports.ipn = asyncHandler(async (req, res) => {
  const { tran_id: tranId, val_id: valId, status } = data(req);
  try {
    if (tranId && valId && ['VALID', 'VALIDATED'].includes(status)) await finalizeOrder(tranId, valId);
  } catch (err) {
    console.error('IPN error', err.message);
  }
  res.status(200).send('OK');
});
