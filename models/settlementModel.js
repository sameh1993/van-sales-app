const { db } = require('./base');

const Settlement = {
  // Create new settlement record (or get existing pending one)
  async createOrGet(repId, settlementDate) {
    // Try to find existing pending settlement for this rep and date
    const [existing] = await db()
      .query(
        'SELECT * FROM settlements WHERE rep_id = ? AND settlement_date = ? AND status = ?',
        [repId, settlementDate, 'pending']
      );

    if (existing.length > 0) {
      return { ...existing[0], message: 'Existing pending settlement found' };
    }

    // Create new settlement record
    const [result] = await db()
      .query(
        'INSERT INTO settlements (rep_id, settlement_date, total_sales, total_expenses, net_balance, cash_amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
        [repId, settlementDate, 0, 0, 0, 0, 'pending']
      );

    return { id: result.insertId };
  },

  // Get open settlement for a rep
  async getOpen(repId) {
    const [rows] = await db()
      .query(
        'SELECT * FROM settlements WHERE rep_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1',
        [repId, 'pending']
      );
    return rows[0];
  },

  // Get settlement by ID
  async getById(id) {
    const [rows] = await db()
      .query('SELECT * FROM settlements WHERE id = ?', [id]);
    return rows[0];
  },

  // Update settlement status
  async updateStatus(id, status, notes) {
    const [result] = await db()
      .query(
        'UPDATE settlements SET status = ?, notes = ?, created_at = NOW() WHERE id = ? AND status = ?',
        [status, notes, id, 'pending']
      );
    return result.affectedRows > 0;
  },

  // Update settlement totals
  async updateTotals(id, totalSales, totalExpenses, cashAmount) {
    const netBalance = totalSales - totalExpenses;
    const [result] = await db()
      .query(
        'UPDATE settlements SET total_sales = ?, total_expenses = ?, net_balance = ?, cash_amount = ?, created_at = NOW() WHERE id = ?',
        [totalSales, totalExpenses, netBalance, cashAmount, id]
      );
    return result.affectedRows > 0;
  },

  // List settlements (alias for getPaginated with default filters)
  async list(repId = null, status = null) {
    return await this.getPaginated(repId, status);
  },

  // Get settlements with pagination and filtering
  async getPaginated(repId = null, status = null, startDate = null, endDate = null, page = 1, limit = 20) {
    let query = 'SELECT * FROM settlements WHERE 1=1';
    const params = [];

    if (repId) {
      query += ' AND rep_id = ?';
      params.push(repId);
    }

    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    if (startDate) {
      query += ' AND settlement_date >= ?';
      params.push(startDate);
    }

    if (endDate) {
      query += ' AND settlement_date <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY settlement_date DESC';

    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const [rows] = await db().query(query, params);

    const [count] = await db().query(
      'SELECT COUNT(*) as total FROM settlements WHERE 1=1',
      params.slice(0, -2) // Remove limit and offset params
    );

    return { rows, total: count[0].total };
  }
};

module.exports = Settlement;