/**
 * العملاء — قراءة بيانات البيع وتعديل الرصيد.
 */
const { db } = require('./base');

async function findActiveById(id, repId, conn) {
  const params = [id];
  let scope = '';
  if (repId) {
    scope = ' AND (c.default_rep_id = ? OR r.rep_id = ?)';
    params.push(repId, repId);
  }
  const [rows] = await db(conn).query(
    `SELECT c.id, c.name, c.phone, c.address, c.latitude, c.longitude,
            c.credit_limit, c.balance, c.default_rep_id, c.route_id, c.price_list_id
     FROM customers c LEFT JOIN routes r ON r.id=c.route_id
     WHERE c.id=? AND c.is_active=1${scope}`,
    params
  );
  return rows[0] || null;
}

/** موقع العميل فقط — لفحص نطاق بدء الزيارة */
async function findLocationById(id, conn) {
  const [rows] = await db(conn).query(
    'SELECT id, latitude, longitude FROM customers WHERE id=?', [id]
  );
  return rows[0] || null;
}

/** عملاء نشطين لشاشة الفاتورة */
async function findActiveForSale(repId, conn) {
  const params = [];
  const balanceRepSql = repId ? ' AND inv.rep_id = ?' : '';
  if (repId) params.push(repId);
  let scope = '';
  if (repId) {
    scope = ' AND (c.default_rep_id = ? OR r.rep_id = ?)';
    params.push(repId, repId);
  }
  const [rows] = await db(conn).query(
    `SELECT c.id, c.name, c.price_list_id, c.credit_limit,
            COALESCE((
              SELECT SUM(inv.remaining_amount)
              FROM invoices inv
              WHERE inv.customer_id = c.id
                AND inv.status = 'active'
                AND inv.payment_type = 'credit'
                AND inv.remaining_amount > 0${balanceRepSql}
            ), 0) AS balance,
            c.default_rep_id, c.route_id
     FROM customers c LEFT JOIN routes r ON r.id=c.route_id
     WHERE c.is_active=1${scope} ORDER BY c.name`, params
  );
  return rows;
}

/** زيادة الرصيد المستحق (فاتورة آجل) */
async function addBalance(id, amount, conn) {
  await db(conn).query('UPDATE customers SET balance = balance + ? WHERE id=?', [amount, id]);
}

/** خصم من الرصيد المستحق (مرتجع آجل) — ممكن يبقى رصيد دائن للعميل */
async function subtractBalance(id, amount, conn) {
  await db(conn).query('UPDATE customers SET balance = balance - ? WHERE id=?', [amount, id]);
}

/**
 * تنقية وتحقق إحداثيات موقع العميل قبل الحفظ.
 * الإحداثيات اختيارية، لكن لو اتسجلت لازم يكون الخط والعرض مع بعض.
 */
function sanitizeLocationInput(data) {
  if (!data || !Object.prototype.hasOwnProperty.call(data, 'latitude')) return data;
  for (const key of ['latitude', 'longitude']) {
    if (data[key] === '' || data[key] === undefined) {
      data[key] = null;
      continue;
    }
    const value = Number(data[key]);
    if (!Number.isFinite(value)) throw new Error('إحداثيات موقع العميل غير صحيحة');
    data[key] = value;
  }
  if ((data.latitude === null) !== (data.longitude === null)) {
    throw new Error('أدخل خط العرض وخط الطول معًا، أو اتركهما فارغين');
  }
  if (data.latitude !== null) {
    if (data.latitude < -90 || data.latitude > 90) throw new Error('خط العرض يجب أن يكون بين -90 و90');
    if (data.longitude < -180 || data.longitude > 180) throw new Error('خط الطول يجب أن يكون بين -180 و180');
  }
  return data;
}

module.exports = {
  findActiveById, findLocationById, findActiveForSale, addBalance, subtractBalance,
  sanitizeLocationInput,
};
