const mongoose = require('mongoose');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Review = require('../models/Review');
const User = require('../models/User');
const { escapeRegex } = require('../utils/helpers');
const { SORT_OPTIONS, TIME_SLOTS, TAX_RATE } = require('../utils/constants');

/**
 * GET / — Public Marketplace Landing Page
 */
exports.showHome = async (req, res, next) => {
  try {
    const [categories, approvedProviderIds, recentReviews] = await Promise.all([
      Category.find({ isActive: true }).sort({ name: 1 }).lean(),
      User.find({ role: 'provider', isActive: true, 'providerProfile.approvalStatus': 'approved' }).distinct('_id'),
      Review.find().sort({ createdAt: -1 }).limit(3).populate('customer', 'name city').populate('service', 'title').lean(),
    ]);

    const [featuredServices, categoryCounts, totalServices] = await Promise.all([
      Service.find({
        isAvailable: true,
        provider: { $in: approvedProviderIds },
      })
        .sort({ ratingAvg: -1, ratingCount: -1, createdAt: -1 })
        .limit(6)
        .populate('category', 'name slug')
        .populate('provider', 'name city providerProfile')
        .lean(),
      Service.aggregate([
        { $match: { isAvailable: true, provider: { $in: approvedProviderIds } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
      Service.countDocuments({ isAvailable: true, provider: { $in: approvedProviderIds } }),
    ]);
    const countMap = Object.fromEntries(categoryCounts.map((c) => [c._id.toString(), c.count]));

    res.render('home', {
      title: 'ServeEase — Online Service Booking & Management System',
      categories: categories.map((c) => ({ ...c, serviceCount: countMap[c._id.toString()] || 0 })),
      featuredServices,
      recentReviews,
      stats: {
        categories: categories.length,
        providers: approvedProviderIds.length,
        services: totalServices,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /services — Browse, Search & Filter Services
 */
exports.listServices = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const categorySlug = (req.query.category || '').trim();
    const maxPrice = Number(req.query.maxPrice) > 0 ? Number(req.query.maxPrice) : null;
    const sort = SORT_OPTIONS.some((o) => o.value === req.query.sort) ? req.query.sort : 'recommended';

    const [categories, approvedProviderIds] = await Promise.all([
      Category.find({ isActive: true }).sort({ name: 1 }).lean(),
      User.find({ role: 'provider', isActive: true, 'providerProfile.approvalStatus': 'approved' }).distinct('_id'),
    ]);

    const query = {
      isAvailable: true,
      provider: { $in: approvedProviderIds },
    };

    if (categorySlug) {
      const cat = categories.find((c) => c.slug === categorySlug);
      if (cat) query.category = cat._id;
      else query.category = null;
    }

    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      query.$or = [{ title: rx }, { description: rx }];
    }

    if (maxPrice) {
      query.price = { $lte: maxPrice };
    }

    const sortMap = {
      recommended: { ratingAvg: -1, createdAt: -1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      rating_desc: { ratingAvg: -1, ratingCount: -1 },
    };

    const services = await Service.find(query)
      .sort(sortMap[sort])
      .populate('category', 'name slug')
      .populate('provider', 'name city providerProfile')
      .lean();

    // JSON mode for live AbortController-backed search & filtering (no page reload)
    if (req.query.format === 'json' || (req.get('Accept') || '').includes('application/json')) {
      return res.json({
        count: services.length,
        filters: { q, category: categorySlug, maxPrice: maxPrice || '', sort },
        services: services.map((s) => ({
          id: s._id,
          title: s.title,
          description: s.description,
          price: s.price,
          durationMinutes: s.durationMinutes,
          serviceArea: s.serviceArea || '',
          ratingAvg: s.ratingAvg || 0,
          ratingCount: s.ratingCount || 0,
          categoryName: s.category ? s.category.name : 'Service',
          providerName:
            (s.provider && s.provider.providerProfile && s.provider.providerProfile.businessName) ||
            (s.provider ? s.provider.name : 'Provider'),
        })),
      });
    }

    res.render('services/index', {
      title: 'Browse Services',
      services,
      categories,
      sortOptions: SORT_OPTIONS,
      filters: { q, category: categorySlug, maxPrice: maxPrice || '', sort },
      hasActiveFilters: Boolean(q || categorySlug || maxPrice),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /services/:id — Service Detail, Provider Info, Reviews & Booking Form
 */
exports.showService = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Service not found.');
      err.status = 404;
      return next(err);
    }

    const service = await Service.findById(req.params.id)
      .populate('category', 'name slug')
      .populate('provider', 'name city phone providerProfile isActive')
      .lean();

    if (!service || !service.provider || !service.provider.isActive) {
      const err = new Error('Service not found.');
      err.status = 404;
      return next(err);
    }

    // Only approved & available services are visible to guests/customers
    const isOwnerOrAdmin =
      req.session &&
      (req.session.userRole === 'admin' || req.session.userId === service.provider._id.toString());
    if (
      !isOwnerOrAdmin &&
      (!service.isAvailable || service.provider.providerProfile.approvalStatus !== 'approved')
    ) {
      const err = new Error('This service is currently unavailable.');
      err.status = 404;
      return next(err);
    }

    const approvedProviderIds = await User.find({
      role: 'provider',
      isActive: true,
      'providerProfile.approvalStatus': 'approved',
    }).distinct('_id');

    const [reviews, relatedServices] = await Promise.all([
      Review.find({ service: service._id })
        .sort({ createdAt: -1 })
        .populate('customer', 'name city')
        .lean(),
      Service.find({
        _id: { $ne: service._id },
        category: service.category._id,
        isAvailable: true,
        provider: { $in: approvedProviderIds },
      })
        .limit(3)
        .populate('provider', 'name providerProfile')
        .lean(),
    ]);

    const taxAmount = Math.round(service.price * TAX_RATE);
    const totalAmount = service.price + taxAmount;

    res.render('services/detail', {
      title: service.title,
      service,
      reviews,
      relatedServices,
      timeSlots: TIME_SLOTS,
      taxRate: TAX_RATE,
      taxAmount,
      totalAmount,
      minDate: new Date().toISOString().split('T')[0],
    });
  } catch (err) {
    return next(err);
  }
};
