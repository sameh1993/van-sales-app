/**
 * توليد أرقام المستندات بصيغة PREFIX-YYYY-NNNNNN بشكل آمن ضد التكرار.
 * بيعتمد على جدول document_sequences و UPDATE ... LAST_INSERT_ID داخل transaction.
 */
const documentSequenceModel = require('../models/documentSequenceModel');

async function nextNumber(conn, prefix, year = new Date().getFullYear()) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const n = await documentSequenceModel.bump(prefix, year, conn);
    if (n !== null) {
      return `${prefix}-${year}-${String(n).padStart(6, '0')}`;
    }

    try {
      await documentSequenceModel.createFirst(prefix, year, conn);
      return `${prefix}-${year}-000001`;
    } catch (err) {
      if (err.code !== 'ER_DUP_ENTRY') throw err;
      // حد تاني سبقنا، جرّب تاني
    }
  }
  throw new Error('تعذر توليد رقم المستند');
}

module.exports = { nextNumber };
