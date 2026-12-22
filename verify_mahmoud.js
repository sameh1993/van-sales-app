const pool = require('./config/db');

(async () => {
  try {
    // Query for rep 2
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.phone,
              COALESCE(SUM(inv.remaining_amount), 0) AS balance
         FROM invoices inv
         JOIN customers c ON c.id = inv.customer_id
         JOIN routes r ON r.id = c.route_id
        WHERE inv.status = 'active'
          AND inv.payment_type = 'credit'
          AND r.rep_id = 2
          AND inv.remaining_amount > 0
       GROUP BY c.id, c.name, c.phone
       ORDER BY balance DESC, c.name`,
      [2]
    );
    console.log('=== QUERY RESULT FOR REP_ID=2 ===');
    console.table(rows);
    
  } finally {
    await pool.end();
  }
})();
