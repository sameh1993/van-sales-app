require('dotenv').config();
const pool = require('../../config/db');

async function main() {
  const [[row]] = await pool.query(
    "SELECT id FROM settings WHERE setting_key='offline_mode_enabled' ORDER BY effective_from DESC,id DESC LIMIT 1",
  );
  if (!row) {
    await pool.query(
      "INSERT INTO settings (setting_key,setting_value,effective_from) VALUES ('offline_mode_enabled','0',CURDATE())",
    );
  }
  console.log(`تم تطبيق إعداد Offline على ${process.env.DB_NAME || 'قاعدة البيانات الحالية'}.`);
}
main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
