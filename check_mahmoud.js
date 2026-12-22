const pool = require('./config/db');

(async () => {
  try {
    // Check rep 2 (Mahmoud)
    const [reps] = await pool.query('SELECT id, user_id FROM reps WHERE id = 2');
    console.log('=== REP 2 ===');
    console.table(reps);
    
    // Check routes for rep 2
    const [routes] = await pool.query('SELECT id, code, name, rep_id FROM routes WHERE rep_id = 2');
    console.log('=== ROUTES FOR REP 2 ===');
    console.table(routes);
    
    // Customers on rep 2's routes
    const [customers] = await pool.query(
      `SELECT c.id, c.name, c.route_id, r.rep_id as route_rep_id
       FROM customers c
       JOIN routes r ON r.id = c.route_id
       WHERE r.rep_id = 2`
    );
    console.log('=== CUSTOMERS ON REP 2 ROUTES ===');
    console.table(customers);
    
    // Credit invoices for those customers
    const [invoices] = await pool.query(
      `SELECT i.id, i.invoice_no, i.customer_id, i.rep_id, i.remaining_amount, i.status, i.payment_type,
              c.name as customer_name, c.route_id,
              r.id as route_id, r.rep_id as route_rep_id
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN routes r ON r.id = c.route_id
       WHERE i.payment_type = 'credit' AND i.remaining_amount > 0 AND i.status = 'active'
       ORDER BY i.id DESC`
    );
    console.log('=== ALL CREDIT INVOICES WITH BALANCE ===');
    console.table(invoices);
    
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
