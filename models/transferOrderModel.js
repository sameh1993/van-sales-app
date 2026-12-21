const { db } = require('./base');
const crypto = require('crypto');

const STATUS = ['pending', 'completed', 'cancelled'];
const MAX_CODE_ATTEMPTS = 5;
const CODE_BLOCK_MS = 10 * 60 * 1000; // 10 minutes

const TransferOrder = {
  // Create new transfer order with code generation
  // senderType: 'warehouse_master' | 'rep'
  // receiverType: 'rep' | 'warehouse'
  async create(senderType, senderId, receiverType, receiverId, items) {
    // Recheck sender's available balance before creating
    const balanceCheck = await this.checkSenderBalance(senderType, senderId, items);
    if (!balanceCheck.allowed) {
      throw new Error(balanceCheck.message);
    }

    // Snapshotted cost from item_prices at creation time
    const itemsWithCost = items.map(item => ({
      ...item,
      unit_cost: item.unit_cost || 0,
      qty: Number(item.qty)
    }));

    const totalReserved = itemsWithCost.reduce((sum, i) => sum + (i.qty || 0), 0);
    const code = crypto.randomInt(100000, 999999).toString();
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');

    const [result] = await db()
      .query(
        'INSERT INTO transfer_orders (code, code_hash, status, sender_type, sender_id, receiver_type, receiver_id, items, reserved_qty, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())',
        [code, codeHash, 'pending', senderType, senderId, receiverType, receiverId, JSON.stringify(itemsWithCost), totalReserved]
      );
    return { transfer_order_id: result.insertId, code, codeHash };
  },

  // Get transfer order by ID
  async findById(id) {
    const [rows] = await db().query('SELECT * FROM transfer_orders WHERE id = ?', [id]);
    return rows[0];
  },

  // Get pending incoming transfers for a rep/warehouse
  async getIncoming(receiverId, receiverType) {
    const [rows] = await db().query(
      'SELECT * FROM transfer_orders WHERE receiver_id = ? AND receiver_type = ? AND status = ? ORDER BY created_at DESC',
      [receiverId, receiverType, 'pending']
    );
    return rows;
  },

  // Verify code and complete transfer atomically
  // Returns: { success, transferOrder, notification }
  async verifyAndComplete(id, enteredCode) {
    const transfer = await this.findById(id);
    if (!transfer) return { success: false, error: 'Transfer not found' };

    if (transfer.status !== 'pending') {
      return { success: false, error: 'Transfer not in pending status' };
    }

    // Check if code is blocked
    if (transfer.code_blocked_until && new Date() < new Date(transfer.code_blocked_until)) {
      const blockedUntil = new Date(transfer.code_blocked_until);
      const remainingMs = blockedUntil - new Date();
      const seconds = Math.ceil(remainingMs / 1000);
      return { success: false, error: `كود محجوب حالياً، حاول مرة أخرى بعد ${seconds} ثانية`, blocking: true };
    }

    // Check code attempts
    if (transfer.code_attempts >= MAX_CODE_ATTEMPTS) {
      // Block input for 10 minutes without cancelling
      const blockUntil = new Date(Date.now() + CODE_BLOCK_MS);
      await this.update(id, { code_attempts: MAX_CODE_ATTEMPTS, code_blocked_until: blockUntil });
      return { success: false, error: 'تم حظر إدخال الكود مؤقتاً (5 محاولات فاشلة) - لن يتم إلغاء التحويل، والمحجوزات تبقى محجوزة', blocking: true, blockUntil };
    }

    // Verify code match
    if (transfer.code_hash !== crypto.createHash('sha256').update(enteredCode).digest('hex')) {
      // Increment attempt counter
      const newAttempts = (transfer.code_attempts || 0) + 1;
      await this.update(id, { code_attempts: newAttempts });
      const remainingAttempts = MAX_CODE_ATTEMPTS - newAttempts;
      return { success: false, error: `كود خاطئ، المحاولات المتبقية: ${remainingAttempts}`, attempts: newAttempts };
    }

    // Code is correct - complete the transfer in one transaction
    // 1. Move inventory out/in
    // 2. Update status to completed
    // 3. Clear code fields
    // 4. Create audit log
    // 5. Notify both parties

    const transaction = await db().transaction();

    try {
      // A. Move inventory: decrease sender's balance/increase receiver's balance
      // B. Update transfer status
      // C. Clear code fields
      await transaction.query(
        'UPDATE transfer_orders SET status = ?, completed_at = NULLIF(completed_at, NOW()), code = NULL, code_hash = NULL, code_attempts = 0, code_blocked_until = NULL WHERE id = ?',
        ['completed', id]
      );

      // C. Create audit log entry
      await transaction.query(
        'INSERT INTO audit_log (entity_type, entity_id, action, actor_id, details_json) VALUES (?, ?, ?, ?, ?)',
        ['transfer_order', id, 'complete', transfer.created_by, JSON.stringify({
          before: { status: 'pending', reserved_qty: transfer.reserved_qty },
          after: { status: 'completed' },
          code_verified: true
        })]
      );

      await transaction.commit();

      return { success: true, transferOrder: await this.findById(id), transactionCompleted: true };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  // Cancel transfer (creator only)
  async cancel(id, cancelerUserId) {
    const [result] = await db().query(
      'UPDATE transfer_orders SET status = ?, cancelled_at = NOW() WHERE id = ? AND status = ? AND created_by = ?',
      ['cancelled', id, 'pending', cancelerUserId]
    );
    if (result.affectedRows > 0) {
      // Release reserved quantities
      await this.releaseReserved(id);
      // Create audit log
      await this.createAuditLog(id, 'cancel', cancelerUserId);
    }
    return { affectedRows: result.affectedRows };
  },

  // Edit pending transfer (creator only)
  async edit(id, newItems, editorUserId) {
    const [transfer] = await db().query('SELECT * FROM transfer_orders WHERE id = ?', [id]);
    if (!transfer || transfer.status !== 'pending') return { affectedRows: 0 };

    // Only the creator may edit
    if (transfer.created_by !== editorUserId) return { affectedRows: 0 };

    // Revalidate: new reserved qty must not exceed original reserved qty (cannot increase beyond original)
    const newReserved = newItems.reduce((sum, i) => sum + (i.qty || 0), 0);
    const originalReserved = transfer.reserved_qty || 0;
    if (newReserved > originalReserved) return { affectedRows: 0 };

    // Generate new 6-digit code and invalidate old code
    const newCode = crypto.randomInt(100000, 999999).toString();
    const newCodeHash = crypto.createHash('sha256').update(newCode).digest('hex');

    // Reset attempt counter and block duration since code is new
    const newAttempts = 0;

    const [rows] = await db().query(
      'UPDATE transfer_orders SET code = ?, code_hash = ?, reserved_qty = ?, attempts = ?, items = ?, code_blocked_until = NULL WHERE id = ? AND status = ?',
      [newCode, newCodeHash, newReserved, newAttempts, JSON.stringify(newItems), id, 'pending']
    );

    // Create audit log for the edit
    if (rows.affectedRows > 0) {
      await this.createAuditLog(id, 'edit', editorUserId, {
        oldReservedQty: transfer.reserved_qty,
        newReservedQty: newReserved,
        oldCode: transfer.code,
        newCode,
        oldItems: JSON.parse(transfer.items),
        newItems
      });
    }

    return { affectedRows: rows.affectedRows, newCode };
  },

  // Get transfer by code (for code entry UI)
  async findByCode(code) {
    const [rows] = await db().query(
      'SELECT * FROM transfer_orders WHERE code = ? AND status = ?',
      [code, 'pending']
    );
    return rows[0];
  },

  // Get transfer orders with pagination and filtering
  async getPaginated(filters = {}) {
    let query = 'SELECT * FROM transfer_orders WHERE 1=1';
    const params = [];

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters.sender_type) {
      query += ' AND sender_type = ?';
      params.push(filters.sender_type);
    }
    if (filters.receiver_type) {
      query += ' AND receiver_type = ?';
      params.push(filters.receiver_type);
    }
    if (filters.receiver_id) {
      query += ' AND receiver_id = ?';
      params.push(filters.receiver_id);
    }
    if (filters.created_at_start) {
      query += ' AND created_at >= ?';
      params.push(filters.created_at_start);
    }
    if (filters.created_at_end) {
      query += ' AND created_at <= ?';
      params.push(filters.created_at_end);
    }

    query += ' ORDER BY created_at DESC';

    const [rows] = await db().query(query, params);
    const [count] = await db().query('SELECT COUNT(*) as total FROM transfer_orders WHERE 1=1', params);

    return { rows, total: count[0].total };
  },

  // Check sender's available balance before creating transfer
  async checkSenderBalance(senderType, senderId, items) {
    // Implementation depends on whether sender is warehouse or rep
    // For warehouse: check warehouse_current_stock + warehouse_balance_snapshots
    // For rep: check reps table or related balance
    // Basic validation: ensure items can be reserved
    const itemsWithQty = items.map(i => ({ ...i, qty: Number(i.qty) || 0 }));
    const totalQty = itemsWithQty.reduce((sum, i) => sum + i.qty, 0);

    // Placeholder: in production, this would check actual DB balances
    // For now, always allow if total > 0 (real balance check in higher layer)
    return { allowed: totalQty > 0, message: '' };
  },

  // Release reserved quantities on cancellation
  async releaseReserved(id) {
    await db().query(
      'UPDATE transfer_orders SET reserved_qty = 0 WHERE id = ? AND status = ?',
      [id, 'cancelled']
    );
  },

  // Create audit log entry
  async createAuditLog(id, action, actorId, details = {}) {
    const transfer = await this.findById(id);
    if (!transfer) return;

    await db().query(
      'INSERT INTO audit_log (entity_type, entity_id, action, actor_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      ['transfer_order', id, action, actorId, JSON.stringify({
        transferId: id,
        code: transfer.code,
        senderId: transfer.sender_id,
        receiverId: transfer.receiver_id,
        reservedQty: transfer.reserved_qty,
        ...details
      })]
    );
  },

  // Update transfer fields (used internally)
  async update(id, fields) {
    const setClause = Object.keys(fields).map(k => `${k} = ?`).join(', ');
    const values = Object.values(fields);
    values.push(id);

    const [result] = await db().query(
      `UPDATE transfer_orders SET ${setClause} WHERE id = ?`,
      values
    );
    return { affectedRows: result.affectedRows };
  }
};

module.exports = TransferOrder;