/**
 * المرتجعات المخزنية: تسجيل المرتجع + خصم الكمية من المخزن.
 * كل الخطوات في transaction واحدة.
 */
const pool = require('../config/db');
const returnVoucherModel = require('../models/returnVoucherModel');
const supplierModel = require('../models/supplierModel');
const itemModel = require('../models/itemModel');
const stock = require('./stockService');
const money = require('./money');
const documentSequenceModel = require('../models/documentSequenceModel');
const accountingModel = require('../models/accountingModel');
const warehouseModel = require('../models/warehouseModel');
const notificationService = require('../services/notificationService');

/** خريطة نوع المرتجع → disposition ونوع الحركة (زي السلوك الأصلي) */
const RETURN_TYPES = {
  expired: { disposition: 'written_off', transactionType: 'return_expired' },
  quality: { disposition: 'written_off', transactionType: 'return_quality' },
  production_defect: { disposition: 'returned_to_supplier', transactionType: 'return_defect' },
};

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}

async function create({ warehouseId, returnType, supplierId, notes, userId, lines }) {
  const type = RETURN_TYPES[returnType];
  if (!type) throw new Error('نوع المرتجع غير صحيح');
  if (type.disposition === 'returned_to_supplier' && !supplierId) {
    throw new Error('مورد مرتجع عيب الإنتاج مطلوب');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const voucherNo = await documentSequenceModel.nextNumber(conn, 'RTN');

    const voucherId = await returnVoucherModel.insert(
      {
        voucherNo, warehouseId, returnType,
        disposition: type.disposition,
        supplierId: type.disposition === 'returned_to_supplier' ? supplierId : null,
        userId, notes,
      },
      conn
    );

    let supplierCredit = '0';
    let returnValue = '0';
    for (const line of lines) {
      if (!line.itemId || !line.qty) continue;

      const item = await itemModel.findById(line.itemId, conn);
      if (!item || !Number(item.is_active)) throw new Error('الصنف غير موجود أو متوقف');
      const unitCost = money.isZero(item.avg_cost) ? item.purchase_price : item.avg_cost;

      await returnVoucherModel.insertItem(
        { voucherId, itemId: line.itemId, qty: line.qty, unitCost },
        conn
      );
      returnValue = money.add(returnValue, money.mul(line.qty, unitCost));

      await stock.applyMove(conn, {
        warehouseId, itemId: line.itemId, qty: line.qty,
        type: type.transactionType, refTable: 'return_vouchers', refId: voucherId,
        date: new Date(),
      });

      if (type.disposition === 'returned_to_supplier') {
        supplierCredit = money.add(supplierCredit, money.mul(line.qty, unitCost));
      }
    }

    if (type.disposition === 'returned_to_supplier') {
      await supplierModel.subtractBalance(supplierId, supplierCredit, conn);
    }

    if (money.gt(returnValue, '0')) {
      const warehouse = await warehouseModel.findById(warehouseId, conn);
      if (!warehouse) throw new Error('المخزن غير موجود');
      const inventoryAccount = warehouse.type === 'main' ? '1104' : '1105';
      const lines = type.disposition === 'returned_to_supplier'
        ? [
          { accountCode: '2101', debit: supplierCredit, partyType: 'supplier', partyId: supplierId },
          { accountCode: inventoryAccount, credit: returnValue },
        ]
        : [
          { accountCode: '5110', debit: returnValue },
          { accountCode: inventoryAccount, credit: returnValue },
        ];
      await accountingModel.postEntry(conn, {
        entryDate: new Date(),
        description: `مرتجع مخزني ${voucherNo}`,
        sourceType: 'return_voucher',
        sourceId: voucherId,
        eventType: 'return',
        createdBy: userId,
        lines,
      });
    }

    await conn.commit();

    // إرسال إشعار بإنشاء مرتجع فيoucher
    const recipientType = 'rep'; // Will be rep or warehouse based on configuration
    await notificationService.emitVoucherCreate(voucherId, recipientType, `مرتجع مخزني ${voucherNo}`, `تم إنشاء مرتجع مخزني برقم ${voucherNo}. عدد الأصناف: ${lines.length}. القيمة: ${returnValue}`);

    return voucherNo;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function linesFromBody(body) {
  const ids = toArray(body.item_id);
  const qtys = toArray(body.qty);

  const lines = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] || !qtys[i]) continue;
    lines.push({ itemId: ids[i], qty: qtys[i] });
  }
  return lines;
}

module.exports = { create, linesFromBody, RETURN_TYPES };
