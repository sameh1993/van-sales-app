/**
 * قوائم الخيارات (dropdown lookups) اللي بتغذي الـ generic forms.
 * الـ SQL بيفضل هنا مش في الـ routes.
 */
const { db } = require('./base');

const LOOKUPS = {
  activePriceLists:
    'SELECT id AS value, name AS label FROM price_lists WHERE is_active = 1 ORDER BY id',
  activeWarehouses:
    'SELECT id AS value, name AS label FROM warehouses WHERE is_active = 1 ORDER BY name',
  activeItems:
    'SELECT id AS value, name AS label FROM items WHERE is_active = 1 ORDER BY name',
  activeSuppliers:
    'SELECT id AS value, name AS label FROM suppliers WHERE is_active = 1 ORDER BY name',
  activeCustomers:
    'SELECT id AS value, name AS label FROM customers WHERE is_active = 1 ORDER BY name',
  activeReps:
    `SELECT r.id AS value, u.name AS label
     FROM reps r JOIN users u ON u.id = r.user_id
     WHERE r.is_active = 1 ORDER BY u.name`,
  activeRoutes:
    `SELECT rt.id AS value, CONCAT(rt.name, ' (', rt.code, COALESCE(CONCAT(' - ', u.name), ''), ')') AS label
     FROM routes rt LEFT JOIN reps r ON r.id=rt.rep_id LEFT JOIN users u ON u.id=r.user_id
     WHERE rt.is_active=1 ORDER BY rt.name`,
};

/**
 * @param {string} name مفتاح من LOOKUPS
 * @param {object} [conn] connection اختياري
 * @returns {Promise<Array<{value:*, label:string}>>}
 */
async function options(name, conn) {
  const sql = LOOKUPS[name];
  if (!sql) throw new Error(`قائمة خيارات غير معروفة: ${name}`);

  const [rows] = await db(conn).query(sql);
  return rows.map((r) => ({
    value: r.value !== undefined ? r.value : r.id,
    label: r.label !== undefined ? r.label : r.name,
  }));
}

module.exports = { options, LOOKUPS };
