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

    // عدادات العناصر المعلّقة للشريط الجانبي (badges على الروابط)
    try {
      const pool = require('../config/db');
      const user = req.session.user;
      const userRepId = Number(user.repId || 0);

      // أذون الصرف المعلّقة (pending) الموجهة للمستخدم (إذا كان مندوب) أو جميعها (إذا كان أمين مخزن/إدارة)
      if (res.locals.can('issue_voucher.view')) {
        if (userRepId > 0) {
          const [[r1]] = await pool.query(
            `SELECT COUNT(*) AS c FROM issue_vouchers WHERE rep_id=? AND status='pending'`,
            [userRepId]
          );
          res.locals.pendingIssueVouchersCount = Number(r1.c || 0);
        } else {
          const [[r1]] = await pool.query(
            `SELECT COUNT(*) AS c FROM issue_vouchers WHERE status='pending'`
          );
          res.locals.pendingIssueVouchersCount = Number(r1.c || 0);
        }
      } else {
        res.locals.pendingIssueVouchersCount = 0;
      }

      // التوريدات النقدية المعلّقة (pending)
      if (res.locals.can('cash_transfer.confirm') || res.locals.can('cash_transfer.request')) {
        const [[r2]] = await pool.query(
          `SELECT COUNT(*) AS c FROM cash_remittances WHERE status='pending'`
        );
        res.locals.pendingCashRemittancesCount = Number(r2.c || 0);
      } else {
        res.locals.pendingCashRemittancesCount = 0;
      }

      // طلبات سداد الموردين المعلّقة (pending_approval)
      if (res.locals.can('supplier_payment.view') || res.locals.can('supplier_payment.approve') || res.locals.can('supplier_payment.execute')) {
        const [[r3]] = await pool.query(
          `SELECT COUNT(*) AS c FROM supplier_payment_requests WHERE status='pending_approval'`
        );
        res.locals.pendingSupplierPaymentsCount = Number(r3.c || 0);
      } else {
        res.locals.pendingSupplierPaymentsCount = 0;
      }

      // الفوركاستات بانتظار الاعتماد (proposed) - للمشرفين ومديري المبيعات والمخازن
      if (res.locals.can('forecast.approve') || res.locals.can('forecast.view')) {
        const [[r4]] = await pool.query(
          `SELECT COUNT(*) AS c FROM forecasts WHERE status='proposed'`
        );
        res.locals.proposedForecastsCount = Number(r4.c || 0);
      } else {
        res.locals.proposedForecastsCount = 0;
      }

      // تحويلات المناديب المعلّقة (pending) الموجهة للمستخدم
      if (res.locals.can('rep_transfer.view') || res.locals.can('rep_transfer.create') || userRepId > 0) {
        if (userRepId > 0) {
          const [[r5]] = await pool.query(
            `SELECT COUNT(*) AS c FROM rep_transfers WHERE to_rep_id=? AND status='pending'`,
            [userRepId]
          );
          res.locals.pendingRepTransfersCount = Number(r5.c || 0);
        } else {
          res.locals.pendingRepTransfersCount = 0;
        }
      } else {
        res.locals.pendingRepTransfersCount = 0;
      }
    } catch (_e) {
      res.locals.pendingIssueVouchersCount = 0;
      res.locals.pendingCashRemittancesCount = 0;
      res.locals.pendingSupplierPaymentsCount = 0;
      res.locals.proposedForecastsCount = 0;
      res.locals.pendingRepTransfersCount = 0;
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
