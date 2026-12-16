const fs = require('fs');
const p = 'D:/task/van-sales-app/models/repTransferModel.js';
let s = fs.readFileSync(p, 'utf8');
const lines = s.split(/\r?\n/);

// 1-indexed: expiry block is lines 184-193 (incl. trailing blank line)
const start = 184 - 1; // 0-indexed
const end = 193 - 1;   // inclusive 0-indexed
console.log('line184:', JSON.stringify(lines[start]));
console.log('line193:', JSON.stringify(lines[end]));
const removed = lines.splice(start, end - start + 1);
console.log('removed count:', removed.length);
fs.writeFileSync(p, lines.join('\n'));
console.log('done');
