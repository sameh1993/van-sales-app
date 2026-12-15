const { db } = require('./base');

/** يلتقط رصيد كل صنف في كل مخزن مرة واحدة لليوم المحدد. */
async function takeDaily(date, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.warehouse_id, wcs.item_id, wcs.qty AS closing_qty,
       COALESCE((SELECT SUM(CASE WHEN wt.direction='in' THEN wt.qty ELSE 0 END)
         FROM warehouse_transactions wt WHERE wt.warehouse_id=wcs.warehouse_id AND wt.item_id=wcs.item_id AND DATE(wt.transaction_date)=?),0) AS in_qty,
       COALESCE((SELECT SUM(CASE WHEN wt.direction='out' THEN wt.qty ELSE 0 END)
         FROM warehouse_transactions wt WHERE wt.warehouse_id=wcs.warehouse_id AND wt.item_id=wcs.item_id AND DATE(wt.transaction_date)=?),0) AS out_qty
     FROM warehouse_current_stock wcs`, [date, date]
  );
  for (const row of rows) {
    const opening = Number(row.closing_qty) - Number(row.in_qty) + Number(row.out_qty);
    await db(conn).query(
      `INSERT INTO warehouse_balance_snapshots
       (warehouse_id,item_id,snapshot_date,opening_qty,in_qty,out_qty,closing_qty)
       VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE opening_qty=VALUES(opening_qty),in_qty=VALUES(in_qty),
       out_qty=VALUES(out_qty),closing_qty=VALUES(closing_qty)`,
      [row.warehouse_id, row.item_id, date, opening, row.in_qty, row.out_qty, row.closing_qty]
    );
  }
  return rows.length;
}

async function takeDailyNow() {
  const pool = require('../config/db');
  const conn = await pool.getConnection();
  try { await conn.beginTransaction(); const [rows] = await db(conn).query('SELECT CURDATE() AS d'); const count = await takeDaily(rows[0].d, conn); await conn.commit(); return count; }
  catch (err) { await conn.rollback(); throw err; }
  finally { conn.release(); }
}

module.exports = { takeDaily, takeDailyNow };
