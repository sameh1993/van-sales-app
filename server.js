require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const methodOverride = require('method-override');
const path = require('path');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev_secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000 } // 8 ساعات
}));
app.use(flash());

// إتاحة رسائل الفلاش لكل الـ views تلقائياً
app.use((req, res, next) => {
  res.locals.messages = { error: req.flash('error'), success: req.flash('success') };
  next();
});

// JSON API لتطبيق /app (Vue + Quasar)
app.use('/api', require('./routes/api'));

app.use(require('./routes/auth'));
app.use(require('./routes/dashboard'));
app.use(require('./routes/simpleModules'));
app.use(require('./routes/users'));
app.use(require('./routes/forecasts'));
app.use(require('./routes/issueVouchers'));
app.use(require('./routes/transfers'));
app.use(require('./routes/receiptVouchers'));
app.use(require('./routes/returnVouchers'));
app.use(require('./routes/invoices'));
app.use(require('./routes/visits'));
app.use(require('./routes/invoiceReturns'));
app.use(require('./routes/settlements'));
app.use(require('./routes/cashRemittances'));
app.use(require('./routes/treasuries'));
app.use(require('./routes/pricing'));
app.use(require('./routes/reports'));

// تطبيق /app المبني بـ Vite — أي مسار تحت /app بيرجع index.html (SPA routing)
const appIndex = path.join(__dirname, 'public', 'app', 'index.html');
app.get(['/app', '/app/*'], (req, res) => {
  if (!require('fs').existsSync(appIndex)) {
    return res
      .status(503)
      .send('تطبيق /app غير مبني بعد — شغّل: npm run build:app');
  }
  res.sendFile(appIndex);
});

app.use((req, res) => res.status(404).send('الصفحة غير موجودة'));

// معالج أخطاء مركزي: JSON للـ API، رسالة بسيطة للصفحات
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ error: 'حدث خطأ في السيرفر' });
  }
  res.status(500).send('حدث خطأ في السيرفر');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✓ السيرفر شغال على http://localhost:${PORT}`));
