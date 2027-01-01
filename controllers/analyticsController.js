const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Service = require('../models/Service');

/**
 * GET /api/analytics/provider — Real MongoDB aggregation for Provider earnings & ratings
 */
exports.providerAnalytics = async (req, res, next) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.session.userId);

    const [monthlyRevenue, completedJobsAgg, topServices] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            provider: providerId,
            $or: [{ status: 'Completed' }, { 'payment.status': 'PAID' }],
          },
        },
        {
          $group: {
            _id: {
              year: { $year: { $ifNull: ['$completedAt', '$createdAt'] } },
              month: { $month: { $ifNull: ['$completedAt', '$createdAt'] } },
            },
            revenue: { $sum: '$pricing.subtotal' },
            jobs: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $limit: 12 },
      ]),
      Booking.countDocuments({ provider: providerId, status: 'Completed' }),
      Service.find({ provider: providerId })
        .sort({ ratingAvg: -1, ratingCount: -1 })
        .limit(5)
        .select('title price ratingAvg ratingCount isAvailable')
        .lean(),
    ]);

    return res.json({
      monthlyRevenue: monthlyRevenue.map((r) => ({
        label: `${r._id.year}-${String(r._id.month).padStart(2, '0')}`,
        revenue: r.revenue,
        jobs: r.jobs,
      })),
      completedJobs: completedJobsAgg,
      topServices,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/analytics/admin — Real MongoDB aggregation for platform-wide Admin metrics
 */
exports.adminAnalytics = async (req, res, next) => {
  try {
    const [monthlyRevenue, completedJobsAgg, topServices] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            $or: [{ status: 'Completed' }, { 'payment.status': 'PAID' }],
          },
        },
        {
          $group: {
            _id: {
              year: { $year: { $ifNull: ['$completedAt', '$createdAt'] } },
              month: { $month: { $ifNull: ['$completedAt', '$createdAt'] } },
            },
            revenue: { $sum: '$pricing.totalAmount' },
            jobs: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $limit: 12 },
      ]),
      Booking.countDocuments({ status: 'Completed' }),
      Service.find()
        .sort({ ratingAvg: -1, ratingCount: -1 })
        .limit(5)
        .populate('provider', 'name providerProfile.businessName')
        .select('title price ratingAvg ratingCount provider')
        .lean(),
    ]);

    return res.json({
      monthlyRevenue: monthlyRevenue.map((r) => ({
        label: `${r._id.year}-${String(r._id.month).padStart(2, '0')}`,
        revenue: r.revenue,
        jobs: r.jobs,
      })),
      completedJobs: completedJobsAgg,
      topServices,
    });
  } catch (err) {
    return next(err);
  }
};
