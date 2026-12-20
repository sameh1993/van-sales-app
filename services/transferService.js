const Notification = require('../models/notificationModel');
const TransferOrder = require('../models/transferOrderModel');

const transferService = {
  createTransferOrder: async function(senderType, senderId, receiverType, receiverId, items) {
    if (!items || !items.length) {
      throw new Error('Items are required');
    }
    const code = String(Math.floor(100000 + Math.random() * 899999));
    const transferOrder = await TransferOrder.create(senderType, senderId, receiverType, receiverId, items);
    
    // Create notification for the receiver
    await Notification.create(
      receiverId,
      'إذن تحويل جديد',
      'لقد تم إنشاء إذن تحويل جديد لك. الكود السري: ' + code,
      'transfer',
      transferOrder.transfer_order_id
    );
    
    return {
      transferOrderId: transferOrder.transfer_order_id,
      code,
      status: 'pending',
      reservedQty: items.reduce((s, i) => s + (i.qty || 0), 0),
      message: 'Transfer order created successfully. Code generated for verification.',
    };
  },

  getIncomingTransfers: async function(receiverId, receiverType) {
    const transfers = await TransferOrder.getIncoming(receiverId, receiverType);
    return transfers.map(t => ({
      id: t.id,
      code: t.code,
      senderType: t.sender_type,
      senderName: t.sender_name || 'Warehouse Master',
      items: t.items,
      created_at: t.created_at,
    }));
  },

  verifyCodeAndComplete: async function(transferId, code) {
    const completed = await TransferOrder.verifyAndComplete(transferId, code);
    if (!completed) {
      throw new Error('Invalid code or transfer not in pending status');
    }
    
    // Get transfer details for notification
    const transfer = await TransferOrder.findById(transferId);
    if (!transfer) throw new Error('Transfer not found');
    
    // Get sender and receiver names
    const [senderRows] = await TransferOrder.query(
      'SELECT u.name FROM users u JOIN reps r ON r.id = ? AND r.user_id = u.id',
      [transfer.sender_id]
    );
    // Note: simplified - in production would query proper names
    
    // Create notifications for both parties
    const senderName = transfer.sender_type === 'rep' ? 'مندوب' : 'أmino المخزن';
    const receiverName = transfer.receiver_type === 'rep' ? 'مندوب' : 'أmino المخزن';
    
    // Notification for sender (transfer completed)
    await Notification.create(
      transfer.sender_id,
      'إكمال التحويل',
      'تم إتمام التحويل بنجاح. تم نقل الأصناف لمخزن ' + receiverName,
      'transfer',
      transferId
    );
    
    // Notification for receiver (transfer completed)
    await Notification.create(
      transfer.receiver_id,
      'إكمال التحويل',
      'تم إتمام التحويل من قبل ' + senderName + '. تم نقل الأصناف لمخزنك',
      'transfer',
      transferId
    );
    
    return {
      transferOrderId: transferId,
      status: 'completed',
      message: 'Transfer completed successfully. Code verified.',
    };
  },

  cancelTransfer: async function(transferId) {
    const transfer = await TransferOrder.findById(transferId);
    if (!transfer) throw new Error('Transfer not found');
    
    const cancelled = await TransferOrder.cancel(transferId);
    if (!cancelled) {
      throw new Error('Transfer not found or not in pending status');
    }
    
    // Create notification for cancellation
    const senderName = transfer.sender_type === 'rep' ? 'مندوب' : 'أmino المخزن';
    
    // Notification for creator (cancelled)
    await Notification.create(
      transfer.sender_id,
      'إلغاء التحويل',
      'تم إلغاء إذن التحويل. لم يتم نقل أي أصناف',
      'transfer',
      transferId
    );
    
    // Notification for other party (if rep↔rep, notify the other rep)
    if (transfer.receiver_type === 'rep' && transfer.receiver_id !== transfer.sender_id) {
      await Notification.create(
        transfer.receiver_id,
        'إلغاء التحويل',
        'تم إلغاء إذن التحويل من قبل ' + senderName,
        'transfer',
        transferId
      );
    }
    
    return {
      transferOrderId: transferId,
      status: 'cancelled',
      message: 'Transfer cancelled successfully.',
    };
  },

  editTransferOrder: async function(transferId, newItems, editorUserId) {
    const edited = await TransferOrder.edit(transferId, newItems, editorUserId);
    if (!edited.affectedRows) {
      throw new Error('Transfer not found, not in pending status, or not authorized to edit');
    }
    return {
      transferOrderId: edited.id,
      newCode: edited.newCode,
      status: 'pending',
      reservedQty: edited.reserved_qty,
      message: 'Transfer edited successfully. A new code has been generated and sent to the other party.',
    };
  },

  getTransferByCode: async function(code) {
    const transfer = await TransferOrder.findByCode(code);
    if (!transfer) {
      throw new Error('Transfer not found or not in pending status');
    }
    return {
      id: transfer.id,
      code: transfer.code,
      senderType: transfer.sender_type,
      receiverType: transfer.receiver_type,
      items: transfer.items,
      status: transfer.status,
      created_at: transfer.created_at,
    };
  },
};

module.exports = transferService;