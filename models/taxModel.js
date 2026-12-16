const { db } = require('./base');
const money = require('../lib/money');

async function getRate(taxCode, date, conn) {
  const [rows] = await db(conn).query(
    `SELECT tax_code, rate, effective_from FROM tax_rates
      WHERE tax_code=? AND is_active=1 AND effective_from<=?
      ORDER BY effective_from DESC, id DESC LIMIT 1`, [taxCode, date]
  );
  return rows[0] || null;
}

async function getItemRate(item, date, conn) {
  const row = await getRate(item.tax_code || 'STANDARD', date, conn);
  if (!row) return { tax_code: item.tax_code || 'STANDARD', rate: '0.0000' }; // optional: بدون ضريبة
  return row;
}

async function setRate({ taxCode, rate, effectiveFrom, updatedBy = null }, conn) {
  if (!taxCode) throw new Error('رمز الضريبة مطلوب');
  const normalized = money.round(rate, 4);
  if (money.lt(normalized, '0') || money.gt(normalized, '100')) throw new Error('معدل الضريبة يجب أن يكون بين 0 و100');
  // rate = 0 bedeutet keine Steuer (optional / steuerbefreit)
  await db(conn).query(
    `INSERT INTO tax_rates (tax_code, rate, effective_from, updated_by)
     VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE rate=VALUES(rate), updated_by=VALUES(updated_by), is_active=1`,
    [taxCode, normalized, effectiveFrom, updatedBy]
  );
  return getRate(taxCode, effectiveFrom, conn);
}

async function list(taxCode, conn) {
  const [rows] = await db(conn).query(
    'SELECT * FROM tax_rates WHERE (? IS NULL OR tax_code=?) ORDER BY tax_code, effective_from DESC', [taxCode || null, taxCode || null]
  );
  return rows;
}

module.exports = { getRate, getItemRate, setRate, list };
