/**
 * الفواتير (بيع من مخزن المندوب للعميل).
 */
const { db } = require('./base');

async function listToday(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name as customer_name, p.name as promotion_name, v.visit_no
     FROM invoices inv
     JOIN customers c ON c.id=inv.customer_id
     LEFT JOIN promotions p ON p.id=inv.promotion_id
     LEFT JOIN visits v ON v.id=inv.visit_id
     WHERE inv.rep_id=? AND inv.invoice_date=CURDATE() ORDER BY inv.id DESC`,
    [repId]
  );
  return rows;
}

/** مخزن وخزنة المندوب اللي الفاتورة بتتسجل منهما */
async function repAssets(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT r.warehouse_id, t.id AS treasury_id
     FROM reps r LEFT JOIN treasuries t ON t.rep_id=r.id WHERE r.id=?`,
    [repId]
  );
  return rows[0] || null;
}

/** أصناف مخزن المندوب المتاحة للبيع (شاشة الفاتورة) */
async function custodyForSale(warehouseId, conn) {
  const [rows] = await db(conn).query(
    `SELECT wcs.item_id, wcs.qty, i.name, i.unit, i.sale_price
     FROM warehouse_current_stock wcs JOIN items i ON i.id=wcs.item_id
     WHERE wcs.warehouse_id=? AND wcs.qty>0 AND i.is_active=1 ORDER BY i.name`,
    [warehouseId]
  );
  return rows;
}

/** أصناف الفاتورة (id + name) للتأكد إنها موجودة ومفعلة */
async function findActiveItems(itemIds, conn) {
  if (!itemIds.length) return [];
  const [rows] = await db(conn).query(
    'SELECT id, name FROM items WHERE id IN (?) AND is_active=1', [itemIds]
  );
  return rows;
}

/** تاريخ اليوم من الدورة نفسها (مش ساعة السيرفر) */
async function currentDate(conn) {
  const [rows] = await db(conn).query('SELECT CURDATE() AS d');
  return rows[0].d;
}

async function insert(invoice, conn) {
  const {
    invoiceNo, repId, customerId, visitId, warehouseId, treasuryId,
    paymentType, subtotal, promotionId, discountTotal, grandTotal, userId,
  } = invoice;

  const [result] = await db(conn).query(
    `INSERT INTO invoices
       (invoice_no, rep_id, customer_id, visit_id, warehouse_id, treasury_id, payment_type,
        subtotal, promotion_id, discount_total, tax_total, grand_total, invoice_date, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,'0.0000',?,CURDATE(),?)`,
    [
      invoiceNo, repId, customerId, visitId || null, warehouseId, treasuryId,
      paymentType, subtotal, promotionId, discountTotal, grandTotal, userId,
    ]
  );
  return result.insertId;
}

async function insertItem(line, conn) {
  const { invoiceId, itemId, qty, unitPrice, discount, lineTotal, promotionId } = line;
  await db(conn).query(
    `INSERT INTO invoice_items
       (invoice_id, item_id, qty, unit_price, discount, line_total, promotion_id, is_bonus)
     VALUES (?,?,?,?,?,?,?,0)`,
    [invoiceId, itemId, qty, unitPrice, discount, lineTotal, promotionId]
  );
}

/** سطر كمية مجانية من عرض (سعر صفر وبدون خصم) */
async function insertBonusItem(line, conn) {
  const { invoiceId, itemId, qty, promotionId } = line;
  await db(conn).query(
    `INSERT INTO invoice_items
       (invoice_id, item_id, qty, unit_price, discount, line_total, promotion_id, is_bonus)
     VALUES (?,?,?,?,0,0,?,1)`,
    [invoiceId, itemId, qty, '0.0000', promotionId]
  );
}

/** فواتير المندوب النشطة (اختيار الفاتورة الأصلية عند المرتجع) */
async function listActiveForRep(repId, conn) {
  const [rows] = await db(conn).query(
    `SELECT inv.id, inv.invoice_no, inv.invoice_date, inv.grand_total, inv.payment_type,
            inv.visit_id, c.name AS customer_name
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     WHERE inv.rep_id = ? AND inv.status = 'active'
     ORDER BY inv.id DESC LIMIT 200`,
    [repId]
  );
  return rows;
}

/** فاتورة للتحقق منها عند عمل مرتجع (مع بيانات مخزن وخزنة المندوب) */
async function findForReturn(id, conn, forUpdate = true) {
  const [rows] = await db(conn).query(
    `SELECT inv.*, c.name AS customer_name,
            r.warehouse_id AS rep_warehouse_id, t.id AS rep_treasury_id
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     JOIN reps r ON r.id = inv.rep_id
     LEFT JOIN treasuries t ON t.rep_id = r.id
     WHERE inv.id = ?${forUpdate ? ' FOR UPDATE' : ''}`,
    [id]
  );
  return rows[0] || null;
}

/**
 * سطور الفاتورة مع الكمية اللي اترجعت قبل كده لكل سطر.
 * الربط بـ invoice_item_id مش item_id عشان لو نفس الصنف متكرر
 * (سطر مدفوع + سطر بونص) مايتخلطوش.
 */
async function itemsWithReturned(invoiceId, conn) {
  const [rows] = await db(conn).query(
    `SELECT ii.id, ii.item_id, ii.qty, ii.unit_price, ii.discount, ii.line_total, ii.is_bonus,
            i.name, i.unit,
            COALESCE((
              SELECT SUM(iri.qty)
              FROM invoice_return_items iri
              JOIN invoice_returns ir ON ir.id = iri.invoice_return_id
              WHERE iri.invoice_item_id = ii.id AND ir.status = 'active'
            ), 0) AS returned_qty
     FROM invoice_items ii
     JOIN items i ON i.id = ii.item_id
     WHERE ii.invoice_id = ?
     ORDER BY ii.id`,
    [invoiceId]
  );
  return rows;
}

module.exports = {
  listToday,
  repAssets,
  custodyForSale,
  findActiveItems,
  currentDate,
  insert,
  insertItem,
  insertBonusItem,
  listActiveForRep,
  findForReturn,
  itemsWithReturned,
};
