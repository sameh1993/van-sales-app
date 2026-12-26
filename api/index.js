/**
 * Vercel Serverless Function لواجهات JSON لتطبيق المبيعات.
 * يُعيد استخدام نفس Express app الخاص بـ app-server.js (نفس الجلسات ونفس النماذج).
 */
const app = require('../app-server');

module.exports = (req, res) => {
  // عند إعادة التوجيه (rewrite) إلى /api/index.js، نستعيد مسار API الأصلي إن وُجد
  const original = req.headers['x-vercel-original-url'];
  if (original && (!req.url || req.url.startsWith('/api/index'))) {
    try {
      const u = new URL(original, 'https://localhost');
      req.url = u.pathname + u.search;
    } catch (_err) { /* نُبقي req.url كما هو */ }
  }
  return app(req, res);
};
