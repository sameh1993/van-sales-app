/**
 * Controller الخزائن.
 * HTTP فقط + فحص ملكية الخزنة للمندوب (نفس منطق ما قبل النقل).
 */

const treasuryModel = require('../models/treasuryModel');
const treasuryService = require('../services/treasuryService');
const { safeMessage } = require('../middleware/asyncHandler');
const authorizationModel = require('../models/authorizationModel');

/** المندوب يشوف خزائنه بس، باقي الأدوار تشوف الكل */
function treasuryScope(req) {
  return authorizationModel.allowedRepIds(req.authorization, 'treasury.view');
}

function canAccessTreasury(req, treasury) {
  if (!treasury) return false;
  const scope = treasuryScope(req);
  if (scope === null) return true;
  return treasury.rep_id !== null && scope.includes(Number(treasury.rep_id));
}

async function index(req, res) {
  const user = req.session.user;
  const scope = treasuryScope(req);
  const rows = await treasuryModel.list(scope === null ? {} : { repIds: scope });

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
    req.flash('error', safeMessage(err));
  }

  res.redirect('/treasuries/' + req.params.id);
}

/**
 * شاشة خزنة المندوب داخل التطبيق (/app/treasury):
 * بيانات الخزنة + الرصيد المحاسبي + الحركات + الإقفالات اليومية.
 */
async function apiView(req, res, next) {
  try {
    const scope = treasuryScope(req);
    const requestedId = Number.parseInt(req.query.id, 10);
    let treasury = null;

    if (requestedId) {
      treasury = await treasuryModel.findWithRep(requestedId);
      if (!treasury) {
        return res.status(404).json({ error: 'الخزنة غير موجودة', code: 'TREASURY_NOT_FOUND' });
      }
      if (!canAccessTreasury(req, treasury)) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذه الخزنة', code: 'FORBIDDEN' });
      }
    } else {
      const repId = Number(req.session.user.repId || 0);
      const own = repId ? await treasuryModel.findRepTreasury(repId) : null;
      if (!own) {
        if (scope === null) {
          return res.status(400).json({ error: 'حدد الخزنة المطلوبة', code: 'TREASURY_REQUIRED' });
        }
        return res.status(404).json({ error: 'لا توجد خزنة مرتبطة بحسابك', code: 'TREASURY_NOT_FOUND' });
      }
      treasury = await treasuryModel.findWithRep(own.id);
      if (!canAccessTreasury(req, treasury)) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لعرض هذه الخزنة', code: 'FORBIDDEN' });
      }
    }

    const [transactions, closings, ledgerBalance] = await Promise.all([
      treasuryModel.transactions(treasury.id),
      treasuryModel.closings(treasury.id),
      treasuryModel.ledgerBalance(treasury),
    ]);

    return res.json({
      treasury: {
        id: treasury.id,
        code: treasury.code,
        name: treasury.name,
        type: treasury.type,
        rep_name: treasury.rep_name || null,
        balance: String(treasury.balance),
      },
      ledgerBalance: String(ledgerBalance),
      transactions,
      closings,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { index, view, apiView, closeDaily };
