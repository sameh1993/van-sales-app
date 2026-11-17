/**
 * Controller الصفحة الرئيسية (لوحة التحكم).
 * HTTP فقط — قراءة الإحصائيات من reportModel.
 */

const report = require('../models/reportModel');

async function index(req, res) {
  const role = req.session.user.role;

  try {
    const stats = role === 'rep'
      ? await report.repDashboard(req.session.user.repId)
      : await report.adminDashboard();

    res.render('dashboard/index', { pageTitle: 'الرئيسية', active: 'dashboard', role, stats });
  } catch (err) {
    console.error(err);
    res.status(500).send('حدث خطأ في تحميل الرئيسية: ' + err.message);
  }
}

function redirectToDashboard(req, res) {
  res.redirect('/dashboard');
}

module.exports = { index, redirectToDashboard };
