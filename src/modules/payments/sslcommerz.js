const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');

const base = () => (env.sslc.isLive ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com');

function assertConfigured() {
  if (!env.sslc.storeId || !env.sslc.storePassword) throw new ApiError(503, 'Payment gateway is not configured');
}

async function initSession(payload) {
  assertConfigured();
  const body = new URLSearchParams({
    store_id: env.sslc.storeId,
    store_passwd: env.sslc.storePassword,
    ...payload,
  });
  let data;
  try {
    const r = await fetch(`${base()}/gwprocess/v4/api.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    data = await r.json();
  } catch {
    throw new ApiError(502, 'Could not reach the payment gateway');
  }
  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw new ApiError(502, data.failedreason || 'Payment gateway rejected the request');
  }
  return data.GatewayPageURL;
}

/** Server-to-server validation; this, not the browser redirect, decides if an order is paid. */
async function validate(valId) {
  assertConfigured();
  const url = new URL(`${base()}/validator/api/validationserverAPI.php`);
  url.search = new URLSearchParams({
    val_id: valId,
    store_id: env.sslc.storeId,
    store_passwd: env.sslc.storePassword,
    format: 'json',
  }).toString();
  try {
    const r = await fetch(url);
    return await r.json();
  } catch {
    throw new ApiError(502, 'Could not validate the payment');
  }
}

module.exports = { initSession, validate };
