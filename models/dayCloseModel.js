const { db } = require('./base');

const DayClose = {
  // Create new day close record (or get existing open one)
  async createOrGet(repId, date) {
    // Try to find existing open day close for this rep and date
    const [existing] = await db()
      .query(
        'SELECT * FROM day_closes WHERE rep_id = ? AND date = ? AND status = ?',
        [repId, date, 'open']
      );

    if (existing.length > 0) {
      return { ...existing[0], message: 'Existing open day close found' };
    }

    // Create new day close record
    const [result] = await db()
      .query(
        'INSERT INTO day_closes (rep_id, date, total_sales, total_expenses, net_balance, status, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [repId, date, 0, 0, 0, 'open']
      );

    return { id: result.insertId };
  },

  // Get open day close for a rep
  async getOpen(repId) {
    const [rows] = await db()
      .query(
        'SELECT * FROM day_closes WHERE rep_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1',
        [repId, 'open']
      );
    return rows[0];
  },

  // Get day close by ID
  async getById(id) {
    const [rows] = await db()
      .query('SELECT * FROM day_closes WHERE id = ?', [id]);
    return rows[0];
  },

  // Close the day (update status to closed)
  async closeDay(id, closedBy) {
    const [result] = await db()
      .query(
        'UPDATE day_closes SET status = ?, closed_at = NOW(), closed_by = ? WHERE id = ? AND status = ?',
        ['closed', closedBy, id, 'open']
      );
    return result.affectedRows > 0;
  },

  // Update sales and expenses totals
  async updateTotals(id, totalSales, totalExpenses) {
    const [result] = await db()
      .query(
        'UPDATE day_closes SET total_sales = ?, total_expenses = ?, net_balance = (? - ?), created_at = NOW() WHERE id = ?',
        [totalSales, totalExpenses, totalSales, totalExpenses, id]
      );
    return result.affectedRows > 0;
  },

  // Get day closes with pagination and filtering
  async getPaginated(repId = null, status = null, startDate = null, endDate = null, page = 1, limit = 20) {
    let query = 'SELECT * FROM day_closes WHERE 1=1';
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
      query += ' AND date >= ?';
      params.push(startDate);
    }

    if (endDate) {
      query += ' AND date <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY date DESC';

    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const [rows] = await db().query(query, params);

    const [count] = await db().query(
      'SELECT COUNT(*) as total FROM day_closes WHERE 1=1',
      params.slice(0, -2) // Remove limit and offset params
    );

    return { rows, total: count[0].total };
  }
};

module.exports = DayClose;