/**
 * أذون الإضافة (توريد من مورد للمخزن) — الاستعلامات ومنطق الإنشاء.
 * أرقام الإذن تُولد من document_sequences داخل نفس المعاملة.
 */
const { db } = require('./base');
const pool = require('../config/db');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const supplierModel = require('./supplierModel');
const stockModel = require('./stockModel');
const itemModel = require('./itemModel');
const money = require('../lib/money');
const accountingModel = require('./accountingModel');
const treasuryModel = require('./treasuryModel');

const LIST_SQL = `SELECT rv.*, s.name as supplier_name, w.name as warehouse_name
  FROM receipt_vouchers rv
  JOIN suppliers s ON s.id=rv.supplier_id
  JOIN warehouses w ON w.id=rv.warehouse_id`;

async function list(conn) {
  const [rows] = await db(conn).query(`${LIST_SQL} ORDER BY rv.id DESC`);
  return rows;
}

/** آخر رقم إذن في نفس السنة (لتوليد الرقم اللي بعده) — جوه transaction */
async function lastVoucherNo(year, conn) {
  const [rows] = await db(conn).query(
    'SELECT voucher_no FROM receipt_vouchers WHERE voucher_no LIKE ? ORDER BY id DESC LIMIT 1',
    [`REC-${year}-%`]
  );
  return rows[0] ? rows[0].voucher_no : null;
}

async function insert(voucher, conn) {
  const { voucherNo, warehouseId, supplierId, supplierInvoiceNo, paymentType, userId, clientUuid } = voucher;
  if (clientUuid && !UUID_RE.test(String(clientUuid))) throw new Error('معرّف طلب الإذن غير صالح');
  const [result] = await db(conn).query(
    `INSERT INTO receipt_vouchers (voucher_no, warehouse_id, supplier_id, supplier_invoice_no, payment_type, client_uuid, voucher_date, created_by)
     VALUES (?,?,?,?,?,?,CURDATE(),?)`,
    [voucherNo, warehouseId, supplierId, supplierInvoiceNo || null, paymentType, clientUuid || null, userId]
  );
  return result.insertId;
}

async function findByClientUuid(clientUuid, conn) {
  if (!clientUuid) return null;
  const [rows] = await db(conn).query(
    'SELECT id, voucher_no, status FROM receipt_vouchers WHERE client_uuid=? LIMIT 1', [clientUuid]
  );
  return rows[0] || null;
}

async function insertItem(line, conn) {
  const { voucherId, itemId, qty, unitCost, batchNo = null, expiryDate = null } = line;
  await db(conn).query(
    'INSERT INTO receipt_voucher_items (receipt_voucher_id, item_id, qty, unit_cost, batch_no, expiry_date) VALUES (?,?,?,?,?,?)',
    [voucherId, itemId, qty, unitCost, batchNo || null, expiryDate || null]
  );
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** رقم الإذن بنفس الطريقة القديمة: آخر رقم في السنة + 1 */
async function nextVoucherNo(year, conn) {
  const last = await lastVoucherNo(year, conn);
  const next = last ? parseInt(last.split('-').pop(), 10) + 1 : 1;
  return `REC-${year}-${String(next).padStart(6, '0')}`;
}

async function create({ warehouseId, supplierId, supplierInvoiceNo, paymentType, userId, lines }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const documentSequenceModel = require('./documentSequenceModel');
    const voucherNo = await documentSequenceModel.nextNumber(conn, 'REC');
    const voucherId = await insert(
      { voucherNo, warehouseId, supplierId, supplierInvoiceNo, paymentType, userId },
      conn
    );

    let totalCost = '0';
    for (const line of lines) {
      if (!line.itemId || !line.qty) continue;

      const item = await itemModel.findById(line.itemId, conn);
      if (!item || !Number(item.is_active)) throw new Error('الصنف غير موجود أو متوقف');
      const unitsPerPackage = Number(item.units_per_package || 1);
      if (!(unitsPerPackage > 0)) throw new Error(`معامل تحويل الصنف ${item.name} غير صحيح`);
      const packageQty = Number(line.qty);
      const packageCost = Number(line.unitCost);
      if (!(packageQty > 0) || !(packageCost >= 0)) throw new Error('كمية أو تكلفة الشراء غير صحيحة');
      const baseQty = money.mul(packageQty, unitsPerPackage);
      const baseUnitCost = money.round(money.div(packageCost, unitsPerPackage), 4);

      await insertItem(
        { voucherId, itemId: line.itemId, qty: baseQty, unitCost: baseUnitCost, batchNo: line.batchNo, expiryDate: line.expiryDate },
        conn
      );

      await stockModel.addIn(conn, {
        warehouseId, itemId: line.itemId, qty: baseQty,
        type: 'receipt', refTable: 'receipt_vouchers', refId: voucherId,
        date: new Date(), batchNo: line.batchNo, expiryDate: line.expiryDate, unitCost: baseUnitCost,
      });

      // متوسط التكلفة المتحرك بعد دخول الكمية (FR-026)
      await itemModel.applyInboundCost(conn, {
        itemId: line.itemId,
        qty: baseQty,
        unitCost: baseUnitCost,
      });

      totalCost = money.add(totalCost, money.mul(baseQty, baseUnitCost));
    }

    // الآجل فقط بيزوّد رصيد المورد — النقدي مدفوع فوراً
    if (paymentType === 'credit') {
      await supplierModel.addBalance(supplierId, totalCost, conn);
    } else if (money.gt(totalCost, '0')) {
      const mainTreasury = await treasuryModel.findMain(conn);
      if (!mainTreasury) throw new Error('الخزنة الرئيسية غير موجودة لسداد المشتريات النقدية');
      await treasuryModel.applyTransaction(conn, {
        fromTreasuryId: mainTreasury.id,
        amount: totalCost,
        type: 'purchase_cash',
        refTable: 'receipt_vouchers',
        refId: voucherId,
        description: `سداد شراء نقدي ${voucherNo}`,
        createdBy: userId,
      });
    }

    const [[warehouse]] = await db(conn).query('SELECT type FROM warehouses WHERE id=?', [warehouseId]);
    if (!warehouse) throw new Error('المخزن غير موجود');
    await accountingModel.postEntry(conn, {
      entryDate: new Date(),
      description: `إذن إضافة ${voucherNo}`,
      sourceType: 'receipt_voucher',
      sourceId: voucherId,
      eventType: 'purchase',
      createdBy: userId,
      lines: [
        { accountCode: warehouse.type === 'main' ? '1104' : '1105', debit: totalCost },
        paymentType === 'credit'
          ? { accountCode: '2101', credit: totalCost, partyType: 'supplier', partyId: supplierId }
          : { accountCode: '1101', credit: totalCost },
      ],
    });

    await conn.commit();
    return voucherNo;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** يجمع سطور الإذن من الـ body بتاع الفورم */
function linesFromBody(body) {
  const ids = toArray(body.item_id);
  const qtys = toArray(body.qty);
  const costs = toArray(body.unit_cost);
  const batchNos = toArray(body.batch_no);
  const expiryDates = toArray(body.expiry_date);

  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || !qtys[i]) continue;
    lines.push({ itemId: ids[i], qty: qtys[i], unitCost: costs[i], batchNo: batchNos[i], expiryDate: expiryDates[i] });
  }
  return lines;
}

module.exports = { list, lastVoucherNo, insert, insertItem, create, linesFromBody, findByClientUuid };
