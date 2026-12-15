/**
 * Controller أذون الصرف.
 */

const IssueVoucherModel = require('../models/issueVoucherModel');
const issueService = require('../services/issueService');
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
    items
  });
}

// اعتماد إذن الصرف: تحويل من المخزن الرئيسي لمخزن المندوب (مش بيع)
async function issue(req, res) {
  try {
    await issueService.issue(req.params.id, req.session.user.id);
    req.flash('success', 'تم اعتماد إذن الصرف وتحويل البضاعة لمخزن المندوب');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  res.redirect('/issue-vouchers/' + req.params.id);
}

module.exports = { index, view, issue };
