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

// Ø­Ù…Ø§ÙŠØ© HTTP Ø§Ù„Ù‚ÙŠØ§Ø³ÙŠØ©Ø› Ù†Ø¹Ø·Ù„ CSP Ø§Ù„Ø§ÙØªØ±Ø§Ø¶ÙŠ Ù…Ø¤Ù‚ØªÙ‹Ø§ Ù„Ø£Ù† ØµÙØ­Ø§Øª EJS Ø§Ù„Ø­Ø§Ù„ÙŠØ©
// ØªØ³ØªØ®Ø¯Ù… Bootstrap/Font Awesome/Google Fonts Ù…Ù† CDNØŒ Ù…Ø¹ Ø¥Ø¨Ù‚Ø§Ø¡ Ø¨Ù‚ÙŠØ© Ø§Ù„Ø±Ø¤ÙˆØ³ Ø§Ù„Ø£Ù…Ù†ÙŠØ©.
app.use(helmet({ contentSecurityPolicy: false }));

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET Ù‚ÙˆÙŠ Ø¨Ø·ÙˆÙ„ 32 Ø­Ø±ÙÙ‹Ø§ Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„ Ù…Ø·Ù„ÙˆØ¨ Ù…Ù† Ù…Ù„Ù .env');
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev_secret_only_for_local_development',
  store: new MySQLSessionStore(pool),
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 8 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  }
}));

app.use(csrf);

// Ø±Ø¤ÙˆØ³ Ø£Ù…Ø§Ù† Ø£Ø³Ø§Ø³ÙŠØ© Ø¨Ø¯ÙˆÙ† Ø¥Ø¶Ø§ÙØ© Ø¥Ø·Ø§Ø± Ø¬Ø¯ÙŠØ¯.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(flash());

// Ø¥ØªØ§Ø­Ø© Ø±Ø³Ø§Ø¦Ù„ Ø§Ù„ÙÙ„Ø§Ø´ Ù„ÙƒÙ„ Ø§Ù„Ù€ views ØªÙ„Ù‚Ø§Ø¦ÙŠØ§Ù‹
app.use((req, res, next) => {
  res.locals.messages = { error: req.flash('error'), success: req.flash('success') };
  res.locals.format = format;
  res.locals.LBL = labels.label;
  res.locals.LBL_CAT = labels.category;
  next();
});

app.use(require('./routes/auth'));
app.use(require('./routes/dashboard'));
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
app.use('/settlements', require('./routes/settlements'));
app.use('/cash-remittances', require('./routes/cashRemittances'));
app.use('/treasuries', require('./routes/treasuries'));
const pricingRoutes = require('./routes/pricing');
app.use('/price-lists', pricingRoutes.priceLists);
app.use('/promotions', pricingRoutes.promotions);
app.use('/reports', require('./routes/reports'));
app.use('/team-followup', require('./routes/supervisor'));
app.use(require('./routes/routesAdmin'));

// Ù†Ù‚Ø·Ø© ØªØ¬Ù…ÙŠØ¹ Ù…Ø³ØªÙ‚Ù„Ø© Ù„ØªØ·Ø¨ÙŠÙ‚ Ø§Ù„Ù…Ø¨ÙŠØ¹Ø§Øª (Vue/API) Ø¨Ø¹Ø¯ Ù…Ø³Ø§Ø±Ø§Øª Ø§Ù„Ù†Ø¸Ø§Ù….
app.use(require('./routes/app'));

app.use((req, res) => res.status(404).send('Ø§Ù„ØµÙØ­Ø© ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯Ø©'));

// Ù…Ø¹Ø§Ù„Ø¬ Ø£Ø®Ø·Ø§Ø¡ Ù…Ø±ÙƒØ²ÙŠ: JSON Ù„Ù„Ù€ APIØŒ Ø±Ø³Ø§Ù„Ø© Ø¨Ø³ÙŠØ·Ø© Ù„Ù„ØµÙØ­Ø§Øª
app.use((err, req, res, next) => {
  console.error(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const isSafe = err.isOperational === true && status < 500;
  const code = isSafe ? (err.code || 'REQUEST_FAILED') : 'INTERNAL_ERROR';
  const message = isSafe ? err.message : 'Ø­Ø¯Ø« Ø®Ø·Ø£ ÙÙŠ Ø§Ù„Ø³ÙŠØ±ÙØ±';
  if (req.path.startsWith('/api/')) {
    return res.status(status).json({ error: message, code });
  }
  res.status(status).send(message);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`âœ“ Ø§Ù„Ø³ÙŠØ±ÙØ± Ø´ØºØ§Ù„ Ø¹Ù„Ù‰ http://localhost:${PORT}`));

// Ù„Ù‚Ø·Ø© ÙŠÙˆÙ…ÙŠØ© Ù‚Ø§Ø¨Ù„Ø© Ù„Ø¥Ø¹Ø§Ø¯Ø© Ø§Ù„ØªØ´ØºÙŠÙ„Ø› Ù„Ø§ Ù†Ø¹ØªÙ…Ø¯ Ø¹Ù„Ù‰ Ù…ÙƒØªØ¨Ø© cron Ø¥Ø¶Ø§ÙÙŠØ©.
function scheduleWarehouseSnapshot() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 5, 0);
  setTimeout(async () => {
    try { await warehouseSnapshotModel.takeDailyNow(); } catch (err) { console.error('ÙØ´Ù„ snapshot Ø§Ù„Ù…Ø®Ø§Ø²Ù†:', err.message); }
    scheduleWarehouseSnapshot();
  }, Math.max(1000, next.getTime() - now.getTime()));
}
scheduleWarehouseSnapshot();

