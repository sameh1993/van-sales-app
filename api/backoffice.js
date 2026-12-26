/**
 * Vercel Serverless Function للباك أوفيس (EJS + Bootstrap).
 * يُعيد استخدام نفس Express app الخاص بـ server.js بدون listen أو مؤقت داخلي.
 */
const app = require('../server');

module.exports = (req, res) => {
  // عند إعادة التوجيه (rewrite) إلى /api/backoffice.js، نستعيد مسار الطلب الأصلي إن وُجد
  const original = req.headers['x-vercel-original-url'];
  if (original) {
    try {
      const u = new URL(original, 'https://localhost');
      req.url = u.pathname + u.search;
    } catch (_err) { /* نُبقي req.url كما هو */ }
  }
  return app(req, res);
};
