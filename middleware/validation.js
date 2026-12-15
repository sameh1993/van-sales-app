/**
 * معالج موحّد لأخطاء express-validator:
 * - مسارات /api/* (أو بدون redirectTo): 400 JSON بالصيغة { error, errors }
 * - مسارات SSR: flash + إعادة توجيه إلى redirectTo
 */
const { validationResult } = require('express-validator');

function handleValidation({ redirectTo = null } = {}) {
  return (req, res, next) => {
    const result = validationResult(req);
    if (result.isEmpty()) return next();

    const list = result.array({ onlyFirstError: true });
    const errors = {};
    for (const item of list) {
      const field = item.path || item.param || 'general';
      if (!errors[field]) errors[field] = item.msg;
    }
    const firstError = list[0]?.msg || 'بيانات غير صالحة';

    const isApi =
      req.originalUrl.startsWith('/api/') ||
      req.baseUrl.startsWith('/api') ||
      !redirectTo;

    if (isApi) {
      return res.status(400).json({ error: firstError, errors });
    }

    req.flash('error', 'خطأ: ' + firstError);
    return res.redirect(redirectTo);
  };
}

module.exports = { handleValidation };
