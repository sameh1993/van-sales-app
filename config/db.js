const mysql = require("mysql2/promise");
require("dotenv").config();

// # DB_HOST=switchyard.proxy.rlwy.net
// # DB_PORT=25853
// # DB_USER=root
// # DB_PASSWORD=fXWtlJFogLOcpIBaLfAyqVGrwoBoUwUS

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
  dateStrings: true,
  // أضف ده للسطر الجاي:
  ssl: {
    rejectUnauthorized: false,
  },
});

module.exports = pool;
