const fs = require('fs');
const p = 'D:/task/van-sales-app/models/repTransferModel.js';
let s = fs.readFileSync(p, 'utf8');
let changed = 0;

function rep(old, neu, tag) {
  if (s.includes(old)) { s = s.replace(old, neu); changed++; console.log('OK', tag); }
  else { console.log('MISS', tag); }
}

// 1) Constants
rep(
  `const SECRET_CODE_LENGTH = 6;\nconst MAX_FAILED_ATTEMPTS = 5;\nconst LOCK_DURATION_MINUTES = 30;\nconst DEFAULT_EXPIRY_HOURS = 24;`,
  `const SECRET_CODE_LENGTH = 6;\nconst MAX_FAILED_ATTEMPTS = 5;\nconst LOCK_DURATION_MINUTES = 5;`,
  'constants'
);

// 2) create signature
rep(
  `async function create({ fromRepId, toRepId, items, userId, notes, expiryHours = DEFAULT_EXPIRY_HOURS, clientUuid }, conn) {`,
  `async function create({ fromRepId, toRepId, items, userId, notes, clientUuid }, conn) {`,
  'create signature'
);

// 3) create: remove expiresAt and expires_at column
rep(
  `  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + expiryHours);

  const [result] = await conn.query(
    \`INSERT INTO rep_transfers
      (transfer_no, from_rep_id, to_rep_id, from_warehouse_id, to_warehouse_id,
       code_hash, secret_code_plain,
       status, expires_at, created_by, notes, created_at)
     VALUES (?,?,?,?,?,?,?,?,'pending',?,?,?,NOW())\`,
    [transferNo, fromRepId, toRepId, fromRep.warehouse_id, toRep.warehouse_id,
     secretCodeHash, secretCode, clientUuid || null, expiresAt, userId, notes || null]
  );`,
  `  const [result] = await conn.query(
    \`INSERT INTO rep_transfers
      (transfer_no, from_rep_id, to_rep_id, from_warehouse_id, to_warehouse_id,
       code_hash, secret_code_plain,
       status, created_by, notes, created_at)
     VALUES (?,?,?,?,?,?,?,?,'pending',?,?,NOW())\`,
    [transferNo, fromRepId, toRepId, fromRep.warehouse_id, toRep.warehouse_id,
     secretCodeHash, secretCode, clientUuid || null, userId, notes || null]
  );`,
  'create insert'
);

// 4) confirm: remove automatic expiry block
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

// 5) reject: require reason
rep(
  `async function reject({ transferId, userId, reason }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');
  if (transfer.status !== 'pending') {`,
  `async function reject({ transferId, userId, reason }, conn) {
  const transfer = await findById(transferId, conn);
  if (!transfer) throw new Error('التحويل غير موجود');
  if (!reason || !String(reason).trim()) throw new Error('سبب الإلغاء مطلوب');
  if (transfer.status !== 'pending') {`,
  'reject reason'
);

// 6) remove expirePending function + export
rep(
  `

/** إيقاف التحويلات المعلقة المنتهية الصلاحية مؤقتًا */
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
