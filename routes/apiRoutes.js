const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const bookingController = require('../controllers/bookingController');
const { requireRole } = require('../middleware/auth');

// Server-to-server Razorpay webhook (verified via HMAC-SHA256 raw body signature)
router.post('/webhooks/razorpay', bookingController.razorpayWebhook);

// Real MongoDB aggregation analytics APIs
router.get('/analytics/provider', requireRole('provider'), analyticsController.providerAnalytics);
router.get('/analytics/admin', requireRole('admin'), analyticsController.adminAnalytics);

module.exports = router;
