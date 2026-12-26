/**
 * سيرفر تطبيق المبيعات المستقل (Vue 3 + Quasar) — منفصل تماماً عن الباك أوفيس.
 * يخدم واجهة التطبيق على الجذر / وصفحة الدخول /login الخاصة بالتطبيق،
 * وواجهات JSON تحت /api فقط، بنفس قاعدة البيانات ونفس النماذج.
 * الباك أوفيس يفضل على server.js (PORT) وهذا السيرفر على APP_PORT.
 */
require('dotenv').config();
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const path = require('path');
const pool = require('./config/db');
const MySQLSessionStore = require('./config/mysqlSessionStore');
const csrf = require('./middleware/csrf');

const app = express();
const APP_PORT = Number(process.env.APP_PORT) || 3001;
// اسم كوكي مختلف عن connect.sid الخاص بالباك أوفيس حتى تكون الجلسات مستقلة تماماً
const APP_COOKIE_NAME = 'sales.sid';

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET قوي بطول 32 حرفًا على الأقل مطلوب من ملف .env');
}

app.set('sessionCookieName', APP_COOKIE_NAME);
// على Vercel/Proxy ينتهي HTTPS عند الـ Edge؛ بدونه يرفض express-session إرسال كوكي الجلسة في production
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));

app.use(session({
  name: APP_COOKIE_NAME,
  secret: process.env.SESSION_SECRET,
  store: new MySQLSessionStore(pool),
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 8 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  },
}));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(csrf);

// واجهات JSON للتطبيق فقط (بدون أي صفحات EJS أو مسارات باك أوفيس)
app.use('/api', require('./routes/api/app'));

const appDist = path.join(__dirname, 'public', 'app');
app.use('/icons', express.static(path.join(__dirname, 'public', 'icons')));
app.get('/manifest.json', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'manifest.json'));
});
app.use(express.static(appDist, { index: false }));

// SPA fallback: كل مسارات الواجهة (بما فيها /login) ترجع index.html الخاص بالتطبيق
app.get('*', (req, res) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'المسار غير موجود', code: 'NOT_FOUND' });
  }
  const indexFile = path.join(appDist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    return res.status(503).send('تطبيق المبيعات غير مبني بعد — شغل: npm run app:build');
  }
  return res.sendFile(indexFile);
});

app.use((err, req, res, next) => {
  console.error(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const isSafe = err.isOperational === true && status < 500;
  const code = isSafe ? (err.code || 'REQUEST_FAILED') : 'INTERNAL_ERROR';
  const message = isSafe ? err.message : 'حدث خطأ في السيرفر';
  if (String(req.originalUrl || '').startsWith('/api/')) {
    return res.status(status).json({ error: message, code });
  }
  return res.status(status).send(message);
});

if (require.main === module) {
  app.listen(APP_PORT, () => console.log(`✓ سيرفر تطبيق المبيعات شغال على http://localhost:${APP_PORT}`));
}

module.exports = app;
