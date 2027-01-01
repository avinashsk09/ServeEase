const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');
const { requireRole } = require('../middleware/auth');
const { profileValidation } = require('../middleware/validators');

router.use(requireRole('customer'));

router.get('/dashboard', customerController.dashboard);
router.get('/bookings', customerController.bookings);
router.get('/profile', customerController.showProfile);
router.put('/profile', profileValidation, customerController.updateProfile);

module.exports = router;
