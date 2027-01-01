const crypto = require('crypto');

function csrfProtection(req, res, next) {
  if (req.session) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.locals.csrfToken = req.session.csrfToken;
  } else {
    res.locals.csrfToken = '';
  }

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const submitted =
    (req.body && req.body._csrf) ||
    req.get('x-csrf-token') ||
    req.query._csrf ||
    '';
  const expected = (req.session && req.session.csrfToken) || '';

  if (
    !submitted ||
    !expected ||
    submitted.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(expected))
  ) {
    const err = new Error('Invalid or expired security token. Please refresh the page and try again.');
    err.status = 403;
    return next(err);
  }

  return next();
}

module.exports = csrfProtection;
