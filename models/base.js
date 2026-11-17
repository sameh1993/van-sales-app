/**
 * أساس طبقة الـ models.
 * كل دالة في أي model بتاخد `conn` اختياري في الآخر:
 *   - جوه transaction  →  بتبعت الـ conn بتاع الـ transaction
 *   - برا transaction  →  بتسيبها فاضية فيستخدم الـ pool المشترك
 */
const pool = require('../config/db');

/** بيرجّع الـ connection المطلوب: اللي جاي من الـ transaction أو الـ pool */
const db = (conn) => conn || pool;

module.exports = { db, pool };
