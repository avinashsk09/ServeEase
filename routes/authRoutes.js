const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const oauthController = require('../controllers/oauthController');
const { isAuthenticated, isGuest } = require('../middleware/auth');
const {
  loginValidation,
  registerCustomerValidation,
  registerProviderValidation,
} = require('../middleware/validators');

router.get('/login', isGuest, authController.showLogin);
router.post('/login', isGuest, loginValidation, authController.login);

// Google OAuth 2.0 & WebAuthn Passkey challenge endpoints
router.get('/google', isGuest, oauthController.startGoogleAuth);
router.get('/google/callback', isGuest, oauthController.googleCallback);
router.post('/passkey/challenge', oauthController.issuePasskeyChallenge);

router.get('/register', isGuest, (req, res) => res.redirect('/auth/register/customer'));
router.get('/register/customer', isGuest, authController.showRegisterCustomer);
router.post('/register/customer', isGuest, registerCustomerValidation, authController.registerCustomer);

router.get('/register/provider', isGuest, authController.showRegisterProvider);
router.post('/register/provider', isGuest, registerProviderValidation, authController.registerProvider);

router.post('/logout', isAuthenticated, authController.logout);

module.exports = router;
