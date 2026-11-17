/**
 * إذن الإضافة: تسجيل التوريد + زيادة المخزون + الالتزام على المورد (لو آجل).
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const receiptVoucherModel = require('../models/receiptVoucherModel');
const supplierModel = require('../models/supplierModel');
const stock = require('./stockService');
const money = require('./money');

/** يحوّل قيم الفورم لمصفوفات (الفورم ممكن يبعت قيمة واحدة) */
function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

/** رقم الإذن بنفس الطريقة القديمة: آخر رقم في السنة + 1 */
async function nextVoucherNo(year, conn) {
  const last = await receiptVoucherModel.lastVoucherNo(year, conn);
  const next = last ? parseInt(last.split('-').pop(), 10) + 1 : 1;
  return `REC-${year}-${String(next).padStart(6, '0')}`;
}

async function create({ warehouseId, supplierId, supplierInvoiceNo, paymentType, userId, lines }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const year = new Date().getFullYear();
    const voucherNo = await nextVoucherNo(year, conn);
    const voucherId = await receiptVoucherModel.insert(
      { voucherNo, warehouseId, supplierId, supplierInvoiceNo, paymentType, userId },
      conn
    );

    let totalCost = '0';
    for (const line of lines) {
      if (!line.itemId || !line.qty) continue;

      await receiptVoucherModel.insertItem(
        { voucherId, itemId: line.itemId, qty: line.qty, unitCost: line.unitCost },
        conn
      );

      await stock.addIn(conn, {
        warehouseId, itemId: line.itemId, qty: line.qty,
        type: 'receipt', refTable: 'receipt_vouchers', refId: voucherId,
        date: new Date(),
      });

      totalCost = money.add(totalCost, money.mul(line.qty, line.unitCost || 0));
    }

    // الآجل فقط بيزوّد رصيد المورد — النقدي مدفوع فوراً
    if (paymentType === 'credit') {
      await supplierModel.addBalance(supplierId, totalCost, conn);
    }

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

  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || !qtys[i]) continue;
    lines.push({ itemId: ids[i], qty: qtys[i], unitCost: costs[i] });
  }
  return lines;
}

module.exports = { create, linesFromBody };
