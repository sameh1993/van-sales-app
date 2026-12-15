const money = require('../lib/money');

/** Builds the double-entry sales and COGS lines from server-calculated totals. */
function buildSaleLines({
  paymentType,
  customerId,
  treasuryId,
  invoiceNo,
  customerName,
  subtotal,
  discountTotal,
  taxTotal,
  grandTotal,
  cogsTotal,
}) {
  const left = money.add(grandTotal, discountTotal);
  const right = money.add(subtotal, taxTotal);
  if (!money.isZero(money.sub(left, right))) {
    throw new Error('اختلال حسابي في إجماليات الفاتورة قبل الترحيل');
  }

  const label = paymentType === 'cash' ? 'كاش' : 'آجل';
  const lines = [];
  if (paymentType === 'cash') {
    lines.push({
      accountCode: '1109', debit: grandTotal, partyType: 'rep_treasury', partyId: treasuryId,
      description: `فاتورة بيع ${label} ${invoiceNo} - ${customerName}`,
    });
  } else {
    lines.push({
      accountCode: '1103', debit: grandTotal, partyType: 'customer', partyId: customerId,
      description: `فاتورة بيع ${label} ${invoiceNo} - ${customerName}`,
    });
  }
  if (money.gt(discountTotal, '0')) {
    lines.push({ accountCode: '4110', debit: discountTotal, description: `خصم مبيعات ${invoiceNo}` });
  }
  lines.push({ accountCode: '4101', credit: subtotal, description: `إيراد مبيعات ${invoiceNo}` });
  if (money.gt(taxTotal, '0')) {
    lines.push({ accountCode: '2102', credit: taxTotal, description: `ضريبة مخرجات ${invoiceNo}` });
  }
  if (money.gt(cogsTotal, '0')) {
    lines.push({ accountCode: '5101', debit: cogsTotal, description: `تكلفة مبيعات ${invoiceNo}` });
    lines.push({ accountCode: '1105', credit: cogsTotal, description: `صرف مخزون مندوب ${invoiceNo}` });
  }
  return lines;
}

module.exports = { buildSaleLines };
