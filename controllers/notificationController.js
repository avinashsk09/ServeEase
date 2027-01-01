const mongoose = require('mongoose');
const Notification = require('../models/Notification');

exports.listNotifications = async (req, res, next) => {
  try {
    const filter = req.query.filter === 'unread' ? 'unread' : 'all';
    const query = { recipient: req.session.userId };
    if (filter === 'unread') {
      query.isRead = false;
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ recipient: req.session.userId, isRead: false }),
    ]);

    return res.render('notifications/index', {
      title: 'Notifications',
      activePage: 'notifications',
      notifications,
      unreadCount,
      filter,
    });
  } catch (err) {
    return next(err);
  }
};

exports.markRead = async (req, res, next) => {
  try {
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      await Notification.findOneAndUpdate(
        { _id: req.params.id, recipient: req.session.userId },
        { $set: { isRead: true, readAt: new Date() } }
      );
    }
    return res.redirect(req.get('Referer') || '/notifications');
  } catch (err) {
    return next(err);
  }
};

exports.markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.session.userId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    req.flash('success', 'All notifications marked as read.');
    return res.redirect('/notifications');
  } catch (err) {
    return next(err);
  }
};

exports.unreadCountJson = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.session.userId,
      isRead: false,
    });
    return res.json({ unreadCount });
  } catch (err) {
    return next(err);
  }
};
