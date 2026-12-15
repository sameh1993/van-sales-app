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

module.exports = {
  bump,
  createFirst,

  /**
   * توليد أرقام المستندات بصيغة PREFIX-YYYY-NNNNNN بشكل آمن ضد التكرار.
   * بيعتمد على جدول document_sequences و UPDATE ... LAST_INSERT_ID داخل transaction.
   */
  async nextNumber(conn, prefix, year = new Date().getFullYear()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const n = await bump(prefix, year, conn);
      if (n !== null) {
        return `${prefix}-${year}-${String(n).padStart(6, '0')}`;
      }

      try {
        await createFirst(prefix, year, conn);
        return `${prefix}-${year}-000001`;
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY') throw err;
        // حد تاني سبقنا، جرّب تاني
      }
    }
    throw new Error('تعذر توليد رقم المستند');
  },
};
