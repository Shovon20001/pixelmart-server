const { ObjectId } = require('mongodb');
const { col } = require('../../config/db');
const sslc = require('./sslcommerz');

/** Idempotent: safe to call from both the success redirect and the IPN. */
async function finalizeOrder(tranId, valId) {
  const order = await col('orders').findOne({ transactionId: tranId });
  if (!order) return { ok: false, reason: 'ORDER_NOT_FOUND' };
  if (order.paymentStatus === 'paid') return { ok: true, order };
  if (!valId) return { ok: false, order, reason: 'NO_VAL_ID' };

  const v = await sslc.validate(valId);
  const validStatus = ['VALID', 'VALIDATED'].includes(v.status);
  const amountOk = Math.abs(Number(v.amount) - order.totalAmount) < 0.01;
  const currencyOk = (v.currency_type || v.currency) === order.currency;
  const tranOk = v.tran_id === tranId;

  if (!validStatus || !amountOk || !currencyOk || !tranOk) {
    await markUnpaid(tranId, 'failed', 'FAILED', { gatewayStatus: v.status || 'INVALID' });
    return { ok: false, order, reason: 'VALIDATION_FAILED' };
  }

  // Atomic guard: only one request can flip unpaid -> paid
  const paid = await col('orders').findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: 'paid' } },
    { $set: { paymentStatus: 'paid', orderStatus: 'completed', paidAt: new Date(), updatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!paid) return { ok: true, order: await col('orders').findOne({ _id: order._id }) };

  await col('payments').updateOne(
    { transactionId: tranId },
    {
      $set: {
        status: 'VALID',
        gatewayStatus: v.status,
        valId,
        bankTranId: v.bank_tran_id || null,
        cardType: v.card_type || null, // card numbers are never stored
        validatedAt: new Date(),
      },
    }
  );
  await col('products').updateMany(
    { _id: { $in: paid.items.map((i) => new ObjectId(i.productId)) } },
    { $inc: { totalSales: 1 } }
  );
  return { ok: true, order: paid };
}

async function markUnpaid(tranId, paymentStatus, payStatus, extra = {}) {
  const res = await col('orders').updateOne(
    { transactionId: tranId, paymentStatus: 'unpaid' },
    {
      $set: {
        paymentStatus,
        orderStatus: paymentStatus === 'cancelled' ? 'cancelled' : 'failed',
        updatedAt: new Date(),
      },
    }
  );
  if (res.matchedCount) {
    await col('payments').updateOne({ transactionId: tranId }, { $set: { status: payStatus, ...extra, validatedAt: new Date() } });
  }
}

module.exports = { finalizeOrder, markUnpaid };
