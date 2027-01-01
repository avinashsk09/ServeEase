const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { isAuthenticated, requireRole } = require('../middleware/auth');
const { bookingValidation, reviewValidation } = require('../middleware/validators');

// Public/customer slot availability check (must stay before /:id)
router.get('/availability', bookingController.getAvailability);

router.use(isAuthenticated);

router.post('/', requireRole('customer'), bookingValidation, bookingController.createBooking);
router.post('/:id/payment/order', requireRole('customer'), bookingController.createPaymentOrder);
router.post('/:id/payment/verify', requireRole('customer'), bookingController.verifyPayment);
router.get('/:id', bookingController.showBooking);
router.patch('/:id/status', bookingController.updateStatus);
router.post('/:id/review', requireRole('customer'), reviewValidation, bookingController.submitReview);
router.get('/:id/invoice', bookingController.showInvoice);

module.exports = router;
