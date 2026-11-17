/**
 * إنشاء وتعديل المستخدمين.
 * لو الدور "مندوب" بيتعمل له مخزن وخزنة تلقائياً في نفس الـ transaction.
 */
const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');
const { createRepWarehouse, createRepTreasury } = require('./repAssets');

async function create({ name, phone, username, password, role, region }) {
  if (typeof password !== 'string' || password.trim().length < 6) {
    throw new Error('كلمة المرور مطلوبة ويجب ألا تقل عن 6 أحرف');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const hash = await bcrypt.hash(password, 10);
    const userId = await userModel.insert(
      { name, phone, username, passwordHash: hash, role },
      conn
    );

    if (role === 'rep') {
      const warehouseId = await createRepWarehouse(conn, { repName: name });
      const repId = await userModel.insertRep({ userId, warehouseId, region }, conn);
      await createRepTreasury(conn, {
        repId,
        repName: name,
        repCode: `TR-${repId}`,
      });
    }

    await conn.commit();
    return userId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function update(id, { name, phone, username, role, isActive }) {
  await userModel.update(id, { name, phone, username, role, isActive });
}

async function deactivate(id) {
  await userModel.deactivate(id);
}

module.exports = { create, update, deactivate };
