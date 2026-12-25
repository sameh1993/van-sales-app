/**
 * متحكم تحويل بين مندوبين (1.14.1).
 * تحويل أصناف من مخزن مندوب إلى مخزن مندوب آخر بتأكيد المستلم فقط.
 * بدون كود سري، بدون محاولات إدخال، بدون قفل.
 */

const crypto = require('crypto');
const pool = require('../config/db');
const repTransferModel = require('../models/repTransferModel');
const itemModel = require('../models/itemModel');
const { safeMessage } = require('../middleware/asyncHandler');

async function index(req, res) {
  const scope = req.session.user.repId ? { repId: req.session.user.repId } : {};
  const conn = await pool.getConnection();
  try {
    const rows = await repTransferModel.list(scope, conn);
    res.render('rep_transfers/list', {
      pageTitle: 'تحويلات المناديب',
      active: 'rep_transfers',
      rows,
      userRepId: req.session.user.repId,
    });
  } finally {
    conn.release();
  }
}

async function newForm(req, res) {
  const items = await itemModel.findActive();
  res.render('rep_transfers/new', {
    pageTitle: 'تحويل بين مندوبين',
    active: 'rep_transfers',
    items,
    clientUuid: crypto.randomUUID(),
  });
}

async function create(req, res) {
  const { from_rep_id, to_rep_id, item_ids, qtys, notes } = req.body;

  // التحقق من الصلاحية: المندوب الحالي يمكنه التحويل من مخزنه فقط
  const userRepId = req.session.user.repId;
  const fromRepId = Number(from_rep_id);
  if (userRepId && fromRepId !== userRepId) {
    req.flash('error', 'لا يمكنك التحويل من مخزن مندوب آخر');
    return res.redirect('/rep-transfers/new');
  }

  // معالجة الأصناف والكميات
  const items = [];
  if (Array.isArray(item_ids)) {
    for (let i = 0; i < item_ids.length; i++) {
      const itemId = Number(item_ids[i]);
      const qty = Number(qtys[i] || 0);
      if (itemId && qty > 0) {
        items.push({ itemId, qty });
      }
    }
  }

  if (!items.length) {
    req.flash('error', 'يجب اختيار صنف واحد على الأقل مع كمية أكبر من صفر');
    return res.redirect('/rep-transfers/new');
  }

  const conn = await pool.getConnection();
  try {
    const result = await repTransferModel.create({
      fromRepId,
      toRepId: Number(to_rep_id),
      items,
      userId: req.session.user.id,
      notes: notes || null,
    }, conn);

    req.flash('success', `تم إنشاء التحويل ${result.transferNo} وهو في انتظار تأكيد المندوب المستلم`);
    res.redirect(`/rep-transfers/${result.id}`);
  } catch (err) {
    console.error('CREATE ERROR:', err.message, err.stack);
    req.flash('error', safeMessage(err));
    res.redirect('/rep-transfers/new');
  } finally {
    conn.release();
  }
}

async function view(req, res) {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) {
      req.flash('error', 'التحويل غير موجود');
      return res.redirect('/rep-transfers');
    }

    // التحقق من الصلاحية: يمكن للمرسل أو المستقبل أو admin رؤية التحويل
    const userRepId = req.session.user.repId || 0;
    if (userRepId && Number(transfer.from_rep_id) !== Number(userRepId) && Number(transfer.to_rep_id) !== Number(userRepId)) {
      req.flash('error', 'ليس لديك صلاحية لعرض هذا التحويل');
      return res.redirect('/rep-transfers');
    }

    // يمكن للمستلم التأكيد فقط لو كانت الحالة pending وهو المندوب المستلم
    const canConfirm = (transfer.status === 'pending' &&
      Number(transfer.to_rep_id) === Number(userRepId));
    // يمكن للمرسل الإلغاء فقط لو كانت الحالة pending وهو المندوب المرسل
    const canCancel = (transfer.status === 'pending' &&
      Number(transfer.from_rep_id) === Number(userRepId));

    res.render('rep_transfers/view', {
      pageTitle: 'تحويل ' + transfer.transfer_no,
      active: 'rep_transfers',
      transfer,
      canConfirm,
      canCancel,
    });
  } finally {
    conn.release();
  }
}

async function confirm(req, res) {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) {
      req.flash('error', 'التحويل غير موجود');
      return res.redirect('/rep-transfers');
    }
    if (Number(transfer.to_rep_id) !== Number(req.session.user.repId)) {
      req.flash('error', 'هذا التحويل ليس لك');
      return res.redirect(`/rep-transfers/${req.params.id}`);
    }

    await repTransferModel.confirm({
      transferId: Number(req.params.id),
      userId: req.session.user.id,
    }, conn);

    req.flash('success', 'تم تأكيد التحويل ونقل الأصناف لمخزنك');
    res.redirect(`/rep-transfers/${req.params.id}`);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect(`/rep-transfers/${req.params.id}`);
  } finally {
    conn.release();
  }
}

async function cancel(req, res) {
  const conn = await pool.getConnection();
  try {
    const transfer = await repTransferModel.findById(req.params.id, conn);
    if (!transfer) {
      req.flash('error', 'التحويل غير موجود');
      return res.redirect('/rep-transfers');
    }
    if (Number(transfer.from_rep_id) !== Number(req.session.user.repId)) {
      req.flash('error', 'هذا التحويل ليس لك');
      return res.redirect(`/rep-transfers/${req.params.id}`);
    }

    await repTransferModel.cancel({
      transferId: Number(req.params.id),
      userId: req.session.user.id,
      reason: req.body.reason || null,
    }, conn);

    req.flash('success', 'تم إلغاء التحويل');
    res.redirect(`/rep-transfers/${req.params.id}`);
  } catch (err) {
    console.error(err);
    req.flash('error', safeMessage(err));
    res.redirect(`/rep-transfers/${req.params.id}`);
  } finally {
    conn.release();
  }
}

/** جلب كميات أصناف مخزون مندوب (JSON لنموذج التحويل في الباك أوفيس) */
async function repStock(req, res) {
  const repId = Number(req.params.repId);
  if (!repId) return res.status(400).json({ error: 'مندوب غير صحيح' });
  try {
    const stock = await repTransferModel.getRepStock(repId);
    return res.json(stock);
  } catch (err) {
    console.error('REP STOCK ERROR:', err.message);
    return res.status(500).json({ error: 'تعذر جلب مخزون المندوب' });
  }
}

module.exports = { index, newForm, create, view, confirm, cancel, repStock };
