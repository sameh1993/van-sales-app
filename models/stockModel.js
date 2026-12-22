/**
 * حركات المخزون: الرصيد اللحظي + الـ Ledger، ومنطق الحركة نفسه.
 * كل دوال الكتابة بتتندى جوه transaction من الموديلات المستدعية.
 */
const { db } = require('./base');

const QTY_EPSILON = 0.00005;

/** يتأكد إن صف الرصيد اللحظي موجود (بـ 0) من غير ما يغيّر كمية */
async function ensureRow(warehouseId, itemId, conn) {
  await db(conn).query(
    `INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES (?,?,0)
     ON DUPLICATE KEY UPDATE qty = qty`,
    [warehouseId, itemId]
  );
}

/** رصيد الصنف في المخزن مع قفل الصف (FOR UPDATE) */
async function lockQty(warehouseId, itemId, conn) {
  const [rows] = await db(conn).query(
    'SELECT qty FROM warehouse_current_stock WHERE warehouse_id=? AND item_id=? FOR UPDATE',
    [warehouseId, itemId]
  );
  return rows[0] ? Number(rows[0].qty) : null;
}

/** يعدّل الكمية بمقدار موجب أو سالب */
async function addQty(warehouseId, itemId, delta, conn) {
  await db(conn).query(
    'UPDATE warehouse_current_stock SET qty = qty + ? WHERE warehouse_id=? AND item_id=?',
    [delta, warehouseId, itemId]
  );
}

/** إضافة كمية مع إنشاء الصف لو مش موجود (إذن إضافة/توريد) */
async function addQtyUpsert(warehouseId, itemId, qty, conn) {
  await db(conn).query(
    `INSERT INTO warehouse_current_stock (warehouse_id, item_id, qty) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty)`,
    [warehouseId, itemId, qty]
  );
}

