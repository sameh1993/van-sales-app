require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const methodOverride = require('method-override');
const path = require('path');
const pool = require('./config/db');
const MySQLSessionStore = require('./config/mysqlSessionStore');
const csrf = require('./middleware/csrf');
const helmet = require('helmet');
const warehouseSnapshotModel = require('./models/warehouseSnapshotModel');
const format = require('./lib/format');
const labels = require('./lib/labels');

const app = express();
app.set('sessionCookieName', 'connect.sid');
// على Vercel/Proxy ينتهي HTTPS عند الـ Edge؛ بدونه يرفض express-session إرسال كوكي الجلسة في production
app.set('trust proxy', 1);

// حماية HTTP القياسية؛ نعطل CSP الافتراضي مؤقتًا لأن صفحات EJS الحالية
// تستخدم Bootstrap/Font Awesome/Google Fonts من CDN، مع إبقاء بقية الرؤوس الأمنية.
app.use(helmet({ contentSecurityPolicy: false }));

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET قوي بطول 32 حرفًا على الأقل مطلوب من ملف .env');
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(methodOverride('_method'));

// تطبيق المبيعات (Vue/Quasar) أصبح على سيرفر/رابط مستقل (app-server.js على APP_PORT)
// ولا يُخدم من الباك أوفيس نهائيًا.
app.use('/app', (req, res) => res.status(404).send('الصفحة غير موجودة'));

app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev_secret_only_for_local_development',
  store: new MySQLSessionStore(pool),
  resave: false,
  saveUninitialized: false,
  connectionLimit: 10,
  cookie: {
    maxAge: 8 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  }
}));

app.use(csrf);

// رؤوس أمان أساسية بدون إضافة إطار جديد.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(flash());

// إتاحة رسائل الفلاش لكل الـ views تلقائيًا
app.use((req, res, next) => {
  res.locals.messages = { error: req.flash('error'), success: req.flash('success') };
  res.locals.format = format;
  res.locals.LBL = labels.label;
  res.locals.LBL_CAT = labels.category;
  next();
});

app.use(require('./routes/auth'));
app.use(require('./routes/dashboard'));
app.use('/notifications', require('./routes/notifications'));
const simpleModuleRoutes = require('./routes/simpleModules');
app.use('/warehouses', simpleModuleRoutes.warehouses);
app.use('/items', simpleModuleRoutes.items);
app.use('/customers', simpleModuleRoutes.customers);
app.use('/suppliers', simpleModuleRoutes.suppliers);
app.use('/users', require('./routes/users'));
app.use('/roles', require('./routes/roles'));
app.use('/forecasts', require('./routes/forecasts'));
app.use('/issue-vouchers', require('./routes/issueVouchers'));
app.use('/transfers', require('./routes/transfers'));
app.use('/rep-transfers', require('./routes/repTransfers'));
app.use('/receipt-vouchers', require('./routes/receiptVouchers'));
app.use('/return-vouchers', require('./routes/returnVouchers'));
app.use('/invoices', require('./routes/invoices'));
app.use('/visits', require('./routes/visits'));
app.use('/urgent-visits', require('./routes/urgentVisits'));
app.use('/targets', require('./routes/targets'));
app.use('/settings', require('./routes/settings'));
app.use('/invoice-returns', require('./routes/invoiceReturns'));
// واجهة/API تطبيق المبيعات انتقلت بالكامل إلى app-server.js (منفذ APP_PORT) — لا تُخدم من الباك أوفيس.
app.use('/settlements', require('./routes/settlements'));
app.use('/cash-remittances', require('./routes/cashRemittances'));
app.use('/supplier-payments', require('./routes/supplier-payments'));
app.use('/treasury-report', require('./routes/treasuryReport'));
// app.use('/treasury-transfers', require('./routes/treasury-transfers'));
app.use('/treasury-closings', require('./routes/treasury-closings'));
app.use('/reports', require('./routes/reports'));
app.use('/opening-balances', require('./routes/opening-balances'));
app.use('/cash-receipts', require('./routes/cash-receipts'));
app.use('/treasuries', require('./routes/treasuries'));
const pricingRoutes = require('./routes/pricing');
app.use('/price-lists', pricingRoutes.priceLists);
app.use('/promotions', pricingRoutes.promotions);
app.use('/reports', require('./routes/reports'));
app.use('/team-followup', require('./routes/supervisor'));
app.use(require('./routes/routesAdmin'));

app.use((req, res) => res.status(404).send('الصفحة غير موجودة'));

// معالج أخطاء مركزي: JSON للـ API، رسالة بسيطة للصفحات
app.use((err, req, res, next) => {
  console.error(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const isSafe = err.isOperational === true && status < 500;
  const code = isSafe ? (err.code || 'REQUEST_FAILED') : 'INTERNAL_ERROR';
  const message = isSafe ? err.message : 'حدث خطأ في السيرفر';
  if (req.path.startsWith('/api/')) {
    return res.status(status).json({ error: message, code });
  }
  res.status(status).send(message);
});

const PORT = process.env.PORT || 5173;

// لقطة يومية قابلة لإعادة التشغيل؛ لا نعتمد على مكتبة cron إضافية.
function scheduleWarehouseSnapshot() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 5, 0);
  setTimeout(async () => {
    try { await warehouseSnapshotModel.takeDailyNow(); } catch (err) { console.error('فشل snapshot المخازن:', err.message); }
    scheduleWarehouseSnapshot();
  }, Math.max(1000, next.getTime() - now.getTime()));
}

// على Vercel يُستورد التطبيق كـ Serverless Function بدون listen أو مؤقت داخلي.
if (require.main === module) {
  app.listen(PORT, () => console.log(`✓ السيرفر شغال على http://localhost:${PORT}
                                          DB_Host: ${process.env.DB_HOST}`));
  scheduleWarehouseSnapshot();
}

module.exports = app;
