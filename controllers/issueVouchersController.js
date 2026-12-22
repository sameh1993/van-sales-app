/**
 * Controller أذون الصرف (مع دعم «إذن صرف معلق بين المخزن والمندوب» U4).
 */

const IssueVoucherModel = require('../models/issueVoucherModel');
const issueService = require('../services/issueService');
const notificationModel = require('../models/notificationModel');
const auditModel = require('../models/auditModel');
const authorizationModel = require('../models/authorizationModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'issue_voucher.view');
  const status = req.query.status || null;
  const rows = await IssueVoucherModel.list(null, allowedRepIds, status);
  res.render('issue_vouchers/list', {
    pageTitle: 'أذون الصرف',
    active: 'issue_vouchers',
    rows,
    canCreate: res.locals.can('issue_voucher.create'),
    currentStatus: status,
  });
}

async function newForm(req, res) {
  const meta = await IssueVoucherModel.formMeta();
  res.render('issue_vouchers/form', {
    pageTitle: 'إنشاء إذن صرف جديد',
    active: 'issue_vouchers',
    voucher: null,
    items: [],
    ...meta,
  });
}

async function create(req, res) {
  try {
    const { id, voucherNo } = await IssueVoucherModel.createDraft({
      repId: Number(req.body.rep_id),
      itemIds: req.body.item_id,
      qtys: req.body.qty,
    });
    req.flash('success', `تم إنشاء إذن الصرف ${voucherNo} كمسودة — يمكنك تعديله أو إرساله للمندوب`);
    return res.redirect('/issue-vouchers/' + id);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    return res.redirect('/issue-vouchers/new');
  }
}

async function editForm(req, res) {
  const voucher = await IssueVoucherModel.findDetail(req.params.id);
  if (!voucher) {
    req.flash('error', 'إذن الصرف غير موجود');
    return res.redirect('/issue-vouchers');
  }
  if (voucher.status !== 'draft') {
    req.flash('error', 'لا يمكن تعديل إذن صرف بعد إرساله أو اعتماده');
    return res.redirect('/issue-vouchers/' + voucher.id);
  }
  const [items, meta] = await Promise.all([
    IssueVoucherModel.items(voucher.id),
    IssueVoucherModel.formMeta(),
  ]);
  res.render('issue_vouchers/form', {
    pageTitle: 'تعديل إذن صرف ' + voucher.voucher_no,
    active: 'issue_vouchers',
    voucher,
    items,
    ...meta,
  });
}

async function update(req, res) {
  try {
    const { voucherNo } = await IssueVoucherModel.updateDraft({
      voucherId: req.params.id,
      itemIds: req.body.item_id,
      qtys: req.body.qty,
    });
    req.flash('success', `تم تحديث إذن الصرف ${voucherNo}`);
    return res.redirect('/issue-vouchers/' + req.params.id);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    return res.redirect('/issue-vouchers/' + req.params.id + '/edit');
  }
}

async function view(req, res) {
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'issue_voucher.view');
  const voucher = await IssueVoucherModel.findDetail(req.params.id, null, allowedRepIds);
  if (!voucher) return res.redirect('/issue-vouchers');

  const items = await IssueVoucherModel.items(req.params.id);
  res.render('issue_vouchers/view', {
    pageTitle: 'إذن صرف ' + voucher.voucher_no,
    active: 'issue_vouchers',
    voucher,
    items,
    canEdit: res.locals.can('issue_voucher.edit'),
    canApprove: res.locals.can('issue_voucher.approve'),
    canConfirm: res.locals.can('issue_voucher.confirm'),
    canCancel: res.locals.can('issue_voucher.cancel'),
  });
}

// اعتماد إذن الصرف من أمين المخزن: الحالة تصبح pending في انتظار تأكيد المندوب
async function issue(req, res) {
  try {
    const result = await issueService.issue(req.params.id, req.session.user.id);
    req.flash('success', 'تم اعتماد إذن الصرف وأصبح في انتظار تأكيد المندوب');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// تأكيد استلام الإذن من المندوب: نقل البضاعة من المخزن المصدر لمخزن المندوب
async function confirm(req, res) {
  try {
    const voucher = await IssueVoucherModel.findDetail(req.params.id);
    if (!voucher) { req.flash('error', 'إذن الصرف غير موجود'); return res.redirect('/issue-vouchers'); }
    if (voucher.rep_id !== req.session.user.repId) {
      req.flash('error', 'هذا الإذن ليس لك');
      return res.redirect('/issue-vouchers/' + req.params.id);
    }
    await IssueVoucherModel.confirmVoucher(req.params.id, { userId: req.session.user.id });
    req.flash('success', 'تم تأكيد استلام الإذن وإضافة الأصناف لمخزنك');

    // إشعار المنشئ (أمين المخزن) بالتأكيد
    try {
      const adminUsers = await IssueVoucherModel.listAdminNotificationUsers();
      for (const au of adminUsers) {
        await notificationModel.create({
          userId: au.id,
          type: 'issue_voucher_confirmed',
          entityType: 'issue_voucher',
          entityId: voucher.id,
          title: `تم تأكيد إذن الصرف: ${voucher.voucher_no}`,
          body: `المندوب ${req.session.user.name} أكد استلام الأصناف في إذن الصرف ${voucher.voucher_no}.`,
        });
      }
    } catch (_e) { /* لا يؤثر على تدفق التأكيد */ }

    // سجل تدقيق التأكيد
    try {
      await auditModel.record(null, {
        actorUserId: req.session.user.id,
        action: 'issue_voucher_confirmed',
        entityType: 'issue_voucher',
        entityId: voucher.id,
        after: { status: 'completed', confirmed_by: req.session.user.id },
      });
    } catch (_e) { /* لا يؤثر على تدفق التأكيد */ }
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

// إلغاء إذن الصرف pending: إعادة البضاعة للمخزن المصدر (منشئ الإذن فقط)
async function cancel(req, res) {
  try {
    const voucher = await IssueVoucherModel.findDetail(req.params.id);
    if (!voucher) { req.flash('error', 'إذن الصرف غير موجود'); return res.redirect('/issue-vouchers'); }
    if (voucher.rep_id !== req.session.user.repId) {
      req.flash('error', 'هذا الإذن ليس لك');
      return res.redirect('/issue-vouchers/' + req.params.id);
    }
    const reason = req.body.reason || null;
    await IssueVoucherModel.cancelVoucher(req.params.id, { userId: req.session.user.id, reason });
    req.flash('success', 'تم إلغاء إذن الصرف وإعادة الأصناف للمخزن المصدر');

    // سجل تدقيق الإلغاء
    try {
      await auditModel.record(null, {
        actorUserId: req.session.user.id,
        action: 'issue_voucher_cancelled',
        entityType: 'issue_voucher',
        entityId: voucher.id,
        after: { status: 'cancelled', cancelled_by: req.session.user.id, reason: reason || null },
      });
    } catch (_e) { /* لا يؤثر على تدفق الإلغاء */ }
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

module.exports = { index, newForm, create, editForm, update, view, issue, confirm, cancel };
