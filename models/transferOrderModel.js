const { db } = require('./base');

const STATUS = ['pending', 'completed', 'cancelled'];
const SENDER_TYPE = ['warehouse_master', 'rep'];
const RECEIVER_TYPE = ['rep', 'warehouse'];

const TransferOrder = {
  // Create new transfer order
  async create(senderType, senderId, receiverType, receiverId, items) {
    const [result] = await db()
      .query(
        'INSERT INTO transfer_orders (code, status, sender_type, sender_id, receiver_type, receiver_id, items, reserved_qty, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())',
        [String(Math.floor(100000 + Math.random() * 899999)), 'pending', senderType, senderId, receiverType, receiverId, JSON.stringify(items), items.reduce((s, i) => s + (i.qty || 0), 0)]
      );
    return { transfer_order_id: result.insertId };
  },

  // Get transfer order by ID
  async findById(id) {
    const [rows] = await db().query('SELECT * FROM transfer_orders WHERE id = ?', [id]);
    return rows[0];
  },

  // Get pending transfers for receiver
  async getIncoming(receiverId, receiverType) {
    const [rows] = await db().query(
      'SELECT * FROM transfer_orders WHERE receiver_id = ? AND receiver_type = ? AND status = ?',
      [receiverId, receiverType, 'pending']
    );
    return rows;
  },

  // Verify code and complete transfer
  async verifyAndComplete(id, code) {
    const [rows] = await db().query(
      'UPDATE transfer_orders SET status = ?, completed_at = NOW(), code = NULL WHERE id = ? AND code = ? AND status = ?',
      ['completed', id, code, 'pending']
    );
    return rows.affectedRows > 0;
  },

  // Cancel transfer
  async cancel(id) {
    const [rows] = await db().query(
      'UPDATE transfer_orders SET status = ?, cancelled_at = NOW() WHERE id = ? AND status = ?',
      ['cancelled', id, 'pending']
    );
    return rows.affectedRows > 0;
  },

  // Edit pending transfer (creator only)
  async edit(id, newItems, editorUserId) {
    // Verify transfer exists and is pending
    const [transfer] = await db().query('SELECT * FROM transfer_orders WHERE id = ?', [id]);
    if (!transfer || transfer.status !== 'pending') return { affectedRows: 0 };

    // Only the creator may edit
    if (transfer.sender_id != editorUserId) return { affectedRows: 0 };

    // Revalidate: reserved qty must not exceed original reserved quantity (cannot increase total beyond original)
    const newReserved = newItems.reduce((sum, i) => sum + (i.qty || 0), 0);
    const originalReserved = transfer.reserved_qty || 0;
    if (newReserved > originalReserved) return { affectedRows: 0 };

    // Generate new 6-digit code and invalidate old code (set code to NULL on old, store new code)
    // We'll update the code field to the new code; old entries checking this code will fail.
    const newCode = String(Math.floor(100000 + Math.random() * 899999));

    // Reset attempt counter and block duration since code is new
    const attempts = 0;

    const [rows] = await db().query(
      'UPDATE transfer_orders SET code = ?, reserved_qty = ?, attempts = ?, items = ? WHERE id = ? AND status = ?',
      [newCode, newReserved, attempts, JSON.stringify(newItems), id, 'pending']
    );
    return { affectedRows: rows.affectedRows, newCode };
  },

  // Get transfer by code
  async findByCode(code) {
    const [rows] = await db().query('SELECT * FROM transfer_orders WHERE code = ? AND status = ?', [code, 'pending']);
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
  }
};

module.exports = TransferOrder;

// Helper functions
function generateCode() {
  return String(Math.floor(100000 + Math.random() * 899999));
}

function getReservedQty(items) {
  return items.reduce((sum, item) => sum + (item.qty || 0), 0);
}

module.exports.STATUS = STATUS;
module.exports.SENDER_TYPE = SENDER_TYPE;
module.exports.RECEIVER_TYPE = RECEIVER_TYPE;