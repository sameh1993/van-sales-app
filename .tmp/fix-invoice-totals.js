const fs = require('fs');
const p = 'D:/task/van-sales-app/models/invoiceModel.js';
let s = fs.readFileSync(p, 'utf8');

// fix in modifyInvoiceLine
s = s.replace(
  `    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      newSubtotal = money.add(newSubtotal, money.sub(it.line_total, it.discount || '0'));
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);`,
  `    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      // line_total في قاعدة البيانات هو بالفعل (الكمية × السعر - الخصم)، أي صافي السطر
      newSubtotal = money.add(newSubtotal, it.line_total || '0');
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);`
);

// fix in cancelInvoiceLine (same pattern)
s = s.replace(
  `    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      newSubtotal = money.add(newSubtotal, money.sub(it.line_total, it.discount || '0'));
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);`,
  `    let newSubtotal = '0.0000';
    let newDiscountTotal = '0.0000';
    let newTaxTotal = '0.0000';
    for (const it of items) {
      // line_total في قاعدة البيانات هو بالفعل (الكمية × السعر - الخصم)، أي صافي السطر
      newSubtotal = money.add(newSubtotal, it.line_total || '0');
      newDiscountTotal = money.add(newDiscountTotal, it.discount || '0');
      newTaxTotal = money.add(newTaxTotal, it.tax_total || '0');
    }
    const newGrandTotal = money.add(newSubtotal, newTaxTotal);`
);

fs.writeFileSync(p, s);
console.log('fixed totals logic');
