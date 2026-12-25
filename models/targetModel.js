const { db } = require('./base');
const money = require('../lib/money');

function validMonth(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ''))) throw new Error('الشهر يجب أن يكون بصيغة YYYY-MM');
  return String(month);
}

async function upsert({ repId, month, type, itemId = null, value, userId }, conn) {
  if (!['value', 'quantity'].includes(type)) throw new Error('نوع التارجيت غير صالح');
  month = validMonth(month);
  if (!Number.isInteger(Number(repId)) || Number(repId) <= 0) throw new Error('المندوب غير صالح');
  if (!money.gt(value, 0)) throw new Error('قيمة التارجيت يجب أن تكون أكبر من صفر');
  if (type === 'value') itemId = null;
  await db(conn).query(
    `INSERT INTO rep_targets (rep_id,target_month,target_type,item_id,target_value,created_by)
     VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE target_value=VALUES(target_value),created_by=VALUES(created_by)`,
    [repId, `${month}-01`, type, itemId || null, value, userId]
  );
}

async function list({ repIds = null, month = null } = {}, conn) {
  const where = ['1=1']; const params = [];
  if (repIds !== null) { if (!repIds.length) where.push('1=0'); else { where.push('t.rep_id IN (?)'); params.push(repIds); } }
  if (month) { where.push('t.target_month=?'); params.push(`${month}-01`); }
  const [rows] = await db(conn).query(
    `SELECT t.*, u.name rep_name, i.name item_name FROM rep_targets t JOIN reps r ON r.id=t.rep_id
     JOIN users u ON u.id=r.user_id LEFT JOIN items i ON i.id=t.item_id WHERE ${where.join(' AND ')} ORDER BY t.target_month DESC,u.name,i.name`, params);
  const achievementCache = new Map();
  const output = [];
  for (const row of rows) {
    const targetMonth = String(row.target_month).slice(0, 7);
    const cacheKey = `${row.rep_id}|${targetMonth}`;
    let achieved = null;
    if (!achievementCache.has(cacheKey)) {
      achievementCache.set(cacheKey, await achievement(row.rep_id, targetMonth, conn));
    }
    const summary = achievementCache.get(cacheKey);
    achieved = summary.rows.find((a) => a.target_type === row.target_type
      && String(a.item_id ?? '') === String(row.item_id ?? '')) || null;
    output.push({
      ...row,
      type: row.target_type,
      achieved: achieved ? achieved.achieved : '0.0000',
      percentage: achieved ? achieved.percentage : '0.00',
    });
  }
  return output;
}

async function achievement(repId, month, conn) {
  month = validMonth(month);
  const [rows] = await db(conn).query(
    `SELECT t.target_type,t.item_id,t.target_value,
      CASE WHEN t.target_type='value' THEN
        COALESCE((SELECT SUM(inv.grand_total) FROM invoices inv WHERE inv.rep_id=t.rep_id AND inv.invoice_date>=t.target_month AND inv.invoice_date<LAST_DAY(t.target_month)+INTERVAL 1 DAY AND inv.status='active'),0)
        - COALESCE((SELECT SUM(ir.grand_total) FROM invoice_returns ir WHERE ir.rep_id=t.rep_id AND ir.return_date>=t.target_month AND ir.return_date<LAST_DAY(t.target_month)+INTERVAL 1 DAY AND ir.status='active'),0)
      ELSE COALESCE((SELECT SUM(ii.stock_qty) FROM invoice_items ii JOIN invoices inv ON inv.id=ii.invoice_id WHERE inv.rep_id=t.rep_id AND inv.invoice_date>=t.target_month AND inv.invoice_date<LAST_DAY(t.target_month)+INTERVAL 1 DAY AND inv.status='active' AND ii.item_id=t.item_id),0)
        - COALESCE((SELECT SUM(iri.stock_qty) FROM invoice_return_items iri JOIN invoice_returns ir ON ir.id=iri.invoice_return_id WHERE ir.rep_id=t.rep_id AND ir.return_date>=t.target_month AND ir.return_date<LAST_DAY(t.target_month)+INTERVAL 1 DAY AND ir.status='active' AND iri.item_id=t.item_id),0)
      END achieved
     FROM rep_targets t WHERE t.rep_id=? AND t.target_month=?`, [repId, `${month}-01`]);
  const totals = {
    value: { target: '0.0000', achieved: '0.0000' },
    quantity: { target: '0.0000', achieved: '0.0000' },
  };
  const result = rows.map((row) => {
    const target = money.round(row.target_value, 4);
    const achieved = money.round(row.achieved, 4);
    const bucket = totals[row.target_type];
    bucket.target = money.add(bucket.target, target);
    bucket.achieved = money.add(bucket.achieved, achieved);
    return { ...row, target_value: target, achieved, percentage: money.isZero(target) ? '0.00' : money.round(money.mul(money.div(achieved, target), '100'), 2) };
  });
  Object.values(totals).forEach((bucket) => {
    bucket.percentage = money.isZero(bucket.target) ? '0.00' : money.round(money.mul(money.div(bucket.achieved, bucket.target), '100'), 2);
  });
  return {
    rows: result,
    totals,
  };
}

async function achievements(repIds, month, conn) {
  if (!Array.isArray(repIds) || !repIds.length) return [];
  const output = [];
  for (const repId of repIds) {
    output.push({ rep_id: Number(repId), achievement: await achievement(repId, month, conn) });
  }
  return output;
}

async function saveTarget({ repId, month, type, itemId = null, value, userId }) {
  const conn = await db(null).getConnection();
  try {
    await upsert({ repId, month, type, itemId, value, userId }, conn);
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { upsert, list, achievement, achievements, saveTarget };
