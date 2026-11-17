/**
 * Controller التسويات اليومية للمناديب (جرد المخزن + مطابقة الخزنة).
 */

const settlementModel = require('../models/settlementModel');
const settlementService = require('../services/settlementService');

// قائمة التسويات
async function index(req, res) {
  const user = req.session.user;
  const rows = await settlementModel.list({
    repId: user.role === 'rep' ? user.repId : null,
  });

  res.render('settlements/list', {
    pageTitle: 'التسويات',
    active: 'settlements',
    rows,
    role: user.role,
  });
}

// فورم تسوية جديدة (مندوب): جرد مخزن المندوب + مطابقة خزنته
async function newForm(req, res) {
  const rep = await settlementModel.repSummary(req.session.user.repId);
  if (!rep) {
    req.flash('error', 'بيانات المندوب غير موجودة');
    return res.redirect('/settlements');
  }

  const custody = await settlementModel.custody(rep.warehouse_id);

  res.render('settlements/new', {
    pageTitle: 'تسوية يومية',
    active: 'settlements',
    voucher: { voucher_no: rep.warehouse_name },
    custody,
    expectedCash: rep.balance || '0.0000',
    treasuryId: rep.treasury_id,
  });
}

async function create(req, res) {
  try {
    await settlementService.create({
      repId: req.session.user.repId,
      userId: req.session.user.id,
      actualCash: req.body.actual_cash,
      itemIds: req.body.item_id,
      actualQtys: req.body.actual_qty,
      notes: req.body.notes,
    });

    req.flash('success', 'تم حفظ التسوية ومطابقة المخزن والخزنة');
    res.redirect('/settlements');
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
    res.redirect('/settlements/new');
  }
}

async function view(req, res) {
  const user = req.session.user;

  if (user.role === 'rep') {
    const own = await settlementModel.findOwnRep(req.params.id);
    if (!own || own.rep_id !== user.repId) {
      req.flash('error', 'ليس لديك صلاحية لعرض هذه التسوية');
      return res.redirect('/settlements');
    }
  }

  const s = await settlementModel.findDetail(req.params.id);
  if (!s) return res.redirect('/settlements');

  const items = await settlementModel.items(req.params.id);
  res.render('settlements/view', {
    pageTitle: 'تسوية #' + s.id,
    active: 'settlements',
    s,
    items,
  });
}

module.exports = { index, newForm, create, view };
