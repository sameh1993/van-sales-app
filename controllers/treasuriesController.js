/**
 * Controller الخزائن.
 * HTTP فقط + فحص ملكية الخزنة للمندوب (نفس منطق ما قبل النقل).
 */

const treasuryModel = require('../models/treasuryModel');
const treasuryService = require('../services/treasuryService');

/** المندوب يشوف خزائنه بس، باقي الأدوار تشوف الكل */
function canAccessTreasury(req, treasury) {
  if (!treasury) return false;
  if (req.session.user.role === 'rep') return treasury.rep_id === req.session.user.repId;
  return true;
}

async function index(req, res) {
  const user = req.session.user;
  const rows = await treasuryModel.list({ repId: user.role === 'rep' ? user.repId : null });

  res.render('treasuries/list', {
    pageTitle: 'الخزائن',
    active: 'treasuries',
    rows,
    role: user.role,
  });
}

async function view(req, res) {
  const treasury = await treasuryModel.findWithRep(req.params.id);
  if (!treasury) return res.redirect('/treasuries');
  if (!canAccessTreasury(req, treasury)) {
    req.flash('error', 'ليس لديك صلاحية لعرض هذه الخزنة');
    return res.redirect('/treasuries');
  }

  const [transactions, closings] = await Promise.all([
    treasuryModel.transactions(treasury.id),
    treasuryModel.closings(treasury.id),
  ]);

  res.render('treasuries/view', {
    pageTitle: 'خزنة ' + treasury.name,
    active: 'treasuries',
    treasury,
    transactions,
    closings,
    today: new Date().toISOString().slice(0, 10),
  });
}

// إقفال يومي: افتتاحي + محصّل − مدفوع = ختامي
async function closeDaily(req, res) {
  try {
    const treasury = await treasuryModel.findWithRep(req.params.id);
    if (!canAccessTreasury(req, treasury)) {
      throw new Error('ليس لديك صلاحية على هذه الخزنة');
    }

    const date = req.body.closing_date || new Date().toISOString().slice(0, 10);
    await treasuryService.closeDaily({
      treasuryId: req.params.id,
      date,
      userId: req.session.user.id,
    });

    req.flash('success', `تم إقفال يوم ${date} للخزنة`);
  } catch (err) {
    console.error(err);
    req.flash('error', 'خطأ: ' + err.message);
  }

  res.redirect('/treasuries/' + req.params.id);
}

module.exports = { index, view, closeDaily };
