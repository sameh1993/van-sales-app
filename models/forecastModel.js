/**
 * الفوركاست (اقتراح المندوب → اعتماد المدير → إذن صرف).
 */
const { db } = require('./base');

const STATUSES = ['proposed', 'approved', 'converted', 'rejected'];

/**
 * WHERE مشترك بين القائمة والإحصائيات.
 * بارامترات فقط — مفيش أي نص جاي من الطلب بيتدمج في الـ SQL.
 */
function filterClause({ repId = null, repIds = null, from = null, to = null, status = null } = {}) {
  const where = [];
  const params = [];

  if (repId) { where.push('f.rep_id = ?'); params.push(repId); }
  if (Array.isArray(repIds)) {
    if (!repIds.length) where.push('1 = 0');
    else { where.push('f.rep_id IN (?)'); params.push(repIds); }
  }
  if (from) { where.push('f.forecast_date >= ?'); params.push(from); }
  if (to) { where.push('f.forecast_date <= ?'); params.push(to); }
  if (status) { where.push('f.status = ?'); params.push(status); }

  return {
    where: where.length ? 'WHERE ' + where.join(' AND ') : '',
    params,
  };
}

async function list(filters = {}, conn) {
  const { where, params } = filterClause(filters);

  const [rows] = await db(conn).query(
    `SELECT f.id, f.rep_id, f.forecast_date, f.status, f.approved_at,
            f.converted_issue_voucher_id, f.carried_to_forecast_id, f.created_at,
            u.name AS rep_name,
            (SELECT COUNT(*) FROM forecast_items fi WHERE fi.forecast_id = f.id) AS items_count,
            (SELECT COALESCE(SUM(fi.proposed_qty), 0) FROM forecast_items fi WHERE fi.forecast_id = f.id) AS proposed_qty,
            (SELECT COALESCE(SUM(fi.approved_qty), 0) FROM forecast_items fi WHERE fi.forecast_id = f.id) AS approved_qty,
            (SELECT COALESCE(SUM(fi.carried_qty), 0) FROM forecast_items fi WHERE fi.forecast_id = f.id) AS carried_qty
     FROM forecasts f
     JOIN reps r ON r.id = f.rep_id
     JOIN users u ON u.id = r.user_id
     ${where}
     ORDER BY f.forecast_date DESC, f.id DESC`,
    params
  );
  return rows;
}

