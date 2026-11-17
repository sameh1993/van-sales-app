/**
 * عدادات أرقام المستندات (PREFIX-YYYY-NNNNNN) — آمنة ضد التكرار.
 */
const { db } = require('./base');

async function bump(prefix, year, conn) {
  const [result] = await db(conn).query(
    'UPDATE document_sequences SET last_no = LAST_INSERT_ID(last_no + 1) WHERE prefix=? AND year=?',
    [prefix, year]
  );
  if (!result.affectedRows) return null;

  const [[row]] = await db(conn).query('SELECT LAST_INSERT_ID() AS n');
  return row.n;
}

async function createFirst(prefix, year, conn) {
  await db(conn).query(
    'INSERT INTO document_sequences (prefix, year, last_no) VALUES (?,?,1)',
    [prefix, year]
  );
}

module.exports = { bump, createFirst };
