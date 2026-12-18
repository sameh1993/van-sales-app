const cashExpenseModel = require('../models/cashExpenseModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function list(req, res) {
  const rows = await cashExpenseModel.list();
  res.render('cash_expenses/list', { pageTitle: 'سندات الصرف والمصروفات', active: 'cash_expenses', rows });
}

async function newForm(req, res) {
  const formData = await cashExpenseModel.getFormData();
  res.render('cash_expenses/new', { pageTitle: 'سند صرف / مصروف جديد', active: 'cash_expenses', formData, old: {} });
}

async function create(req, res) {
  try {
    const result = await cashExpenseModel.create({
      expenseDate: req.body.expense_date,
      treasuryId: req.body.treasury_id,
      expenseCategory: req.body.expense_category,
      beneficiary: req.body.beneficiary || null,
      amount: req.body.amount,
      vatAmount: req.body.vat_amount || '0',
      notes: req.body.notes || null,
      clientUuid: req.body.client_uuid || null,
      userId: req.session.user.id,
    });
    req.flash('success', result.duplicated
      ? `تم استلام الطلب مسبقًا (سند ${result.expense_no}).`
      : `تم حفظ سند الصرف ${result.expense_no} وترحيله بنجاح.`);
    return res.redirect(`/expenses/${result.id}`);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    return res.redirect('/expenses/new');
  }
}

async function show(req, res) {
  const expense = await cashExpenseModel.findById(req.params.id);
  if (!expense) { req.flash('error', 'سند الصرف غير موجود'); return res.redirect('/expenses'); }
  res.render('cash_expenses/show', { pageTitle: `سند صرف ${expense.expense_no}`, active: 'cash_expenses', expense });
}

async function cancel(req, res) {
  try {
    const result = await cashExpenseModel.cancel({ id: req.params.id, userId: req.session.user.id, reason: req.body.reason || null });
    req.flash('success', result.alreadyCancelled ? 'السند ملغي بالفعل.' : 'تم إلغاء سند الصرف وإنشاء القيد العكسي.');
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
  }
  return res.redirect(`/expenses/${req.params.id}`);
}

module.exports = { list, newForm, create, show, cancel };
