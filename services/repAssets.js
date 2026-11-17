/**
 * إنشاء مخزن وخزنة المندوب تلقائياً.
 * كل الدوال دي بتتتنادى جوه transaction من الـ services اللي فوقها.
 */
const repAssetModel = require('../models/repAssetModel');
const treasuryModel = require('../models/treasuryModel');
const warehouseModel = require('../models/warehouseModel');

async function createRepWarehouse(conn, { repName, repCode }) {
  const code = repCode || `REP-${Date.now().toString().slice(-6)}`;
  return repAssetModel.createWarehouse({ name: repName, code }, conn);
}

async function createRepTreasury(conn, { repId, repName, repCode }) {
  const code = repCode || `TR-${repId}`;
  return repAssetModel.createTreasury({ name: repName, code, repId }, conn);
}

/** إنشاء مخزن وخزنة لمندوب موجود بالفعل (للترحيل أو الإصلاح) */
async function ensureRepAssets(conn, repId) {
  const rep = await repAssetModel.findRepWithUser(repId, conn);
  if (!rep) throw new Error('المندوب غير موجود');

  let warehouseId = rep.warehouse_id;
  const warehouse = warehouseId ? await warehouseModel.findById(warehouseId, conn) : null;
  if (!warehouse || warehouse.type !== 'rep') {
    warehouseId = await createRepWarehouse(conn, { repName: rep.name, repCode: `REP-${repId}` });
    await repAssetModel.updateRepWarehouse(repId, warehouseId, conn);
  }

  const treasury = await repAssetModel.findTreasuryByRep(repId, conn);
  let treasuryId = treasury && treasury.id;
  if (!treasuryId) {
    treasuryId = await createRepTreasury(conn, { repId, repName: rep.name, repCode: `TR-${repId}` });
  }

  return { warehouseId, treasuryId };
}

/** جلب الخزنة الرئيسية (لازم تكون موجودة) */
async function getMainTreasury(conn) {
  const row = await treasuryModel.findMain(conn);
  if (!row) throw new Error('الخزنة الرئيسية غير موجودة');
  return row;
}

/** جلب المخزن الرئيسي (لازم يكون موجود) */
async function getMainWarehouse(conn) {
  const row = await warehouseModel.findMain(conn);
  if (!row) throw new Error('المخزن الرئيسي غير موجود');
  return row;
}

module.exports = { createRepWarehouse, createRepTreasury, ensureRepAssets, getMainTreasury, getMainWarehouse };
