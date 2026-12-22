function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  return loadAuthorization(req, res, next);
}

const authorizationModel = require('../models/authorizationModel');

async function loadAuthorization(req, res, next) {
  try {
    req.authorization ||= await authorizationModel.getUserAuthorization(req.session.user.id);
    req.session.user.permissions = Object.keys(req.authorization.grants);
    res.locals.currentUser = { ...req.session.user, permissions: req.session.user.permissions };
    res.locals.can = (code) => authorizationModel.hasPermission(req.authorization, code);

    // عدد الإشعارات غير المقروءة للمستخدم الحالي (لشريط التنبيه في الهيدر)
    try {
      const notificationModel = require('../models/notificationModel');
      const count = await notificationModel.getUnreadCount(req.session.user.id);
      res.locals.unreadNotifCount = Number(count.count || 0);
    } catch (_e) {
      res.locals.unreadNotifCount = 0;
    }

    return next();
  } catch (err) { return next(err); }
}

function forbidden(req, res) {
  if (String(req.originalUrl || req.path).startsWith('/api/')) {
    return res.status(403).json({ error: 'ليس لديك صلاحية لهذا الإجراء', code: 'FORBIDDEN' });
  }
  req.flash('error', 'ليس لديك صلاحية للوصول لهذه الصفحة');
  return res.redirect('/dashboard');
}

function can(permissionCode) {
  return async (req, res, next) => {
    if (!req.session.user) {
      if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد', code: 'AUTH_REQUIRED' });
      return res.redirect('/login');
    }
    try {
      const authz = req.authorization || await authorizationModel.getUserAuthorization(req.session.user.id);
      if (!authorizationModel.hasPermission(authz, permissionCode)) return forbidden(req, res);
      req.authorization = authz;
      req.permissionCode = permissionCode;
      req.session.user.permissions = Object.keys(authz.grants);
      res.locals.currentUser = { ...req.session.user, permissions: req.session.user.permissions };
      res.locals.can = (code) => authorizationModel.hasPermission(authz, code);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

function canAny(...permissionCodes) {
  return async (req, res, next) => {
    if (!req.session.user) {
      if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد', code: 'AUTH_REQUIRED' });
      return res.redirect('/login');
    }
    try {
      const authz = req.authorization || await authorizationModel.getUserAuthorization(req.session.user.id);
      if (!permissionCodes.some((code) => authorizationModel.hasPermission(authz, code))) return forbidden(req, res);
      req.authorization = authz;
      req.permissionCode = permissionCodes.find((code) => authorizationModel.hasPermission(authz, code));
      req.session.user.permissions = Object.keys(authz.grants);
      res.locals.currentUser = { ...req.session.user, permissions: req.session.user.permissions };
      res.locals.can = (code) => authorizationModel.hasPermission(authz, code);
      return next();
    } catch (err) { return next(err); }
  };
}

/**
 * نسخة الـ API من requireLogin: ترد 401 JSON بدل التحويل لصفحة الدخول،
 * عشان تطبيق /app يعرف يوجّه المستخدم بنفسه.
 */
function requireApiLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'الجلسة انتهت — سجّل الدخول من جديد', code: 'AUTH_REQUIRED' });
  }
  res.locals.currentUser = req.session.user;
  next();
}

/** نسخة الـ API من requireRole: 401 لو مش مسجل، 403 لو الدور مش مسموح. */
function requireApiRole() {
  throw new Error('requireApiRole is removed; use can(permissionCode)');
}

function requireRole() {
  throw new Error('requireRole is removed; use can(permissionCode)');
}

module.exports = { requireLogin, requireRole, requireApiLogin, requireApiRole, can, canAny };
