const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Notification = require('../models/Notification');
const { BOOKING_STATUSES } = require('../utils/constants');
const { slugify } = require('../utils/helpers');

exports.dashboard = async (req, res, next) => {
  try {
    const [
      customersCount,
      providersCount,
      pendingProvidersCount,
      categoriesCount,
      servicesCount,
      bookings,
      pendingProviders,
      recentBookings,
    ] = await Promise.all([
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'provider' }),
      User.countDocuments({ role: 'provider', 'providerProfile.approvalStatus': 'pending' }),
      Category.countDocuments(),
      Service.countDocuments(),
      Booking.find().select('status pricing.totalAmount').lean(),
      User.find({ role: 'provider', 'providerProfile.approvalStatus': 'pending' })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Booking.find()
        .sort({ createdAt: -1 })
        .limit(6)
        .populate('customer', 'name')
        .populate('provider', 'name providerProfile')
        .lean(),
    ]);

    const completedRevenue = bookings
      .filter((b) => b.status === 'Completed')
      .reduce((sum, b) => sum + (b.pricing?.totalAmount || 0), 0);

    res.render('admin/dashboard', {
      title: 'Admin Dashboard',
      activePage: 'dashboard',
      stats: {
        customers: customersCount,
        providers: providersCount,
        pendingProviders: pendingProvidersCount,
        categories: categoriesCount,
        services: servicesCount,
        bookings: bookings.length,
        completedBookings: bookings.filter((b) => b.status === 'Completed').length,
        revenue: completedRevenue,
      },
      pendingProviders,
      recentBookings,
    });
  } catch (err) {
    return next(err);
  }
};

exports.listUsers = async (req, res, next) => {
  try {
    const roleFilter = ['customer', 'provider'].includes(req.query.role) ? req.query.role : '';
    const approvalFilter = ['pending', 'approved', 'rejected'].includes(req.query.approval)
      ? req.query.approval
      : '';

    const query = { role: { $ne: 'admin' } };
    if (roleFilter) query.role = roleFilter;
    if (approvalFilter) {
      query.role = 'provider';
      query['providerProfile.approvalStatus'] = approvalFilter;
    }

    const users = await User.find(query).sort({ createdAt: -1 }).lean();

    res.render('admin/users', {
      title: 'Manage Users & Providers',
      activePage: 'users',
      users,
      filters: { role: roleFilter, approval: approvalFilter },
    });
  } catch (err) {
    return next(err);
  }
};

exports.approveProvider = async (req, res, next) => {
  try {
    const { decision, reason } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      req.flash('error', 'Invalid approval decision.');
      return res.redirect('/admin/users?role=provider');
    }

    const provider = await User.findOne({ _id: req.params.id, role: 'provider' });
    if (!provider) {
      req.flash('error', 'Provider not found.');
      return res.redirect('/admin/users?role=provider');
    }

    provider.providerProfile.approvalStatus = decision;
    provider.providerProfile.rejectionReason = decision === 'rejected' ? (reason || 'Rejected by admin.') : '';
    await provider.save();

    try {
      await Notification.create({
        recipient: provider._id,
        type: 'provider_approval',
        title: decision === 'approved' ? 'Provider Account Approved!' : 'Provider Application Update',
        message:
          decision === 'approved'
            ? 'Your provider profile is now live. Customers can view and book your services.'
            : `Your application was declined: ${provider.providerProfile.rejectionReason}`,
        link: '/provider/dashboard',
      });
    } catch (nErr) {
      console.warn('[Notification] Failed to create approval notification:', nErr.message);
    }

    req.flash(
      decision === 'approved' ? 'success' : 'info',
      `Provider "${provider.providerProfile.businessName || provider.name}" marked as ${decision}.`
    );
    return res.redirect(req.get('Referer') || '/admin/users?role=provider');
  } catch (err) {
    return next(err);
  }
};

exports.toggleUserActive = async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' } });
    if (!user) {
      req.flash('error', 'User not found.');
      return res.redirect('/admin/users');
    }
    user.isActive = !user.isActive;
    await user.save();
    req.flash('info', `${user.name}'s account is now ${user.isActive ? 'active' : 'deactivated'}.`);
    return res.redirect(req.get('Referer') || '/admin/users');
  } catch (err) {
    return next(err);
  }
};

exports.listCategories = async (req, res, next) => {
  try {
    const [categories, serviceCounts] = await Promise.all([
      Category.find().sort({ name: 1 }).lean(),
      Service.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
    ]);
    const countMap = Object.fromEntries(serviceCounts.map((c) => [c._id.toString(), c.count]));

    res.render('admin/categories', {
      title: 'Manage Categories',
      activePage: 'categories',
      categories: categories.map((c) => ({ ...c, serviceCount: countMap[c._id.toString()] || 0 })),
      editingCategory: null,
      errors: [],
    });
  } catch (err) {
    return next(err);
  }
};

exports.createCategory = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      req.flash('error', errors.array()[0].msg);
      return res.redirect('/admin/categories');
    }
    const existing = await Category.findOne({ slug: slugify(req.body.name) });
    if (existing) {
      req.flash('error', 'A category with that name already exists.');
      return res.redirect('/admin/categories');
    }
    await Category.create({
      name: req.body.name,
      description: req.body.description || '',
      icon: req.body.icon || 'wrench',
    });
    req.flash('success', `Category "${req.body.name}" created.`);
    return res.redirect('/admin/categories');
  } catch (err) {
    return next(err);
  }
};

exports.updateCategory = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      req.flash('error', errors.array()[0].msg);
      return res.redirect('/admin/categories');
    }
    const cat = await Category.findById(req.params.id);
    if (!cat) {
      req.flash('error', 'Category not found.');
      return res.redirect('/admin/categories');
    }
    cat.name = req.body.name;
    cat.description = req.body.description || '';
    cat.isActive = req.body.isActive !== 'false';
    await cat.save();
    req.flash('success', `Category "${cat.name}" updated.`);
    return res.redirect('/admin/categories');
  } catch (err) {
    return next(err);
  }
};

exports.deleteCategory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      req.flash('error', 'Invalid category.');
      return res.redirect('/admin/categories');
    }
    const serviceCount = await Service.countDocuments({ category: req.params.id });
    if (serviceCount > 0) {
      req.flash('error', `Cannot delete category because ${serviceCount} service(s) are still listed under it.`);
      return res.redirect('/admin/categories');
    }
    const deleted = await Category.findByIdAndDelete(req.params.id);
    req.flash('info', deleted ? `Category "${deleted.name}" deleted.` : 'Category not found.');
    return res.redirect('/admin/categories');
  } catch (err) {
    return next(err);
  }
};

exports.listBookings = async (req, res, next) => {
  try {
    const statusFilter = BOOKING_STATUSES.includes(req.query.status) ? req.query.status : '';
    const query = statusFilter ? { status: statusFilter } : {};

    const bookings = await Booking.find(query)
      .sort({ createdAt: -1 })
      .populate('customer', 'name email phone')
      .populate('provider', 'name providerProfile')
      .lean();

    res.render('admin/bookings', {
      title: 'Monitor All Bookings',
      activePage: 'bookings',
      bookings,
      statusFilter,
      statuses: BOOKING_STATUSES,
    });
  } catch (err) {
    return next(err);
  }
};
