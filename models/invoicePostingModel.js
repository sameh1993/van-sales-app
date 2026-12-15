const customerModel = require('./customerModel');
const stockModel = require('./stockModel');
const treasuryModel = require('./treasuryModel');
const accountingModel = require('./accountingModel');
const invoiceAccountingModel = require('./invoiceAccountingModel');

async function applyInventoryAndPayment(conn, {
  required, rep, paymentType, customerId, grandTotal, invoiceId, invoiceNo, userId,
}) {
  for (const [itemId, neededQty] of required.entries()) {
    await stockModel.applyMove(conn, {
      warehouseId: rep.warehouse_id,
      itemId,
      direction: 'out',
      qty: neededQty,
      type: 'sale',
      refTable: 'invoices',
      refId: invoiceId,
    });
  }

  if (paymentType === 'credit') {
    await customerModel.addBalance(customerId, grandTotal, conn);
    return;
  }

  await treasuryModel.applyTransaction(conn, {
    toTreasuryId: rep.treasury_id,
    amount: grandTotal,
    type: 'sale_cash',
    refTable: 'invoices',
    refId: invoiceId,
    description: `فاتورة كاش ${invoiceNo}`,
    createdBy: userId,
  });
}

async function postSaleJournal(conn, {
  today, customer, paymentType, rep, invoiceNo, invoiceId, userId,
  customerId, subtotal, discountTotal, taxTotal, grandTotal, cogsTotal,
}) {
  const payLabel = paymentType === 'cash' ? 'كاش' : 'آجل';
  const result = await accountingModel.postEntry(conn, {
    entryDate: today,
    description: `فاتورة بيع ${payLabel} ${invoiceNo} - ${customer.name}`,
    sourceType: 'invoice',
    sourceId: invoiceId,
    eventType: 'sale',
    createdBy: userId,
    lines: invoiceAccountingModel.buildSaleLines({
      paymentType,
      customerId,
      treasuryId: rep.treasury_id,
      invoiceNo,
      customerName: customer.name,
      subtotal,
      discountTotal,
      taxTotal,
      grandTotal,
      cogsTotal,
    }),
  });
  return result.entryNo;
}

module.exports = { applyInventoryAndPayment, postSaleJournal };
