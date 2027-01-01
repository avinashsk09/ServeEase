const express = require('express');
const router = express.Router();
const providerController = require('../controllers/providerController');
const { requireRole } = require('../middleware/auth');
const { serviceValidation, profileValidation } = require('../middleware/validators');

router.use(requireRole('provider'));

router.get('/dashboard', providerController.dashboard);
router.get('/services', providerController.listServices);
router.get('/services/new', providerController.showNewServiceForm);
router.post('/services', serviceValidation, providerController.createService);
router.get('/services/:id/edit', providerController.showEditServiceForm);
router.put('/services/:id', serviceValidation, providerController.updateService);
router.delete('/services/:id', providerController.deleteService);

router.get('/bookings', providerController.listBookings);
router.get('/profile', providerController.showProfile);
router.put('/profile', profileValidation, providerController.updateProfile);

module.exports = router;
