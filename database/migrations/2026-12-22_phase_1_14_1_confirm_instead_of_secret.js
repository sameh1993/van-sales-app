/**
 * ترحيل ميزة 1.14.1: إلغاء الكود السري واستبداله بزر «تأكيد» بسيط.
 * أقسام 1.14.1، 1.12.7، 1.13.7، 1.13.8 من PROJECT_CONTEXT.md
 *
 * التغييرات:
 * 1. rep_transfers:
 *    - تعديل حالة التحويل: pending → completed / cancelled فقط (إزالة confirmed/rejected/expired/locked)
 *    - إزالة أعمدة الكود السري: secret_code_hash, secret_code_plain, failed_attempts, locked_until, expires_at
 *    - إضافة أعمدة التأكيد: confirmed_by, confirmed_at (موجودة أصلاً في بعضها)
 * 2. issue_vouchers:
 *    - تعديل حالة الإذن: draft → pending → completed / cancelled (إزالة issued/in_transit/settled/rejected)
 *    - إزالة أعمدة القبول/الرفض القديمة: settled_by, settled_at, rejected_by, rejected_at, rejection_reason
 *    - إضافة أعمدة التأكيد: confirmed_by, confirmed_at
 *    - الاحتفاظ بـ issued_by, issued_at كتاريخ إنشاء الإذن (draft → pending)
 *
 * ترحيل Idempotent لا يمس البيانات الحالية ما لم تكن بحاجة لتعديل الحالات.
 * حماية قاعدة الإنتاج ما لم يُضبط ALLOW_PRODUCTION_MIGRATION=1.
 */

require('dotenv').config();
const pool = require('../../config/db');

const productionDb = 'van_sales_system';
const database = process.env.DB_NAME || productionDb;

async function hasColumn(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(row.n) > 0;
}

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  return Number(rows[0].count) > 0;
}

