const { validationResult } = require('express-validator');
const User = require('../models/User');
const Booking = require('../models/Booking');
const { BOOKING_STATUSES } = require('../utils/constants');

exports.dashboard = async (req, res, next) => {
  try {
    const customerId = req.session.userId;
    const [bookings, recentBookings] = await Promise.all([
      Booking.find({ customer: customerId }).select('status pricing.totalAmount').lean(),
      Booking.find({ customer: customerId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('provider', 'name providerProfile')
        .lean(),
    ]);

    const stats = {
      total: bookings.length,
      pending: bookings.filter((b) => b.status === 'Pending').length,
      active: bookings.filter((b) => ['Accepted', 'In Progress'].includes(b.status)).length,
      completed: bookings.filter((b) => b.status === 'Completed').length,
      totalSpent: bookings
        .filter((b) => b.status === 'Completed')
        .reduce((sum, b) => sum + (b.pricing?.totalAmount || 0), 0),
    };

    res.render('customer/dashboard', {
      title: 'Customer Dashboard',
      activePage: 'dashboard',
      stats,
      recentBookings,
    });
  } catch (err) {
    return next(err);
  }
};

exports.bookings = async (req, res, next) => {
  try {
    const statusFilter = BOOKING_STATUSES.includes(req.query.status) ? req.query.status : '';
    const query = { customer: req.session.userId };
    if (statusFilter) query.status = statusFilter;

    const bookings = await Booking.find(query)
      .sort({ createdAt: -1 })
      .populate('provider', 'name phone providerProfile')
      .lean();

    res.render('customer/bookings', {
      title: 'My Bookings',
      activePage: 'bookings',
      bookings,
      statusFilter,
      statuses: BOOKING_STATUSES,
    });
  } catch (err) {
    return next(err);
  }
};

exports.showProfile = async (req, res, next) => {
  try {
    const profile = await User.findById(req.session.userId).lean();
    res.render('customer/profile', {
      title: 'My Profile',
      activePage: 'profile',
      profile,
      errors: [],
    });
  } catch (err) {
    return next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const user = await User.findById(req.session.userId);
    if (!errors.isEmpty()) {
      return res.status(400).render('customer/profile', {
        title: 'My Profile',
        activePage: 'profile',
        profile: { ...user.toObject(), ...req.body },
        errors: errors.array(),
      });
    }

    user.name = req.body.name;
    user.phone = req.body.phone || '';
    user.address = req.body.address || '';
    user.city = req.body.city || '';
    await user.save();

    req.flash('success', 'Your profile has been updated.');
    return res.redirect('/customer/profile');
  } catch (err) {
    return next(err);
  }
};
