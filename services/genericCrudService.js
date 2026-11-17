/**
 * منطق الكتابة لشاشات الـ CRUD البسيطة (مخازن، أصناف، عملاء، موردين...).
 *
 * الراوت مسؤول عن HTTP فقط — الكتابة بتمر من هنا، والـ SQL نفسه في
 * models/genericRepository.js. أي تحقق مستقبلي على البيانات يتضاف هنا.
 */
const repo = require('../models/genericRepository');

async function create({ table, data }) {
  return repo.insert(table, data);
}

async function update({ table, id, data }) {
  return repo.update(table, id, data);
}

async function remove({ table, id }) {
  return repo.remove(table, id);
}

module.exports = { create, update, remove };
