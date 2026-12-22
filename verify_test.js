const pool = require('./config/db');

(async () => {
  try {
    // Verify the created invoice
    const [rows] = await pool.query(
      `SELECT i.id, i.invoice_no, i.customer_id, i.rep_id, i.remaining_amount, i.status, i.payment_type,
              c.name as customer_name, c.route_id,
              r.id as route_id, r.rep_id as route_rep_id
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN routes r ON r.id = c.route_id
       WHERE i.id = 36`
    );
    console.log('=== Invoice 36 ===');
    console.table(rows);
    
    // Test the query
    const [rows2] = await pool.query(
      `SELECT c.id, c.name, c.phone,
              COALESCE(SUM(inv.remaining_amount), 0) AS balance
         FROM invoices inv
         JOIN customers c ON c.id = inv.customer_id
         JOIN routes r ON r.id = c.route_id
        WHERE inv.status = 'active'
          AND inv.payment_type = 'credit'
          AND r.rep_id = ?
          AND inv.remaining_amount > 0
       GROUP BY c.id, c.name, c.phone
       ORDER BY balance DESC, c.name`,
      [1]
    );
    console.log('=== Query result for rep_id=1 ===');
    console.table(rows2);
    
  } finally {
    await pool.end();
  }
})();
