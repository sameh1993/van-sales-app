/**
 * Controller أذون الصرف (مع دعم «في الطريق» U4).
 */

const IssueVoucherModel = require('../models/issueVoucherModel');
const issueService = require('../services/issueService');
const notificationModel = require('../models/notificationModel');
const auditModel = require('../models/auditModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const rows = await IssueVoucherModel.list();
  res.render('issue_vouchers/list', { pageTitle: 'أذون الصرف', active: 'issue_vouchers', rows });
}

async function view(req, res) {
  const voucher = await IssueVoucherModel.findDetail(req.params.id);
  if (!voucher) return res.redirect('/issue-vouchers');

  const items = await IssueVoucherModel.items(req.params.id);
  res.render('issue_vouchers/view', {
    pageTitle: 'إذن صرف ' + voucher.voucher_no,
    active: 'issue_vouchers',
    voucher,
    items,
    canAccept: res.locals.can('issue_voucher.accept'),
    canReject: res.locals.can('issue_voucher.reject'),
  });
}

// اعتماد إذن الصرف: تحويل من المخزن الرئيسي إلى «في الطريق» (مش بيع مباشر لمخزن المندوب)
async function issue(req, res) {
  try {
    const result = await issueService.issue(req.params.id, req.session.user.id);
    req.flash('success', 'تم اعتماد إذن الصرف ووضع البضاعة «في الطريق» للمندوب');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// قبول البضاعة في الطريق: إضافة لمخزن المندوب واستكمال الإذن
async function accept(req, res) {
  try {
    const voucher = await IssueVoucherModel.findDetail(req.params.id);
    if (!voucher) { req.flash('error', 'إذن الصرف غير موجود'); return res.redirect('/issue-vouchers'); }
    if (voucher.rep_id !== req.session.user.repId) {
      req.flash('error', 'هذا الإذن ليس لك');
      return res.redirect('/issue-vouchers/' + req.params.id);
    }
    await IssueVoucherModel.acceptInTransit(req.params.id, { userId: req.session.user.id });
    req.flash('success', 'تم قبول البضاعة وإضافتها لمخزنك');

    // إشعار администратор/أمين المخزن بالقبول
    try {
      const [adminUsers] = await require('../config/db').pool.query(
        `SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
         WHERE r.name IN ('أدمن','مدير مبيعات','مدير مخزن') AND u.is_active=1 LIMIT 5`
      );
      for (const au of adminUsers) {
        await notificationModel.create({
          userId: au.id,
          type: 'issue_voucher_accepted',
          entityType: 'issue_voucher',
          entityId: voucher.id,
          title: `تم قبول إذن الصرف: ${voucher.voucher_no}`,
          body: `المندوب ${req.session.user.name} قبل البضاعة في إذن الصرف ${voucher.voucher_no}.`,
        });
      }
    } catch (_e) { /* لا يؤثر على تدفق القبول */ }

    // سجل تدقيق القبول
    try {
      await auditModel.record(null, {
        actorUserId: req.session.user.id,
        action: 'issue_voucher_accepted',
        entityType: 'issue_voucher',
        entityId: voucher.id,
        after: { status: 'settled', accepted_by: req.session.user.id },
      });
    } catch (_e) { /* لا يؤثر على تدفق القبول */ }
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// رفض البضاعة في الطريق: إعادة للمخزن المصدر
async function reject(req, res) {
  try {
    const voucher = await IssueVoucherModel.findDetail(req.params.id);
    if (!voucher) { req.flash('error', 'إذن الصرف غير موجود'); return res.redirect('/issue-vouchers'); }
    if (voucher.rep_id !== req.session.user.repId) {
      req.flash('error', 'هذا الإذن ليس لك');
      return res.redirect('/issue-vouchers/' + req.params.id);
    }
    const reason = req.body.reason || null;
    await IssueVoucherModel.rejectInTransit(req.params.id, { userId: req.session.user.id, reason });
    req.flash('success', 'تم رفض البضاعة وإعادتها للمخزن المصدر');

    // إشعار مدير المخزن وأمين المخزن بالرفض (المخزن المصدر)
    try {
      const [warehouseUsers] = await require('../config/db').pool.query(
        `SELECT u.id FROM users u
         JOIN user_roles ur ON ur.user_id=u.id
         JOIN roles r ON r.id=ur.role_id
         JOIN user_warehouses uw ON uw.user_id=u.id AND uw.warehouse_id=?
         WHERE r.name IN ('مدير مخزن','أمين مخزن') AND u.is_active=1`,
        [voucher.warehouse_id]
      );
      for (const wu of warehouseUsers) {
        await notificationModel.create({
          userId: wu.id,
          type: 'issue_voucher_rejected',
          entityType: 'issue_voucher',
          entityId: voucher.id,
          title: `تم رفض إذن الصرف: ${voucher.voucher_no}`,
          body: `تم رفض إذن الصرف ${voucher.voucher_no} من قبل المندوب ${req.session.user.name} وتم إرجاع الأصناف إلى المخزن المصدر.${reason ? ' السبب: ' + reason : ''}`,
        });
      }
    } catch (_e) { /* لا يؤثر على تدفق الرفض */ }

    // سجل تدقيق الرفض
    try {
      await auditModel.record(null, {
        actorUserId: req.session.user.id,
        action: 'issue_voucher_rejected',
        entityType: 'issue_voucher',
        entityId: voucher.id,
        after: { status: 'rejected', rejected_by: req.session.user.id, reason: reason || null },
      });
    } catch (_e) { /* لا يؤثر على تدفق الرفض */ }
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// تقرير بضاعة في الطريق (إذون في حالة in_transit)
async function inTransit(req, res) {
  const [rows] = await require('../config/db').pool.query(
    `SELECT iv.*, u.name as rep_name, w.name as warehouse_name, tw.name as to_warehouse_name
     FROM issue_vouchers iv
     JOIN reps r ON r.id=iv.rep_id JOIN users u ON u.id=r.user_id
     JOIN warehouses w ON w.id=iv.warehouse_id
     LEFT JOIN warehouses tw ON tw.id=iv.to_warehouse_id
     WHERE iv.status='in_transit'
     ORDER BY iv.issued_at DESC, iv.id DESC`
  );
  res.render('issue_vouchers/in_transit', {
    pageTitle: 'بضاعة في الطريق',
    active: 'issue_vouchers',
    rows,
  });
}

module.exports = { index, view, issue, accept, reject, inTransit };