/** إحصائيات نفس الفلتر: عدادات الحالات + كميات + نسبة الاعتماد */
async function stats(filters = {}, conn) {
  const { where, params } = filterClause(filters);

  const [[statusRow]] = await db(conn).query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(f.status = 'proposed'), 0) AS proposed,
            COALESCE(SUM(f.status = 'approved'), 0) AS approved,
            COALESCE(SUM(f.status = 'converted'), 0) AS converted,
            COALESCE(SUM(f.status = 'rejected'), 0) AS rejected,
            COUNT(DISTINCT f.rep_id) AS reps
     FROM forecasts f
     ${where}`,
    params
  );

  const [[qtyRow]] = await db(conn).query(
    `SELECT COALESCE(SUM(fi.proposed_qty), 0) AS proposed_qty,
            COALESCE(SUM(fi.approved_qty), 0) AS approved_qty,
            COALESCE(SUM(fi.carried_qty), 0) AS carried_qty,
            COALESCE(SUM(fi.proposed_qty + fi.carried_qty), 0) AS requested_qty,
            COALESCE(SUM(fi.approved_qty) / NULLIF(SUM(fi.proposed_qty + fi.carried_qty), 0) * 100, 0) AS approval_rate
     FROM forecast_items fi
     JOIN forecasts f ON f.id = fi.forecast_id
     ${where}`,
    params
  );

  // إجمالي الفاقد = الكمية النهائية (المعتمدة، أو المطلوبة للمرفوض) − المنصرف فعليًا.
  // بنفس منطق تقرير فاقد البيع عشان الأرقام تتطابق. نفس الفلتر (فترة/مندوب/حالة) مطبّق.
  const lostWhere = where ? where.replace(/^WHERE /, 'AND ') : '';
  const [[lostRow]] = await db(conn).query(
    `SELECT COALESCE(SUM(t.lost), 0) AS lost_qty,
            COALESCE(SUM(CASE WHEN t.carried_to IS NULL THEN t.lost ELSE 0 END), 0) AS pending_carry_qty
     FROM (
       SELECT f.id, f.carried_to_forecast_id AS carried_to,
              SUM(GREATEST(
                CASE WHEN f.status = 'rejected'
                  THEN fi.proposed_qty + fi.carried_qty
                  ELSE COALESCE(fi.approved_qty, 0)
                END - COALESCE(ivi.issued_qty, 0), 0
              )) AS lost
       FROM forecasts f
       JOIN forecast_items fi ON fi.forecast_id = f.id
       LEFT JOIN issue_vouchers iv ON iv.id = f.converted_issue_voucher_id
       LEFT JOIN (
         SELECT issue_voucher_id, item_id, SUM(qty) AS issued_qty
         FROM issue_voucher_items
         GROUP BY issue_voucher_id, item_id
       ) ivi ON ivi.issue_voucher_id = f.converted_issue_voucher_id AND ivi.item_id = fi.item_id
       WHERE ((f.status = 'converted' AND iv.status IN ('issued','settled')) OR f.status = 'rejected')
         ${lostWhere}
       GROUP BY f.id, f.carried_to_forecast_id
     ) t`,
    params
  );

  return { ...statusRow, ...qtyRow, ...lostRow };
}

/** المناديب لفلتر القائمة — نشط وغير نشط لأن الفلتر بيشمل فترات قديمة */
async function repOptions(conn, repIds = null) {
  const scopeSql = Array.isArray(repIds) ? (repIds.length ? 'WHERE r.id IN (?)' : 'WHERE 1=0') : '';
  const params = Array.isArray(repIds) && repIds.length ? [repIds] : [];
  const [rows] = await db(conn).query(
    `SELECT r.id, u.name, r.is_active
     FROM reps r
     JOIN users u ON u.id = r.user_id
     ${scopeSql}
     ORDER BY r.is_active DESC, u.name`, params
  );
  return rows;
}

/**
 * فاقد البيع المترحّل: الفرق بين إجمالي طلب الفوركاست (المقترح + المترحّل)
 * واللي اتورّد فعلاً في الفوركاستات اللي اتحولت لإذن صرف ولسه فاقدها ماترحّلش
 * لفوركاست جديد. كده الكمية اللي المخزن ما قدرش يصرفها بتترحّل للفوركاست القادم.
 */
async function carriedShortfalls(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT fi.item_id,
            SUM(GREATEST(
              COALESCE(fi.approved_qty, 0) - COALESCE((
                SELECT SUM(ivi.qty) FROM issue_voucher_items ivi
                WHERE ivi.issue_voucher_id = f.converted_issue_voucher_id
                  AND ivi.item_id = fi.item_id
              ), 0), 0
            )) AS shortfall
     FROM forecasts f
     JOIN forecast_items fi ON fi.forecast_id = f.id
     WHERE f.rep_id = ? AND f.status = 'converted' AND f.carried_to_forecast_id IS NULL
       AND EXISTS (SELECT 1 FROM issue_vouchers iv
                   WHERE iv.id = f.converted_issue_voucher_id AND iv.status IN ('issued','settled'))
     GROUP BY fi.item_id
     HAVING shortfall > 0`,
    [repId]
  );
  return rows;
}

async function markCarried(repId, newForecastId, conn) {
  await db(conn).query(
    `UPDATE forecasts SET carried_to_forecast_id = ?
     WHERE rep_id = ? AND status = 'converted' AND carried_to_forecast_id IS NULL
       AND EXISTS (SELECT 1 FROM issue_vouchers iv
                   WHERE iv.id = forecasts.converted_issue_voucher_id AND iv.status IN ('issued','settled'))`,
    [newForecastId, repId]
  );
}