async function enumHasValue(conn, table, column, value) {
  const [rows] = await conn.query(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?`,
    [table, column]
  );
  if (!rows.length) return false;
  const colType = rows[0].COLUMN_TYPE; // مثال: enum('draft','pending','completed','cancelled')
  return colType.includes(`'${value}'`);
}

async function main() {
  if (database === productionDb && process.env.ALLOW_PRODUCTION_MIGRATION !== '1') {
    throw new Error('يرفض التشغيل على قاعدة الإنتاج بدون ALLOW_PRODUCTION_MIGRATION=1 ونسخة احتياطية معتمدة.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // ============================================================
    // 1. جدول rep_transfers — إزالة الكود السري وتعديل الحالات
    // ============================================================

    // إزالة أعمدة الكود السري إذا كانت موجودة (بما فيها الأسماء القديمة code_hash/code_attempts/code_locked_until)
    const secretCols = [
      'secret_code_hash', 'secret_code_plain', 'failed_attempts', 'locked_until', 'expires_at',
      'code_hash', 'code_attempts', 'code_locked_until',
    ];
    for (const col of secretCols) {
      if (await columnExists(conn, 'rep_transfers', col)) {
        await conn.query(`ALTER TABLE rep_transfers DROP COLUMN ${col}`);
        console.log('تم إسقاط العمود:', col, 'من جدول rep_transfers');
      } else {
        console.log('العمود غير موجود (مُسقط مسبقاً):', col);
      }
    }

    // إضافة أعمدة التأكيد إذا لم تكن موجودة
    if (!await columnExists(conn, 'rep_transfers', 'confirmed_by')) {
      await conn.query(`ALTER TABLE rep_transfers ADD COLUMN confirmed_by INT UNSIGNED NULL COMMENT 'المستخدم الذي أكّد التحويل' AFTER created_by`);
      console.log('أضيف العمود confirmed_by إلى جدول rep_transfers');
    } else {
      console.log('العمود موجود: confirmed_by');
    }
    if (!await columnExists(conn, 'rep_transfers', 'confirmed_at')) {
      await conn.query(`ALTER TABLE rep_transfers ADD COLUMN confirmed_at DATETIME NULL COMMENT 'تاريخ تأكيد التحويل' AFTER confirmed_by`);
      console.log('أضيف العمود confirmed_at إلى جدول rep_transfers');
    } else {
      console.log('العمود موجود: confirmed_at');
    }

    // ترحيل بيانات الحالات القديمة إلى أعمدة التأكيد الجديدة
    if (await columnExists(conn, 'rep_transfers', 'completed_by')) {
      await conn.query(
        `UPDATE rep_transfers
         SET confirmed_by = completed_by, confirmed_at = completed_at
         WHERE confirmed_by IS NULL AND completed_by IS NOT NULL`
      );
      await conn.query(
        `UPDATE rep_transfers SET status = 'completed'
         WHERE status = '' AND completed_by IS NOT NULL`
      );
    }
    // أي حالة فارغة متبقية (كانت expired/rejected/locked) تُعتبر ملغاة
    await conn.query(`UPDATE rep_transfers SET status = 'cancelled' WHERE status = ''`);

    // تعديل حالة التحويل إلى pending/completed/cancelled فقط (إذا كانت القيم القديمة موجودة)
    const rtEnum = await conn.query(
      `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rep_transfers' AND COLUMN_NAME='status'`
    );
    if (rtEnum[0].length && rtEnum[0][0].COLUMN_TYPE.includes("'confirmed'")) {
      await conn.query(`ALTER TABLE rep_transfers MODIFY COLUMN status ENUM('pending','completed','cancelled') NOT NULL DEFAULT 'pending'`);
      // تحويل الحالات القديمة: confirmed → completed, rejected/expired/locked → cancelled
      await conn.query(`UPDATE rep_transfers SET status='completed' WHERE status='confirmed'`);
      await conn.query(`UPDATE rep_transfers SET status='cancelled' WHERE status IN ('rejected','expired','locked')`);
      console.log('تم تعديل حالات rep_transfers إلى pending/completed/cancelled');
    }

    // ============================================================
    // 2. جدول issue_vouchers — استبدال in_transit/settled/rejected بـ pending/completed/cancelled
    // ============================================================

    // إضافة أعمدة التأكيد إذا لم تكن موجودة (قبل إسقاط الأعمدة القديمة)
    if (!await columnExists(conn, 'issue_vouchers', 'confirmed_by')) {
      await conn.query(`ALTER TABLE issue_vouchers ADD COLUMN confirmed_by INT UNSIGNED NULL COMMENT 'المندوب الذي أكّد استلام الإذن' AFTER issued_by`);
      console.log('أضيف العمود confirmed_by إلى جدول issue_vouchers');
    } else {
      console.log('العمود موجود: confirmed_by');
    }
    if (!await columnExists(conn, 'issue_vouchers', 'confirmed_at')) {
      await conn.query(`ALTER TABLE issue_vouchers ADD COLUMN confirmed_at DATETIME NULL COMMENT 'تاريخ تأكيد الإذن' AFTER confirmed_by`);
      console.log('أضيف العمود confirmed_at إلى جدول issue_vouchers');
    } else {
      console.log('العمود موجود: confirmed_at');
    }

    // تعديل حالة إذن الصرف إلى draft/pending/completed/cancelled فقط
    // مهم: ننقل البيانات ونحدّث الحالات القديمة أثناء احتواء الـ ENUM على القيمتين القديمة والجديدة
    // قبل تضييقه، لأن تضييق الـ ENUM أولاً يحوّل القيم القديمة إلى ''.
    const ivEnum = await conn.query(
      `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='issue_vouchers' AND COLUMN_NAME='status'`
    );
    const ivColType = ivEnum[0].length ? ivEnum[0][0].COLUMN_TYPE : '';
    const hasOldIvCols = (await columnExists(conn, 'issue_vouchers', 'settled_by'))
      || (await columnExists(conn, 'issue_vouchers', 'rejected_by'));
    const hasOldIvStatuses = ["'in_transit'", "'settled'", "'received'", "'rejected'"]
      .some(v => ivColType.includes(v));

    if (hasOldIvCols || hasOldIvStatuses) {
      // توسيع مؤقت للـ ENUM ليشمل القديم والجديد معاً
      await conn.query(`ALTER TABLE issue_vouchers MODIFY COLUMN status ENUM('draft','pending','completed','cancelled','issued','in_transit','received','rejected','settled') NOT NULL DEFAULT 'draft'`);

      // نقل بيانات من أكّد/رفض من الأعمدة القديمة إلى أعمدة التأكيد الجديدة
      if (await columnExists(conn, 'issue_vouchers', 'settled_by')) {
        await conn.query(
          `UPDATE issue_vouchers
           SET confirmed_by = COALESCE(confirmed_by, settled_by),
               confirmed_at = COALESCE(confirmed_at, settled_at)
           WHERE settled_by IS NOT NULL`
        );
      }
      if (await columnExists(conn, 'issue_vouchers', 'rejected_by')) {
        await conn.query(
          `UPDATE issue_vouchers
           SET confirmed_by = COALESCE(confirmed_by, rejected_by),
               confirmed_at = COALESCE(confirmed_at, rejected_at)
           WHERE rejected_by IS NOT NULL`
        );
      }

      // تحويل الحالات القديمة: issued/in_transit → pending، received/settled → completed، rejected → cancelled
      await conn.query(`UPDATE issue_vouchers SET status='pending' WHERE status IN ('issued','in_transit')`);
      await conn.query(`UPDATE issue_vouchers SET status='completed' WHERE status IN ('received','settled')`);
      await conn.query(`UPDATE issue_vouchers SET status='cancelled' WHERE status='rejected'`);

      await conn.query(`ALTER TABLE issue_vouchers MODIFY COLUMN status ENUM('draft','pending','completed','cancelled') NOT NULL DEFAULT 'draft'`);
      console.log('تم تعديل حالات issue_vouchers إلى draft/pending/completed/cancelled');
    }

    // إزالة أعمدة القبول/الرفض القديمة إذا كانت موجودة
    const ivCols = ['settled_by', 'settled_at', 'rejected_by', 'rejected_at', 'rejection_reason'];
    for (const col of ivCols) {
      if (await columnExists(conn, 'issue_vouchers', col)) {
        await conn.query(`ALTER TABLE issue_vouchers DROP COLUMN ${col}`);
        console.log('تم إسقاط العمود:', col, 'من جدول issue_vouchers');
      } else {
        console.log('العمود غير موجود (مُسقط مسبقاً):', col);
      }
    }

    await conn.commit();
    console.log('تم تطبيق ترحيل ميزة 1.14.1 بنجاح على قاعدة:', database);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('فشل ترحيل ميزة 1.14.1:', err.message);
  process.exit(1);
});
