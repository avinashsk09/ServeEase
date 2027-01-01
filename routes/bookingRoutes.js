const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { isAuthenticated, requireRole } = require('../middleware/auth');
const { bookingValidation, reviewValidation } = require('../middleware/validators');

router.use(isAuthenticated);

router.post('/', requireRole('customer'), bookingValidation, bookingController.createBooking);
router.get('/:id', bookingController.showBooking);
router.patch('/:id/status', bookingController.updateStatus);
router.post('/:id/review', requireRole('customer'), reviewValidation, bookingController.submitReview);
router.get('/:id/invoice', bookingController.showInvoice);

module.exports = router;
