const pool = require('./config/db');

// Create transfer_orders table
const createTransferOrders = `
  CREATE TABLE IF NOT EXISTS transfer_orders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code CHAR(6) NOT NULL DEFAULT '',
    status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    sender_type ENUM('warehouse_master', 'rep') NOT NULL DEFAULT 'warehouse_master',
    sender_id BIGINT UNSIGNED NOT NULL,
    receiver_type ENUM('rep', 'warehouse') NOT NULL DEFAULT 'warehouse',
    receiver_id BIGINT UNSIGNED NOT NULL,
    items JSON NOT NULL,
    reserved_qty DECIMAL(18,4) NOT NULL DEFAULT 0,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    blocked_until DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    cancelled_at DATETIME,
    audit_log_ref BIGINT UNSIGNED,
    INDEX idx_code (code),
    INDEX idx_sender_status (sender_id, status),
    INDEX idx_receiver_status (receiver_id, status),
    INDEX idx_created_at (created_at),
    CONSTRAINT fk_transfer_sender_user FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_transfer_receiver_rep FOREIGN KEY (receiver_id) REFERENCES reps(id) ON DELETE RESTRICT,
    CONSTRAINT fk_transfer_audit_ref FOREIGN KEY (audit_log_ref) REFERENCES audit_log(id) ON DELETE SET NULL
  ) ENGINE=InnoDB
`;

pool.getConnection((err, connection) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  console.log('✅ Database connected successfully');
  
  connection.query(createTransferOrders, (err, results) => {
    if (err) {
      console.error('❌ Error creating transfer_orders:', err.message);
    } else {
      console.log('✅ transfer_orders table created successfully');
    }
    connection.release();
  });
});