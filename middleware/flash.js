function flashMiddleware(req, res, next) {
  req.flash = function addFlash(type, message) {
    if (!req.session) return;
    if (!req.session.flash) req.session.flash = [];
    req.session.flash.push({ type, message });
  };

  res.locals.flash = (req.session && req.session.flash) ? req.session.flash : [];
  if (req.session) {
    req.session.flash = [];
  }

  next();
}

module.exports = flashMiddleware;
