const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { isAuthenticated, isGuest } = require('../middleware/auth');
const {
  loginValidation,
  registerCustomerValidation,
  registerProviderValidation,
} = require('../middleware/validators');

router.get('/login', isGuest, authController.showLogin);
router.post('/login', isGuest, loginValidation, authController.login);

router.get('/register', isGuest, (req, res) => res.redirect('/auth/register/customer'));
router.get('/register/customer', isGuest, authController.showRegisterCustomer);
router.post('/register/customer', isGuest, registerCustomerValidation, authController.registerCustomer);

router.get('/register/provider', isGuest, authController.showRegisterProvider);
router.post('/register/provider', isGuest, registerProviderValidation, authController.registerProvider);

router.post('/logout', isAuthenticated, authController.logout);

module.exports = router;
