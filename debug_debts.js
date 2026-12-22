const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    // Check customers with route_id
    const [custs] = await conn.query('SELECT id, name, route_id FROM customers WHERE is_active = 1 LIMIT 20');
    console.log('=== CUSTOMERS ===');
    console.table(custs);
    
    // Check routes with rep_id
    const [routes] = await conn.query('SELECT id, code, name, rep_id FROM routes WHERE is_active = 1');
    console.log('=== ROUTES ===');
    console.table(routes);
    
    // Check invoices with credit payment
    const [invoices] = await conn.query(
      `SELECT i.id, i.invoice_no, i.customer_id, i.rep_id, i.remaining_amount, i.status, i.payment_type,
              c.name as customer_name, c.route_id,
              r.id as route_id, r.rep_id as route_rep_id
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN routes r ON r.id = c.route_id
       WHERE i.payment_type = 'credit' AND i.remaining_amount > 0
       ORDER BY i.id DESC LIMIT 20`
    );
    console.log('=== CREDIT INVOICES WITH ROUTE INFO ===');
    console.table(invoices);
    
  } finally {
    conn.release();
    await pool.end();
  }
})();
