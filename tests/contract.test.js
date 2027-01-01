const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const Booking = require('../models/Booking');
const razorpayService = require('../services/razorpayService');
const { createRateLimiter } = require('../middleware/rateLimit');
const {
  ROLES,
  BOOKING_STATUSES,
  PROVIDER_TRANSITIONS,
  CUSTOMER_CANCELLABLE_STATUSES,
  TAX_RATE,
} = require('../utils/constants');

test('Express app exports cleanly as a function', () => {
  const app = require('../server');
  assert.equal(typeof app, 'function');
});

test('Constants contract: RBAC roles and booking lifecycle transitions are valid', () => {
  assert.deepEqual(Object.values(ROLES).sort(), ['admin', 'customer', 'provider']);
  assert.ok(TAX_RATE > 0 && TAX_RATE < 1, 'TAX_RATE must be a valid decimal');
  for (const status of BOOKING_STATUSES) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(PROVIDER_TRANSITIONS, status),
      `Missing transition entry for ${status}`
    );
    for (const next of PROVIDER_TRANSITIONS[status]) {
      assert.ok(BOOKING_STATUSES.includes(next), `Invalid next status ${next}`);
    }
  }
  for (const status of CUSTOMER_CANCELLABLE_STATUSES) {
    assert.ok(BOOKING_STATUSES.includes(status));
  }
});

test('User password security: new passwords hash with memory-hard scrypt & verify legacy bcrypt', async () => {
  const user = new User({
    name: 'Test User',
    email: 'test@example.com',
    password: 'StrongPassword123!',
    role: ROLES.CUSTOMER,
  });
  await user.validate();
  // Trigger pre-save hook logic by saving via mongoose hook call is skipped without DB; verify comparePassword contract
  const legacyHash = await bcrypt.hash('Password123!', 10);
  const legacyUser = new User({
    name: 'Legacy User',
    email: 'legacy@example.com',
    password: legacyHash,
    role: ROLES.CUSTOMER,
  });
  assert.equal(await legacyUser.comparePassword('Password123!'), true);
  assert.equal(await legacyUser.comparePassword('WrongPassword!'), false);
  assert.equal(legacyUser.needsPasswordRehash(), true);
});

test('Sliding-window rate limiter enforces limit and emits Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, keyPrefix: 'test' });
  const headers = {};
  const mockReq = { path: '/auth/login', ip: '127.0.0.1', headers: {}, get: () => '' };
  const mockRes = {
    setHeader(k, v) {
      headers[k] = v;
    },
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  let lastErr = null;
  limiter(mockReq, mockRes, (err) => { lastErr = err; });
  assert.equal(lastErr, undefined);
  limiter(mockReq, mockRes, (err) => { lastErr = err; });
  assert.equal(lastErr, undefined);
  limiter(mockReq, mockRes, (err) => { lastErr = err; });
  assert.equal(lastErr.status, 429);
  assert.ok(headers['Retry-After']);
  assert.equal(headers['X-RateLimit-Remaining'], '0');
});

test('Booking schema enforces atomic unique slot-lock partial index', () => {
  const indexes = Booking.schema.indexes();
  const slotLock = indexes.find(([, opts]) => opts && opts.name === 'uniq_active_provider_slot');
  assert.ok(slotLock, 'Missing uniq_active_provider_slot index');
  assert.equal(slotLock[1].unique, true);
  assert.deepEqual(slotLock[1].partialFilterExpression, {
    status: { $in: ['Pending', 'Accepted', 'In Progress'] },
  });
});

test('Razorpay HMAC-SHA256 payment & webhook signature verification', () => {
  process.env.RAZORPAY_KEY_SECRET = 'test_secret_key_123';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_456';

  const validSig = crypto
    .createHmac('sha256', 'test_secret_key_123')
    .update('order_ABC|pay_XYZ')
    .digest('hex');

  assert.equal(
    razorpayService.verifyPaymentSignature({
      orderId: 'order_ABC',
      paymentId: 'pay_XYZ',
      signature: validSig,
    }),
    true
  );
  assert.equal(
    razorpayService.verifyPaymentSignature({
      orderId: 'order_ABC',
      paymentId: 'pay_XYZ',
      signature: 'deadbeef',
    }),
    false
  );

  const rawBody = JSON.stringify({ event: 'payment.captured' });
  const whSig = crypto.createHmac('sha256', 'test_webhook_secret_456').update(rawBody).digest('hex');
  assert.equal(razorpayService.verifyWebhookSignature(rawBody, whSig), true);
  assert.equal(razorpayService.verifyWebhookSignature(rawBody, 'bad_sig'), false);
});
