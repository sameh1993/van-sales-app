const fs = require('fs');
const path = require('path');

const appIndex = path.join(__dirname, '..', 'public', 'app', 'index.html');

/** عرض تطبيق المبيعات المبني بـ Vue لأي مسار داخل /app. */
function serve(req, res) {
  if (!fs.existsSync(appIndex)) {
    return res
      .status(503)
      .send('تطبيق /app غير مبني بعد — شغّل: npm run build:app');
  }
  return res.sendFile(appIndex);
}

module.exports = { serve };