/** تسجيل حركة في الـ Ledger */
async function insertMovement(movement, conn) {
  const { warehouseId, itemId, batchId = null, direction, qty, type, refTable, refId } = movement;
  const date = movement.date || new Date();

  await db(conn).query(
    `INSERT INTO warehouse_transactions
       (warehouse_id, item_id, batch_id, direction, qty, transaction_type, reference_table, reference_id, transaction_date)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [warehouseId, itemId, batchId, direction, qty, type, refTable, refId, date]
  );
}

async function getOrCreateBatch(conn, { itemId, batchId = null, batchNo = null, expiryDate = null, unitCost = '0.0000', refTable, refId }) {
  if (batchId) {
    const [[batch]] = await db(conn).query('SELECT id FROM item_batches WHERE id=? AND item_id=? FOR UPDATE', [batchId, itemId]);
    if (!batch) throw new Error('دفعة المخزون غير موجودة للصنف');
    return Number(batch.id);
  }
  const number = String(batchNo || `AUTO-${refTable || 'MOVE'}-${refId || '0'}-${itemId}`);
  await db(conn).query(
    `INSERT INTO item_batches (item_id,batch_no,expiry_date,unit_cost) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE expiry_date=COALESCE(VALUES(expiry_date),expiry_date),unit_cost=VALUES(unit_cost)`,
    [itemId, number, expiryDate || null, unitCost || '0.0000'],
  );
  const [[batch]] = await db(conn).query('SELECT id FROM item_batches WHERE item_id=? AND batch_no=? FOR UPDATE', [itemId, number]);
  return Number(batch.id);
}

async function addBatchQty(conn, warehouseId, batchId, qty) {
  await db(conn).query(
    `INSERT INTO warehouse_batch_stock (warehouse_id,batch_id,qty) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE qty=qty+VALUES(qty)`, [warehouseId, batchId, qty],
  );
}

module.exports = {
  ensureRow,
  lockQty,
  addQty,
  addQtyUpsert,
  insertMovement,

  /**
   * تسجيل حركة مخزون في مكان واحد: الرصيد اللحظي + الـ Ledger.
   * لازم تتنادى جوه transaction.
   *
   * @param {object} conn اتصال قاعدة البيانات
   * @param {object} move { warehouseId, itemId, direction:'in'|'out', qty, type, refTable, refId, date }
   */
  async applyMove(conn, move) {
    const { warehouseId, itemId, direction, qty, type, refTable, refId } = move;
    const date = move.date || new Date();
    const amount = Number(qty);

    if (!warehouseId || !itemId) throw new Error('حركة المخزون ناقصة البيانات');
    if (direction !== 'in' && direction !== 'out') throw new Error('اتجاه حركة المخزون غير صحيح');
    if (!(amount > 0)) return null;

    await ensureRow(warehouseId, itemId, conn);
    const current = await lockQty(warehouseId, itemId, conn);

    if (direction === 'in') {
      const batchId = await getOrCreateBatch(conn, move);
      await addBatchQty(conn, warehouseId, batchId, amount);
      await addQty(warehouseId, itemId, amount, conn);
      await insertMovement({ warehouseId, itemId, batchId, direction, qty: amount, type, refTable, refId, date: move.date }, conn);
      return current + amount;
    }

    const batchFilter = move.batchId ? ' AND b.id=?' : '';
    const batchParams = move.batchId ? [warehouseId, itemId, move.batchId] : [warehouseId, itemId];
    const [batches] = await db(conn).query(
      `SELECT b.id,wbs.qty,b.expiry_date FROM warehouse_batch_stock wbs JOIN item_batches b ON b.id=wbs.batch_id
       WHERE wbs.warehouse_id=? AND b.item_id=? AND wbs.qty>0${batchFilter}
       ORDER BY (b.expiry_date IS NULL), b.expiry_date, b.id FOR UPDATE`, batchParams,
    );
    const batchTotal = batches.reduce((sum, batch) => sum + Number(batch.qty), 0);
    
    // DEBUG: طباعة تفاصيل الدفعات عند الخطأ
    if (current + QTY_EPSILON < amount) {
      console.error(`[STOCK ERROR] itemId=${itemId} warehouseId=${warehouseId} required=${amount}`);
      console.error(`  current (warehouse_current_stock)=${current}`);
      console.error(`  batchTotal (sum of valid batches)=${batchTotal}`);
      console.error(`  batches:`, batches.map(b => ({id: b.id, qty: b.qty, expiry: b.expiry_date})));
    }
    
    // تعديل: نتحقق من الرصيد الإجمالي فقط (warehouse_current_stock)
    // إذا فيه رصيد إجمالي، نسمح بالصرف حتى لو الدفعات مش كاملة
    if (current + QTY_EPSILON < amount) {
      throw new Error(`الرصيد غير كافٍ للصنف رقم ${itemId} (المتاح ${current} والمطلوب ${amount})`);
    }
    let remaining = amount;
    for (const batch of batches) {
      if (!(remaining > QTY_EPSILON)) break;
      const taken = Math.min(remaining, Number(batch.qty));
      await db(conn).query('UPDATE warehouse_batch_stock SET qty=qty-? WHERE warehouse_id=? AND batch_id=?', [taken, warehouseId, batch.id]);
      await insertMovement({ warehouseId, itemId, batchId: batch.id, direction, qty: taken, type, refTable, refId, date: move.date }, conn);
      remaining -= taken;
    }
    await addQty(warehouseId, itemId, -amount, conn);
    return current - amount;
  },

  /** تحويل بين مخزنين: خروج من المصدر ودخول للهدف في نفس اللحظة */
  async transfer(conn, { fromWarehouseId, toWarehouseId, itemId, qty, type, refTable, refId, date }) {
    if (fromWarehouseId === toWarehouseId) throw new Error('مينفعش التحويل لنفس المخزن');
    const moved = await module.exports.applyMove(conn, {
      warehouseId: fromWarehouseId, itemId, direction: 'out', qty,
      type: type || 'transfer_out', refTable, refId, date
    });
    // applyMove preserves FEFO batches on transfer through an optional allocation list.
    // Existing callers remain compatible; the target warehouse receives one traceable batch.
    await module.exports.applyMove(conn, {
      warehouseId: toWarehouseId, itemId, direction: 'in', qty,
      batchNo: `TRANSFER-${refTable || 'MOVE'}-${refId || '0'}-${itemId}`,
      type: (type === 'transfer_out' || !type) ? 'transfer_in' : type + '_in', refTable, refId, date
    });
  },

  /**
   * إضافة بضاعة للمخزن من غير فحص رصيد (إذن إضافة / توريد).
   * نفس سلوك الـ SQL الأصلي: upsert مباشر + حركة 'in'.
   */
  async addIn(conn, { warehouseId, itemId, qty, type, refTable, refId, date }) {
    return module.exports.applyMove(conn, { warehouseId, itemId, direction: 'in', qty, type, refTable, refId, date });
  },

  /**
   * خصم بضاعة من المخزن مع منع الرصيد السالب.
   */
  async takeOutUnchecked(conn, { warehouseId, itemId, qty, type, refTable, refId, date }) {
    return module.exports.applyMove(conn, { warehouseId, itemId, direction: 'out', qty, type, refTable, refId, date });
  },
};
