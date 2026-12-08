/**
 * إصلاح الكميات المترحّلة في الفوركاستات القديمة.
 *
 * المشكلة: قبل إصلاح احتساب الفاقد، كان النظام بيعلّم الفوركاست إنه "اترحّل"
 * للفوركاست الجديد من غير ما يضيف الكمية فعلاً، فالفاقد كان بيضيع.
 *
 * السكربت بيعيد احتساب الفاقد لكل فوركاست مربوط بفوركاست تالي، ويضيف الفرق
 * في carried_qty للفوركاست الوجهة (وينشئ سطر صنف بكمية مقترحة صفر لو الصنف مش موجود).
 *
 * الاستخدام:
 *   node scripts/repair-carried-forecasts.js            # تجربة فقط (بدون كتابة)
 *   node scripts/repair-carried-forecasts.js --apply    # تنفيذ فعلي داخل transaction
 *
 * آمن للتكرار: لو الكميات مضبوطة بالفعل مش بيكتب أي حاجة.
 */
require('dotenv').config();

const pool = require('../config/db');

const APPLY = process.argv.includes('--apply');

/** فاقد الفوركاست: (المقترح + المترحّل) − المنصرف فعليًا، بحد أدنى صفر */
async function sourceShortfalls(conn, forecastId) {
  const [rows] = await conn.query(
    `SELECT fi.item_id,
            f.id AS forecast_id,
            f.carried_to_forecast_id AS dest_id,
            fi.proposed_qty,
            fi.carried_qty,
            COALESCE((
              SELECT SUM(ivi.qty) FROM issue_voucher_items ivi
              WHERE ivi.issue_voucher_id = f.converted_issue_voucher_id
                AND ivi.item_id = fi.item_id
            ), 0) AS issued_qty,
            GREATEST(fi.proposed_qty + fi.carried_qty - COALESCE((
              SELECT SUM(ivi.qty) FROM issue_voucher_items ivi
              WHERE ivi.issue_voucher_id = f.converted_issue_voucher_id
                AND ivi.item_id = fi.item_id
            ), 0), 0) AS shortfall
     FROM forecasts f
     JOIN forecast_items fi ON fi.forecast_id = f.id
     WHERE f.id = ?`,
    [forecastId]
  );
  return rows;
}

async function destinationCarried(conn, forecastId, itemId) {
  const [rows] = await conn.query(
    'SELECT carried_qty FROM forecast_items WHERE forecast_id = ? AND item_id = ?',
    [forecastId, itemId]
  );
  return rows[0] ? Number(rows[0].carried_qty) : null;
}

(async () => {
  const conn = await pool.getConnection();
  let changes = 0;

  try {
    await conn.beginTransaction();

    const [sources] = await conn.query(
      `SELECT f.id
       FROM forecasts f
       JOIN issue_vouchers iv ON iv.id = f.converted_issue_voucher_id
       WHERE f.status = 'converted'
         AND f.carried_to_forecast_id IS NOT NULL
         AND iv.status IN ('issued','settled')
       ORDER BY f.id`
    );

    console.log(`\n${APPLY ? 'وضع الإصلاح' : 'تجربة فقط (dry-run)'} — ${sources.length} فوركاست مربوط بفوركاست تالي\n`);

    for (const src of sources) {
      const rows = await sourceShortfalls(conn, src.id);
      const shortfalls = rows.filter((r) => Number(r.shortfall) > 0);

      if (shortfalls.length === 0) {
        console.log(`فوركاست #${src.id}: مفيش فاقد — لا تغيير`);
        continue;
      }

      const destId = rows[0].dest_id;
      for (const r of shortfalls) {
        const expected = Number(r.shortfall);
        const current = await destinationCarried(conn, destId, r.item_id);

        if (current === null) {
          console.log(
            `  [#${src.id} → #${destId}] صنف ${r.item_id}: إضافة سطر جديد بمترحّل ${expected}`
          );
          changes++;
          if (APPLY) {
            await conn.query(
              `INSERT INTO forecast_items (forecast_id, item_id, proposed_qty, carried_qty, approved_qty)
               VALUES (?,?,?,?,0)`,
              [destId, r.item_id, 0, expected]
            );
          }
        } else if (current < expected) {
          console.log(
            `  [#${src.id} → #${destId}] صنف ${r.item_id}: المترحّل ${current} ← ${expected}`
          );
          changes++;
          if (APPLY) {
            await conn.query(
              'UPDATE forecast_items SET carried_qty=? WHERE forecast_id=? AND item_id=?',
              [expected, destId, r.item_id]
            );
          }
        } else if (current > expected) {
          console.log(
            `  [#${src.id} → #${destId}] صنف ${r.item_id}: المترحّل الحالي ${current} أكبر من المتوقع ${expected} — سيبه زي ما هو`
          );
        } else {
          console.log(
            `  [#${src.id} → #${destId}] صنف ${r.item_id}: مضبوط (${current})`
          );
        }
      }
    }

    if (APPLY) {
      await conn.commit();
      console.log(`\nتم تنفيذ ${changes} تعديل.`);
    } else {
      await conn.rollback();
      console.log(`\nعدد التعديلات المطلوبة: ${changes}. أعد التشغيل مع --apply للتنفيذ.`);
    }
  } catch (err) {
    await conn.rollback();
    console.error('فشل الإصلاح، تم التراجع بالكامل:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
})();
