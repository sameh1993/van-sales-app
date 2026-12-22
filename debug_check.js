const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    // Check all invoices with credit payment type
    const [rows] = await conn.query(
      'SELECT id, invoice_no, status, visit_id, remaining_amount, customer_id, rep_id, payment_type FROM invoices WHERE payment_type = ? ORDER BY id DESC LIMIT 20',
      ['credit']
    );
    console.log('=== ALL CREDIT INVOICES ===');
    console.table(rows);
    
    // Check all invoices regardless of payment type
    const [allRows] = await conn.query(
      'SELECT id, invoice_no, status, visit_id, remaining_amount, customer_id, rep_id, payment_type FROM invoices ORDER BY id DESC LIMIT 20'
    );
    console.log('=== ALL INVOICES ===');
    console.table(allRows);
    
    // Check customers
    const [custRows] = await conn.query('SELECT id, name, balance FROM customers LIMIT 10');
    console.log('=== CUSTOMERS ===');
    console.table(custRows);
    
    // Check visits
    const [visitRows] = await conn.query('SELECT id, visit_no, customer_id, rep_id, status FROM visits ORDER BY id DESC LIMIT 10');
    console.log('=== VISITS ===');
    console.table(visitRows);
    
  } finally {
    conn.release();
    await pool.end();
  }
})();
