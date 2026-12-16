const fs = require('fs');
const p = 'D:/task/van-sales-app/models/repTransferModel.js';
let s = fs.readFileSync(p, 'utf8');
let changed = 0;

function rep(old, neu, tag) {
  if (s.includes(old)) { s = s.replace(old, neu); changed++; console.log('OK', tag); }
  else { console.log('MISS', tag); }
}

rep(
  `  // التحقق من الانتهاء
  const now = new Date();
  if (transfer.expires_at && now > new Date(transfer.expires_at)) {
    await conn.query(
      'UPDATE rep_transfers SET status=\'expired\' WHERE id=?',
      [transferId]
    );
    throw new Error('انتهت صلاحية التحويل');
  }

  `,
  `  `,
  'confirm expiry'
);

rep(
  `

/** انتهاء الصلاحية التلقائي للتحويلات المعلقة */
async function expirePending(conn) {
  await conn.query(
    \`UPDATE rep_transfers SET status='expired'
     WHERE status='pending' AND expires_at < NOW()\`
  );
}

`,
  ``,
  'expirePending fn'
);

rep(
  `  expirePending,`,
  ``,
  'expirePending export'
);

fs.writeFileSync(p, s);
console.log('changed=', changed);
