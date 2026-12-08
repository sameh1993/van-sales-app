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

/**
 * نسخة الـ API من requireLogin: ترد 401 JSON بدل التحويل لصفحة الدخول،
 * عشان تطبيق /app يعرف يوجّه المستخدم بنفسه.
 */
function requireApiLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد' });
  }
  res.locals.currentUser = req.session.user;
  next();
}

/** نسخة الـ API من requireRole: 401 لو مش مسجل، 403 لو الدور مش مسموح. */
function requireApiRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لهذا الإجراء' });
    }
    next();
  };
}

module.exports = { requireLogin, requireRole, requireApiLogin, requireApiRole };
