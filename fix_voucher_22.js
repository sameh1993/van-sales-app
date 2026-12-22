const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    console.log('=== بدء إصلاح مخطط issue_vouchers ===');

    // 1. تحديث عمود status ليشمل القيم الجديدة (draft, pending, completed, cancelled) مع الاحتفاظ بالقيم القديمة للتوافق
    await conn.query(
      `ALTER TABLE issue_vouchers MODIFY COLUMN status ENUM('draft','pending','completed','cancelled','issued','in_transit','received','rejected','settled') NOT NULL DEFAULT 'draft'`
    );
    console.log('✓ تم تحديث عمود status');

    // 2. إضافة عمود confirmed_by إذا غير موجود
    const [cols] = await conn.query("SHOW COLUMNS FROM issue_vouchers WHERE Field = 'confirmed_by'");
    if (cols.length === 0) {
      await conn.query(`ALTER TABLE issue_vouchers ADD COLUMN confirmed_by INT UNSIGNED NULL AFTER issued_at`);
      console.log('✓ تم إضافة عمود confirmed_by');
    } else {
      console.log('✓ عمود confirmed_by موجود مسبقاً');
    }

    // 3. إضافة عمود confirmed_at إذا غير موجود
    const [cols2] = await conn.query("SHOW COLUMNS FROM issue_vouchers WHERE Field = 'confirmed_at'");
    if (cols2.length === 0) {
      await conn.query(`ALTER TABLE issue_vouchers ADD COLUMN confirmed_at DATETIME NULL AFTER confirmed_by`);
      console.log('✓ تم إضافة عمود confirmed_at');
    } else {
      console.log('✓ عمود confirmed_at موجود مسبقاً');
    }

    // 4. تحديث إذن الصرف #22 إلى حالة pending (لأنه تم اعتماده بالفعل من قبل وليس في draft)
    // نتحقق أولاً من الحالة الحالية
    const [voucher] = await conn.query(`SELECT id, voucher_no, status FROM issue_vouchers WHERE id = 22`);
    console.log('الحالة الحالية للإذن #22:', voucher[0].status);

    if (voucher[0].status === '' || voucher[0].status === 'draft') {
      await conn.query(`UPDATE issue_vouchers SET status = 'pending' WHERE id = 22`);
      console.log('✓ تم تحديث إذن الصرف #22 إلى حالة pending');
    } else {
      console.log('الحالة الحالية ليست draft، لا حاجة للتغيير');
    }

    // 5. التحقق من النتيجة
    const [result] = await conn.query(`SELECT id, voucher_no, status, rep_id, to_warehouse_id FROM issue_vouchers WHERE id = 22`);
    console.log('=== النتيجة النهائية للإذن #22 ===');
    console.table(result);

  } finally {
    conn.release();
    await pool.end();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
