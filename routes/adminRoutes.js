const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { requireRole } = require('../middleware/auth');
const { categoryValidation } = require('../middleware/validators');

router.use(requireRole('admin'));

router.get('/dashboard', adminController.dashboard);
router.get('/users', adminController.listUsers);
router.patch('/providers/:id/approval', adminController.approveProvider);
router.patch('/users/:id/toggle-active', adminController.toggleUserActive);

router.get('/categories', adminController.listCategories);
router.post('/categories', categoryValidation, adminController.createCategory);
router.put('/categories/:id', categoryValidation, adminController.updateCategory);
router.delete('/categories/:id', adminController.deleteCategory);

router.get('/bookings', adminController.listBookings);

module.exports = router;
