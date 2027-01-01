const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const { BOOKING_STATUSES } = require('../utils/constants');

exports.dashboard = async (req, res, next) => {
  try {
    const providerId = req.session.userId;
    const [provider, servicesCount, bookings, recentRequests, reviews] = await Promise.all([
      User.findById(providerId).lean(),
      Service.countDocuments({ provider: providerId }),
      Booking.find({ provider: providerId }).select('status pricing.subtotal').lean(),
      Booking.find({ provider: providerId })
        .sort({ createdAt: -1 })
        .limit(6)
        .populate('customer', 'name phone city')
        .lean(),
      Review.find({ provider: providerId })
        .sort({ createdAt: -1 })
        .limit(4)
        .populate('customer', 'name')
        .populate('service', 'title')
        .lean(),
    ]);

    const stats = {
      services: servicesCount,
      pending: bookings.filter((b) => b.status === 'Pending').length,
      active: bookings.filter((b) => ['Accepted', 'In Progress'].includes(b.status)).length,
      completed: bookings.filter((b) => b.status === 'Completed').length,
      earnings: bookings
        .filter((b) => b.status === 'Completed')
        .reduce((sum, b) => sum + (b.pricing?.subtotal || 0), 0),
    };

    res.render('provider/dashboard', {
      title: 'Provider Dashboard',
      activePage: 'dashboard',
      provider,
      stats,
      recentRequests,
      reviews,
    });
  } catch (err) {
    return next(err);
  }
};

exports.listServices = async (req, res, next) => {
  try {
    const services = await Service.find({ provider: req.session.userId })
      .sort({ createdAt: -1 })
      .populate('category', 'name')
      .lean();

    res.render('provider/services', {
      title: 'My Services',
      activePage: 'services',
      services,
    });
  } catch (err) {
    return next(err);
  }
};

exports.showNewServiceForm = async (req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ name: 1 }).lean();
    res.render('provider/service-form', {
      title: 'Add New Service',
      activePage: 'services',
      mode: 'create',
      categories,
      service: { isAvailable: true, durationMinutes: 60 },
      errors: [],
    });
  } catch (err) {
    return next(err);
  }
};

exports.createService = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const categories = await Category.find({ isActive: true }).sort({ name: 1 }).lean();
    if (!errors.isEmpty()) {
      return res.status(400).render('provider/service-form', {
        title: 'Add New Service',
        activePage: 'services',
        mode: 'create',
        categories,
        service: req.body,
        errors: errors.array(),
      });
    }

    const catExists = await Category.findById(req.body.category);
    if (!catExists) {
      return res.status(400).render('provider/service-form', {
        title: 'Add New Service',
        activePage: 'services',
        mode: 'create',
        categories,
        service: req.body,
        errors: [{ msg: 'Selected category does not exist.' }],
      });
    }

    await Service.create({
      provider: req.session.userId,
      category: catExists._id,
      title: req.body.title,
      description: req.body.description,
      price: Number(req.body.price),
      durationMinutes: Number(req.body.durationMinutes),
      serviceArea: req.body.serviceArea || '',
      highlights: req.body.highlights || '',
      isAvailable: req.body.isAvailable === 'on' || req.body.isAvailable === 'true',
    });

    req.flash('success', `Service "${req.body.title}" added successfully.`);
    return res.redirect('/provider/services');
  } catch (err) {
    return next(err);
  }
};

exports.showEditServiceForm = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Service not found.');
      err.status = 404;
      return next(err);
    }

    const [service, categories] = await Promise.all([
      Service.findOne({ _id: req.params.id, provider: req.session.userId }).lean(),
      Category.find({ isActive: true }).sort({ name: 1 }).lean(),
    ]);

    if (!service) {
      const err = new Error('Service not found or access denied.');
      err.status = 404;
      return next(err);
    }

    res.render('provider/service-form', {
      title: `Edit: ${service.title}`,
      activePage: 'services',
      mode: 'edit',
      categories,
      service,
      errors: [],
    });
  } catch (err) {
    return next(err);
  }
};

exports.updateService = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Service not found.');
      err.status = 404;
      return next(err);
    }

    const service = await Service.findOne({ _id: req.params.id, provider: req.session.userId });
    if (!service) {
      const err = new Error('Service not found or access denied.');
      err.status = 404;
      return next(err);
    }

    const errors = validationResult(req);
    const categories = await Category.find({ isActive: true }).sort({ name: 1 }).lean();
    if (!errors.isEmpty()) {
      return res.status(400).render('provider/service-form', {
        title: `Edit: ${service.title}`,
        activePage: 'services',
        mode: 'edit',
        categories,
        service: { ...req.body, _id: service._id },
        errors: errors.array(),
      });
    }

    service.title = req.body.title;
    service.category = req.body.category;
    service.description = req.body.description;
    service.price = Number(req.body.price);
    service.durationMinutes = Number(req.body.durationMinutes);
    service.serviceArea = req.body.serviceArea || '';
    service.highlights = req.body.highlights || '';
    service.isAvailable = req.body.isAvailable === 'on' || req.body.isAvailable === 'true';
    await service.save();

    req.flash('success', `Service "${service.title}" updated.`);
    return res.redirect('/provider/services');
  } catch (err) {
    return next(err);
  }
};

exports.deleteService = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Service not found.');
      err.status = 404;
      return next(err);
    }
    const deleted = await Service.findOneAndDelete({
      _id: req.params.id,
      provider: req.session.userId,
    });
    if (!deleted) {
      const err = new Error('Service not found or access denied.');
      err.status = 404;
      return next(err);
    }
    req.flash('info', `Service "${deleted.title}" removed.`);
    return res.redirect('/provider/services');
  } catch (err) {
    return next(err);
  }
};

exports.listBookings = async (req, res, next) => {
  try {
    const statusFilter = BOOKING_STATUSES.includes(req.query.status) ? req.query.status : '';
    const query = { provider: req.session.userId };
    if (statusFilter) query.status = statusFilter;

    const bookings = await Booking.find(query)
      .sort({ createdAt: -1 })
      .populate('customer', 'name phone city email')
      .lean();

    res.render('provider/bookings', {
      title: 'Incoming Booking Requests',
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
    res.render('provider/profile', {
      title: 'Provider Profile',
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
      return res.status(400).render('provider/profile', {
        title: 'Provider Profile',
        activePage: 'profile',
        profile: user.toObject(),
        errors: errors.array(),
      });
    }

    user.name = req.body.name;
    user.phone = req.body.phone || '';
    user.city = req.body.city || '';
    user.address = req.body.address || '';
    user.providerProfile.businessName = req.body.businessName || user.providerProfile.businessName;
    user.providerProfile.specialty = req.body.specialty || user.providerProfile.specialty;
    user.providerProfile.experienceYears = Number(req.body.experienceYears) || 0;
    user.providerProfile.bio = req.body.bio || '';
    await user.save();

    req.flash('success', 'Provider profile updated successfully.');
    return res.redirect('/provider/profile');
  } catch (err) {
    return next(err);
  }
};
