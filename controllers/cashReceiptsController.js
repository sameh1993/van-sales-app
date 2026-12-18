const cashReceiptModel = require('../models/cashReceiptModel');
const { safeMessage } = require('../middleware/asyncHandler');

function kindLabel(kind) {
  return {
    customer_collection: 'تحصيل من عميل',
    customer_advance: 'سلفة عميل',
    other_income: 'إيراد آخر',
  }[kind] || kind;
}

async function list(req, res) {
  const rows = await cashReceiptModel.list();
  res.render('cash_receipts/list', {
    pageTitle: 'سندات القبض',
    active: 'cash_receipts',
    rows,
    kindLabel,
  });
}

async function newForm(req, res) {
  const formData = await cashReceiptModel.getFormData();
  const kind = ['customer_collection', 'customer_advance', 'other_income'].includes(req.query.kind)
    ? req.query.kind
    : 'customer_collection';
  res.render('cash_receipts/new', {
    pageTitle: 'سند قبض جديد',
    active: 'cash_receipts',
    formData,
    kind,
    old: {},
    kindLabel,
  });
}

async function create(req, res) {
  try {
    const result = await cashReceiptModel.create({
      kind: req.body.kind,
      receiptDate: req.body.receipt_date,
      treasuryId: req.body.treasury_id,
      customerId: req.body.customer_id || null,
      amount: req.body.amount,
      referenceNo: req.body.reference_no || null,
      notes: req.body.notes || null,
      clientUuid: req.body.client_uuid || null,
      userId: req.session.user.id,
    });
    req.flash('success', result.duplicated
      ? `تم استلام الطلب مسبقًا (سند ${result.receipt_no}).`
      : `تم حفظ سند القبض ${result.receipt_no} وترحيله بنجاح.`);
    return res.redirect(`/cash-receipts/${result.id}`);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    const kind = encodeURIComponent(req.body.kind || 'customer_collection');
    return res.redirect(`/cash-receipts/new?kind=${kind}`);
  }
}

async function show(req, res) {
  const receipt = await cashReceiptModel.findById(req.params.id);
  if (!receipt) {
    req.flash('error', 'سند القبض غير موجود');
    return res.redirect('/cash-receipts');
  }
  res.render('cash_receipts/show', {
    pageTitle: `سند قبض ${receipt.receipt_no}`,
    active: 'cash_receipts',
    receipt,
    kindLabel,
  });
}

async function cancel(req, res) {
  try {
    const result = await cashReceiptModel.cancel({
      id: req.params.id,
      userId: req.session.user.id,
      reason: req.body.reason || null,
    });
    req.flash('success', result.alreadyCancelled ? 'السند ملغي بالفعل.' : 'تم إلغاء سند القبض وإنشاء القيد العكسي.');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  return res.redirect(`/cash-receipts/${req.params.id}`);
}

module.exports = { list, newForm, create, show, cancel };
