const { getDashboardRouteForRole } = require('../utils/helpers');

function isAuthenticated(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  req.flash('error', 'Please sign in to continue.');
  return res.redirect('/auth/login');
}

function isGuest(req, res, next) {
  if (req.session && req.session.userId && req.session.userRole) {
    return res.redirect(getDashboardRouteForRole(req.session.userRole));
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      req.flash('error', 'Please sign in to access this page.');
      return res.redirect('/auth/login');
    }
    if (!allowedRoles.includes(req.session.userRole)) {
      const err = new Error('You do not have permission to access this page for your account role.');
      err.status = 403;
      return next(err);
    }
    return next();
  };
}

module.exports = {
  isAuthenticated,
  isGuest,
  requireRole,
};
