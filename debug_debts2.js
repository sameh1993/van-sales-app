const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    // Check all invoices
    const [invoices] = await conn.query(
      `SELECT i.id, i.invoice_no, i.customer_id, i.rep_id, i.remaining_amount, i.status, i.payment_type,
              c.name as customer_name, c.route_id,
              r.id as route_id, r.rep_id as route_rep_id
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN routes r ON r.id = c.route_id
       ORDER BY i.id DESC LIMIT 20`
    );
    console.log('=== ALL INVOICES ===');
    console.table(invoices);
    
    // Check the exact query used in repCustomerDebts
    const [rows] = await pool.query(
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
      [1]  // rep_id = 1
    );
    console.log('=== QUERY RESULT FOR REP_ID=1 ===');
    console.table(rows);
    
  } finally {
    await pool.end();
  }
})();
