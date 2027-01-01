const { validationResult } = require('express-validator');
const User = require('../models/User');
const { ROLES } = require('../utils/constants');
const { getDashboardRouteForRole } = require('../utils/helpers');

exports.showLogin = (req, res) => {
  res.render('auth/login', { title: 'Sign In', errors: [], formData: {} });
};

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const { email, password } = req.body;
    if (!errors.isEmpty()) {
      return res.status(400).render('auth/login', {
        title: 'Sign In',
        errors: errors.array(),
        formData: { email },
      });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).render('auth/login', {
        title: 'Sign In',
        errors: [{ msg: 'Invalid email address or password.' }],
        formData: { email },
      });
    }

    if (!user.isActive) {
      return res.status(403).render('auth/login', {
        title: 'Sign In',
        errors: [{ msg: 'Your account has been deactivated by an administrator.' }],
        formData: { email },
      });
    }

    // Transparently upgrade legacy bcrypt hashes to memory-hard scrypt on login
    if (typeof user.needsPasswordRehash === 'function' && user.needsPasswordRehash()) {
      user.password = password;
      await user.save();
    }

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.userId = user._id.toString();
      req.session.userRole = user.role;
      req.flash('success', `Welcome back, ${user.name.split(' ')[0]}!`);
      return req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.redirect(getDashboardRouteForRole(user.role));
      });
    });
  } catch (err) {
    return next(err);
  }
};

exports.showRegisterCustomer = (req, res) => {
  res.render('auth/register-customer', { title: 'Create Customer Account', errors: [], formData: {} });
};

exports.registerCustomer = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const { name, email, phone, city, password } = req.body;
    if (!errors.isEmpty()) {
      return res.status(400).render('auth/register-customer', {
        title: 'Create Customer Account',
        errors: errors.array(),
        formData: { name, email, phone, city },
      });
    }

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(409).render('auth/register-customer', {
        title: 'Create Customer Account',
        errors: [{ msg: 'An account with this email already exists.' }],
        formData: { name, email, phone, city },
      });
    }

    const user = await User.create({
      name,
      email,
      phone,
      city: city || '',
      password,
      role: ROLES.CUSTOMER,
    });

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.userId = user._id.toString();
      req.session.userRole = user.role;
      req.flash('success', `Welcome to ServeEase, ${user.name.split(' ')[0]}!`);
      return req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.redirect('/customer/dashboard');
      });
    });
  } catch (err) {
    return next(err);
  }
};

exports.showRegisterProvider = (req, res) => {
  res.render('auth/register-provider', { title: 'Join as a Service Provider', errors: [], formData: {} });
};

exports.registerProvider = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const { name, email, phone, city, password, businessName, specialty, experienceYears, bio } = req.body;
    if (!errors.isEmpty()) {
      return res.status(400).render('auth/register-provider', {
        title: 'Join as a Service Provider',
        errors: errors.array(),
        formData: { name, email, phone, city, businessName, specialty, experienceYears, bio },
      });
    }

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(409).render('auth/register-provider', {
        title: 'Join as a Service Provider',
        errors: [{ msg: 'An account with this email already exists.' }],
        formData: { name, email, phone, city, businessName, specialty, experienceYears, bio },
      });
    }

    const user = await User.create({
      name,
      email,
      phone,
      city: city || '',
      password,
      role: ROLES.PROVIDER,
      providerProfile: {
        businessName,
        specialty,
        experienceYears: Number(experienceYears) || 0,
        bio: bio || '',
        approvalStatus: 'pending',
      },
    });

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.userId = user._id.toString();
      req.session.userRole = user.role;
      req.flash('info', 'Provider account created! It is pending Admin approval before your services go live publicly.');
      return req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.redirect('/provider/dashboard');
      });
    });
  } catch (err) {
    return next(err);
  }
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('serveease.sid', { httpOnly: true, sameSite: 'lax', path: '/' });
    return res.redirect('/auth/login');
  });
};
