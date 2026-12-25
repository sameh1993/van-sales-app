const mysql = require("mysql2/promise");
require("dotenv").config();

// # DB_HOST=switchyard.proxy.rlwy.net
// # DB_PORT=25853
// # DB_USER=root
// # DB_PASSWORD=fXWtlJFogLOcpIBaLfAyqVGrwoBoUwUS

const poolConfig = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
};

// بعض المنصات البعيدة (مثل Railway) تتطلب SSL — فعّلها بـ DB_SSL=true في .env
if (String(process.env.DB_SSL).toLowerCase() === 'true') {
  poolConfig.ssl = { rejectUnauthorized: false };
}

const pool = mysql.createPool(poolConfig);

module.exports = pool;
