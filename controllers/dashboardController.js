/**
 * Controller الصفحة الرئيسية (لوحة التحكم).
 * HTTP فقط — قراءة الإحصائيات من reportModel.
 */

const report = require('../models/reportModel');
const { safeMessage } = require('../middleware/asyncHandler');
const authorizationModel = require('../models/authorizationModel');
const targetModel = require('../models/targetModel');

function ownRepId(req, permissionCode) {
  const repId = Number(req.session.user.repId || 0);
  if (!repId) return null;
  const repIds = authorizationModel.allowedRepIds(req.authorization, permissionCode);
  if (repIds !== null && !repIds.includes(repId)) return null;
  return repId;
}

async function fieldHome(req, res, next) {
  /** @desc ملخص الصفحة الرئيسية للمندوب @route GET /api/home @access private (rep) */
  const repId = ownRepId(req, 'car_balance.view');
  if (!repId) return res.status(403).json({ error: 'هذه الواجهة للمندوب فقط', code: 'FORBIDDEN' });
  try {
    const summary = await report.repFieldDashboard(repId);
    if (!summary) return res.status(404).json({ error: 'بيانات المندوب غير موجودة', code: 'REP_NOT_FOUND' });
    summary.target = await targetModel.achievement(repId, new Date().toISOString().slice(0, 7), null);
    return res.json({ summary });
  } catch (err) {
    return next(err);
  }
}

async function fieldCustomerDebts(req, res, next) {
  /** @desc مديونية عملاء المندوب من الأستاذ المساعد @route GET /api/customer-debts @access private */
  const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'customer_debt.view');
  try {
    const debts = await report.repCustomerDebts(allowedRepIds, {
      page: req.query.page,
      pageSize: req.query.pageSize,
      search: req.query.search,
    });
    return res.json(debts);
  } catch (err) {
    return next(err);
  }
}

async function index(req, res) {
  const role = req.session.user.role;

  try {
    const stats = role === 'rep'
      ? await report.repDashboard(req.session.user.repId)
      : await report.adminDashboard();

    res.render('dashboard/index', { pageTitle: 'الرئيسية', active: 'dashboard', role, stats });
  } catch (err) {
    console.error(err);
    res.status(500).send(safeMessage(err, 'حدث خطأ في تحميل الرئيسية'));
  }
}

function redirectToDashboard(req, res) {
  res.redirect('/dashboard');
}

module.exports = { index, redirectToDashboard, fieldHome, fieldCustomerDebts };
