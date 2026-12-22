const pool = require('./config/db');

(async () => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    
    // Create a credit invoice for customer 2 (route 1, rep 1) with remaining amount
    const [result] = await conn.query(
      `INSERT INTO invoices
         (invoice_no, rep_id, customer_id, visit_id, warehouse_id, treasury_id, payment_type,
          subtotal, promotion_id, discount_total, tax_total, grand_total, paid_amount, remaining_amount,
          payment_status, invoice_date, status, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE(),'active',?)`,
      ['INV-TEST-CREDIT-001', 1, 2, 1, 1, 1, 'credit', 1000, null, 0, 0, 1000, 0, 1000, 'unpaid', 1]
    );
    
    const invoiceId = result.insertId;
    console.log('Created invoice:', invoiceId);
    
    // Add invoice item
    await conn.query(
      `INSERT INTO invoice_items
         (invoice_id, item_id, qty, unit_price, sale_unit, units_per_sale, stock_qty,
          discount, line_total, unit_cost, tax_code, tax_rate, tax_total, promotion_id, is_bonus)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [invoiceId, 1, 10, 100, 'قطعة', 1, 10, 0, 1000, 50, 'STANDARD', 0, 0, null, 0]
    );
    
    await conn.commit();
    console.log('Test credit invoice created successfully!');
    
    // Verify
    const [rows] = await pool.query(
      `SELECT i.id, i.invoice_no, i.customer_id, i.rep_id, i.remaining_amount, i.status, i.payment_type,
              c.name as customer_name, c.route_id,
              r.id as route_id, r.rep_id as route_rep_id
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN routes r ON r.id = c.route_id
       WHERE i.id = LAST_INSERT_ID()`
    );
    console.log('Created invoice:');
    console.table(rows);
    
  } catch (err) {
    console.error('Error:', err.message);
    await pool.rollback();
  } finally {
    await pool.end();
  }
})();
