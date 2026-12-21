// Shared transaction wrapper for all multi-table writes
// Enforces single-transaction boundary as required by AGENTS.md
// Uses the existing pool from config/db.js

const pool = require('../config/db');

/**
 * Executes a multi-table write in a single database transaction.
 * @param {Function} callback - Function that receives (connection) and returns a promise
 * @returns {Promise} - Resolves with the result of the callback, or rejects on error
 * 
 * @example
 * // Usage in a controller/service:
 * const result = await transactionWrapper(async (conn) => {
 *   await conn.query('UPDATE ...');
 *   await conn.query('INSERT ...');
 *   return { success: true };
 * });
 */
const transactionWrapper = async (callback) => {
  let connection;
  
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const result = await callback(connection);

    await connection.commit();
    return result;
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    throw error;
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = transactionWrapper;