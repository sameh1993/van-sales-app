/**
 * Controller أذون الصرف (مع دعم «إذن صرف معلق بين المخزن والمندوب» U4).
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

// اعتماد إذن الصرف: وضع الإذن «معلّق بين المخزن والمندوب» (مش بيع مباشر لمخزن المندوب)
async function issue(req, res) {
  try {
    const result = await issueService.issue(req.params.id, req.session.user.id);
    req.flash('success', 'تم اعتماد إذن الصرف وأصبح معلّقًا بين المخزن والمندوب');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// قبول البضاعة من الإذن المعلق: إضافة لمخزن المندوب واستكمال الإذن
async function accept(req, res) {
  try {
    const voucher = await IssueVoucherModel.findDetail(req.params.id);
    if (!voucher) { req.flash('error', 'إذن الصرف غير موجود'); return res.redirect('/issue-vouchers'); }
    if (voucher.rep_id !== req.session.user.repId) {
      req.flash('error', 'هذا الإذن ليس لك');
      return res.redirect('/issue-vouchers/' + req.params.id);
    }
    await IssueVoucherModel.acceptInTransit(req.params.id, { userId: req.session.user.id });
    req.flash('success', 'تم قبول البضاعة من الإذن المعلق وإضافتها لمخزنك');

    // إشعار المدير/أمين المخزن بالقبول
    try {
      const adminUsers = await IssueVoucherModel.listAdminNotificationUsers();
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

// رفض الإذن المعلق: إعادة البضاعة للمخزن المصدر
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
    req.flash('success', 'تم رفض الإذن المعلق وإعادة البضاعة للمخزن المصدر');

    // إشعار مدير المخزن وأمين المخزن بالرفض (المخزن المصدر)
    try {
      const warehouseUsers = await IssueVoucherModel.listWarehouseNotificationUsers(voucher.warehouse_id);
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

// تقرير أذون الصرف المعلقة (إذون في حالة in_transit)
async function inTransit(req, res) {
  const rows = await IssueVoucherModel.listInTransit();
  res.render('issue_vouchers/in_transit', {
    pageTitle: 'أذون صرف معلقة',
    active: 'issue_vouchers',
    rows,
  });
}

module.exports = { index, view, issue, accept, reject, inTransit };
