/**
 * خدمة التحويلات — منطق فقط، بدون SQL خام.
 * كل الوصول للداتابيز يتم عبر models/transferOrderModel.js وnotificationModel.js.
 *
 * ملاحظة: مسار transferOrders القديم (بالكود) تاريخي ولا يُستخدم في التطبيق الحالي.
 * التصميم المعتمد في PROJECT_CONTEXT 1.14.1 هو تأكيد المستلم فقط:
 * pending ←(تأكيد)→ completed أو cancelled بواسطة المُنشئ.
 */
const TransferOrder = require('../models/transferOrderModel');
const Notification = require('../models/notificationModel');

const transferService = {
  /** استخراج سطور الأصناف من جسم الطلب (item_id[], qty[]) */
  linesFromBody(body) {
    const itemIds = Array.isArray(body.item_id) ? body.item_id : body.item_id ? [body.item_id] : [];
    const qtys = Array.isArray(body.qty) ? body.qty : body.qty ? [body.qty] : [];
    const lines = [];
    for (let i = 0; i < itemIds.length; i++) {
      const itemId = Number(itemIds[i]);
      const qty = Number(qtys[i] || 0);
      if (itemId && qty > 0) {
        lines.push({ item_id: itemId, qty });
      }
    }
    return lines;
  },

  /** إنشاء أمر تحويل — واجهة متوافقة مع الكントрولر (من transfersController) */
  async create({ fromWarehouseId, toWarehouseId, userId, lines }) {
    return this.createTransferOrder(
      'warehouse',
      Number(fromWarehouseId),
      'warehouse',
      Number(toWarehouseId),
      lines
    );
  },

  /** إنشاء أمر تحويل في حالة pending دون حركة مخزون */
  async createTransferOrder(senderType, senderId, receiverType, receiverId, items) {
    const balanceCheck = await TransferOrder.checkSenderBalance(senderType, senderId, items);
    if (!balanceCheck.allowed) throw new Error(balanceCheck.message);

    const created = await TransferOrder.create(senderType, senderId, receiverType, receiverId, items);
    const reservedQty = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const recipientId = receiverType === 'rep' ? Number(receiverId) : null;
    if (recipientId) {
      await Notification.create(
        recipientId,
        'تحويل جديد',
        `لديك تحويل جديد به ${items.length} أصناف بانتظار تأكيدك`,
        'transfer_create',
        created.transfer_order_id,
      );
    }

    await TransferOrder.createAuditLog(created.transfer_order_id, 'create', senderId, {
      itemsCount: items.length,
      totalReserved: reservedQty,
    });

    return {
      transferOrderId: created.transfer_order_id,
      status: 'pending',
      reservedQty,
      message: 'تم إنشاء التحويل وهو بانتظار تأكيد المستلم',
    };
  },

  async checkSenderBalance(senderType, senderId, items) {
    return TransferOrder.checkSenderBalance(senderType, senderId, items);
  },

  /** التحويلات الواردة بانتظار تأكيد المستلم */
  async getIncomingTransfers(receiverId, receiverType) {
    const rows = await TransferOrder.getIncoming(receiverId, receiverType);
    return rows.map((row) => ({
      id: row.id,
      status: row.status,
      senderType: row.sender_type,
      senderId: row.sender_id,
      items: row.items,
      created_at: row.created_at,
    }));
  },

  /** إتمام التحويل بعد تأكيد الطرف المعني — لا كود ولا محاولات */
  async confirmTransfer(transferId, userId = null) {
    const transfer = await TransferOrder.findById(transferId);
    if (!transfer) return { success: false, error: 'التحويل غير موجود' };
    if (transfer.status !== 'pending') return { success: false, error: 'التحويل ليس في حالة انتظار' };

    await TransferOrder.update(transferId, { status: 'completed' });
    await TransferOrder.createAuditLog(transferId, 'confirm', userId || transfer.created_by, {
      confirmedByReceiver: true,
    });

    const parties = [transfer.sender_id, transfer.receiver_id].filter(Boolean);
    for (const partyId of parties) {
      await Notification.create(
        partyId,
        'تم إتمام التحويل',
        `تم إتمام التحويل #${transfer.id} ونقل الأصناف لمخزن المستلم`,
        'transfer_complete',
        transferId,
      );
    }

    return { success: true, transferOrder: await TransferOrder.findById(transferId) };
  },

  /** إلغاء المُنشئ فقط أثناء التأكيد المعلّق */
  async cancelTransfer(transferId, cancelerUserId) {
    const transfer = await TransferOrder.findById(transferId);
    const result = await TransferOrder.cancel(transferId, cancelerUserId);
    if (result.affectedRows > 0 && transfer && transfer.receiver_id) {
      await Notification.create(
        transfer.receiver_id,
        'إلغاء تحويل',
        `تم إلغاء التحويل #${transferId} ولم يتم نقل أي أصناف`,
        'transfer_cancel',
        transferId,
      );
    }
    return result;
  },

  /** تعديل التحويل المعلّق من المُنشئ فقط — بلا كود جديد */
  async editTransferOrder(transferId, newItems, editorUserId) {
    const { newCode, ...edited } = await TransferOrder.edit(transferId, newItems, editorUserId);
    return {
      ...edited,
      status: edited.affectedRows > 0 ? 'pending' : null,
      reservedQty: edited.affectedRows > 0
        ? newItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0)
        : null,
      message: edited.affectedRows > 0
        ? 'تم تعديل التحويل وهو بانتظار تأكيد المستلم'
        : 'لا يمكن تعديل هذا التحويل',
    };
  },

  async getTransferByCode() {
    // الكود السري ملغي في التصميم الحالي (1.14.1).
    return null;
  },
};

module.exports = transferService;