/** المندوب لصفحة إنشاء الفوركاست — لازم يكون موجود ونشط */
async function findRepById(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.id, r.is_active, r.warehouse_id, u.name
     FROM reps r JOIN users u ON u.id = r.user_id
     WHERE r.id = ?`,
    [repId]
  );
  return rows[0] || null;
}

/**
 * قفل صف المندوب جوه الـ transaction.
 * بيضمن إن طلبين إنشاء في نفس اللحظة ما يعدّوش فحص "فوركاست واحد في اليوم".
 */
async function lockRep(repId, conn) {
  await db(conn).query('SELECT id FROM reps WHERE id = ? FOR UPDATE', [repId]);
}

/** فوركاستات المندوب في نفس اليوم — فوركاست واحد لكل مندوب يوميًا */
async function findByRepAndDate(repId, forecastDate, conn) {
  const [rows] = await db(conn).query(
    `SELECT id, status FROM forecasts
     WHERE rep_id = ? AND forecast_date = ?
     ORDER BY id DESC`,
    [repId, forecastDate]
  );
  return rows;
}

async function insert({ repId, forecastDate }, conn) {
  const [result] = await db(conn).query(
    'INSERT INTO forecasts (rep_id, forecast_date, status) VALUES (?,?,?)',
    [repId, forecastDate, 'proposed']
  );
  return result.insertId;
}

async function insertItem({ forecastId, itemId, proposedQty, carriedQty }, conn) {
  await db(conn).query(
    'INSERT INTO forecast_items (forecast_id, item_id, proposed_qty, carried_qty) VALUES (?,?,?,?)',
    [forecastId, itemId, proposedQty, carriedQty]
  );
}

async function findOwnRep(id, conn) {
  const [rows] = await db(conn).query('SELECT rep_id FROM forecasts WHERE id=?', [id]);
  return rows[0] || null;
}

async function findDetail(id, conn, repIds = null) {
  const scopeSql = Array.isArray(repIds) ? (repIds.length ? ' AND f.rep_id IN (?)' : ' AND 1=0') : '';
  const params = Array.isArray(repIds) && repIds.length ? [id, repIds] : [id];
  const [rows] = await db(conn).query(
    `SELECT f.*, u.name as rep_name, w.name as warehouse_name, r.warehouse_id,
            iv.status AS voucher_status
     FROM forecasts f JOIN reps r ON r.id=f.rep_id JOIN users u ON u.id=r.user_id
     JOIN warehouses w ON w.id=r.warehouse_id
     LEFT JOIN issue_vouchers iv ON iv.id = f.converted_issue_voucher_id
     WHERE f.id=?${scopeSql}`,
    params
  );
  return rows[0] || null;
}

/** الكميات المصروفة فعلاً لكل صنف في فوركاست (من جدول forecast_items المحدث عند تأكيد إذن الصرف) */
async function issuedMap(forecastId, conn) {
  const [rows] = await db(conn).query(
    `SELECT item_id, issued_qty
     FROM forecast_items
     WHERE forecast_id=?`,
    [forecastId]
  );
  const map = {};
  rows.forEach((r) => { map[Number(r.item_id)] = Number(r.issued_qty || 0); });
  return map;
}

async function items(forecastId, conn) {
  const [rows] = await db(conn).query(
    `SELECT fi.*, i.name, i.sku, i.sale_price FROM forecast_items fi
     JOIN items i ON i.id=fi.item_id WHERE fi.forecast_id=?`,
    [forecastId]
  );
  return rows;
}

/** الفوركاست مع قفل الصف — جوه transaction */
async function findForUpdate(id, conn, repIds = null) {
  const scopeSql = Array.isArray(repIds) ? (repIds.length ? ' AND f.rep_id IN (?)' : ' AND 1=0') : '';
  const params = Array.isArray(repIds) && repIds.length ? [id, repIds] : [id];
  const [rows] = await db(conn).query(
    `SELECT f.*, r.warehouse_id AS rep_warehouse_id
     FROM forecasts f JOIN reps r ON r.id=f.rep_id
     WHERE f.id=?${scopeSql} FOR UPDATE`,
    params
  );
  return rows[0] || null;
}

async function updateProposedQty({ forecastId, itemId, proposedQty }, conn) {
  await db(conn).query(
    'UPDATE forecast_items SET proposed_qty=? WHERE forecast_id=? AND item_id=?',
    [proposedQty, forecastId, itemId]
  );
}

async function deleteItems({ forecastId, itemIds = [] }, conn) {
  if (itemIds.length === 0) return 0;
  const placeholders = itemIds.map(() => '?').join(',');
  const [result] = await db(conn).query(
    `DELETE FROM forecast_items WHERE forecast_id=? AND item_id IN (${placeholders})`,
    [forecastId, ...itemIds]
  );
  return result.affectedRows;
}

/** أرقام الأصناف الموجودة فعلًا — للتحقق قبل الإدراج بدل الاعتماد على خطأ الـ FK */
async function existingItemIds(itemIds = [], conn) {
  if (itemIds.length === 0) return [];
  const placeholders = itemIds.map(() => '?').join(',');
  const [rows] = await db(conn).query(
    `SELECT id FROM items WHERE id IN (${placeholders})`,
    itemIds
  );
  return rows.map((r) => r.id);
}

/**
 * أرصدة الأصناف في مخزن معيّن (افتراضيًا المخزن الرئيسي) — شاشة الاعتماد.
 * @returns {Promise<Object>} خريطة itemId -> الكمية المتاحة
 */
async function stockMap({ itemIds = [], warehouseId = null } = {}, conn) {
  if (itemIds.length === 0) return {};
  const placeholders = itemIds.map(() => '?').join(',');
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty
     FROM warehouse_current_stock wcs
     WHERE wcs.item_id IN (${placeholders})
       AND wcs.warehouse_id = COALESCE(?, (SELECT id FROM warehouses WHERE type='main' ORDER BY id LIMIT 1))`,
    [...itemIds, warehouseId]
  );

  const map = {};
  rows.forEach((r) => { map[r.item_id] = r.qty; });
  return map;
}

