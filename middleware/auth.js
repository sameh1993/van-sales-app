function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  res.locals.currentUser = req.session.user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) return res.redirect('/login');
    if (!roles.includes(req.session.user.role)) {
      req.flash('error', 'ليس لديك صلاحية للوصول لهذه الصفحة');
      return res.redirect('/dashboard');
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };
