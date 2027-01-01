const crypto = require('crypto');

function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

/**
 * Create a Razorpay Order strictly on the server using RAZORPAY_KEY_SECRET.
 * Amount must be passed in INR rupees; converted to paise (integer).
 */
async function createOrder({ amountInRupees, receipt, notes = {} }) {
  if (!isRazorpayConfigured()) {
    const err = new Error('Online payments are not configured yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing).');
    err.status = 503;
    throw err;
  }

  const amountPaise = Math.round(Number(amountInRupees) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    const err = new Error('Invalid payment amount.');
    err.status = 400;
    throw err;
  }

  const authHeader = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: String(receipt).slice(0, 40),
      notes,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Razorpay order creation failed (${res.status}): ${body.slice(0, 200)}`);
    err.status = 502;
    throw err;
  }

  return res.json();
}

/**
 * Verify Razorpay checkout payment signature using HMAC-SHA256 + timingSafeEqual.
 */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const sigBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

/**
 * Verify Razorpay webhook payload signature against RAZORPAY_WEBHOOK_SECRET.
 */
function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !rawBody || !signatureHeader) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const sigBuf = Buffer.from(String(signatureHeader), 'utf8');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

module.exports = {
  isRazorpayConfigured,
  createOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
};