async function updateApprovedQty({ forecastId, itemId, approvedQty }, conn) {
  await db(conn).query(
    'UPDATE forecast_items SET approved_qty=? WHERE forecast_id=? AND item_id=?',
    [approvedQty, forecastId, itemId]
  );
}

async function countApprovedPositive(forecastId, conn) {
  const [rows] = await db(conn).query(
    'SELECT COUNT(*) AS c FROM forecast_items WHERE forecast_id=? AND approved_qty > 0',
    [forecastId]
  );
  return Number(rows[0].c);
}

async function approvedItems(forecastId, conn) {
  const [rows] = await db(conn).query(
    'SELECT item_id, approved_qty FROM forecast_items WHERE forecast_id=? AND approved_qty > 0',
    [forecastId]
  );
  return rows;
}

async function markConverted({ id, userId, issueVoucherId }, conn) {
  await db(conn).query(
    `UPDATE forecasts SET status='converted', approved_by=?, approved_at=NOW(), converted_issue_voucher_id=? WHERE id=?`,
    [userId, issueVoucherId, id]
  );
}

async function markRejected({ id, userId }, conn) {
  await db(conn).query(
    `UPDATE forecasts SET status='rejected', approved_by=?, approved_at=NOW() WHERE id=?`,
    [userId, id]
  );
}

module.exports = {
  STATUSES,
  list,
  stats,
  repOptions,
  carriedShortfalls,
  markCarried,
  insert,
  insertItem,
  findRepById,
  lockRep,
  findByRepAndDate,
  findOwnRep,
  findDetail,
  issuedMap,
  items,
  findForUpdate,
  updateProposedQty,
  deleteItems,
  existingItemIds,
  stockMap,
  updateApprovedQty,
  countApprovedPositive,
  approvedItems,
  markConverted,
  markRejected,
};
