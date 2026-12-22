const fs=require('fs');
const p='D:/task/van-sales-app/models/issueVoucherModel.js';
let s=fs.readFileSync(p,'utf8');
const marker='/**';
const start=s.indexOf('إلغاء إذن الصرف pending: إعادة البضاعة للمخزن المصدر وإلغاء الإذن');
const end=s.indexOf('/** إنشاء إذن صرف draft');
if(start<0||end<0){console.log('NF',start,end); process.exit(2);}
const blockStart=s.lastIndexOf('/**', start);
const repl=/** إلغاء إذن صرف pending: لا حركة مخزون لأن الإصدار لم يخرج البضاعة بعد (1.14.1) */\nasync function cancelVoucher(id, { userId, reason }, conn) {\n  const voucher = await findForUpdate(id, conn);\n  if (!voucher) throw new Error('إذن الصرف غير موجود');\n  if (voucher.status !== 'pending') throw new Error('لا يمكن إلغاء الإذن في حالته الحالية');\n\n  await db(conn).query(\n    \UPDATE issue_vouchers SET status='cancelled', confirmed_by=?, confirmed_at=NOW() WHERE id=?\,\n    [userId, id]\n  );\n  return voucher;\n}\n\n;
fs.writeFileSync(p, s.slice(0,blockStart)+repl+s.slice(end));
console.log('fixed');
