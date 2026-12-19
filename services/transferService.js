const TransferOrder = require('../models/transferOrderModel');

const transferService = {
  createTransferOrder: async function(senderType, senderId, receiverType, receiverId, items) {
    if (!items || !items.length) {
      throw new Error('Items are required');
    }
    const code = String(Math.floor(100000 + Math.random() * 899999));
    const transferOrder = await TransferOrder.create(senderType, senderId, receiverType, receiverId, items);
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
    return {
      transferOrderId: transferId,
      status: 'completed',
      message: 'Transfer completed successfully. Code verified.',
    };
  },

  cancelTransfer: async function(transferId) {
    const cancelled = await TransferOrder.cancel(transferId);
    if (!cancelled) {
      throw new Error('Transfer not found or not in pending status');
    }
    return {
      transferOrderId: transferId,
      status: 'cancelled',
      message: 'Transfer cancelled successfully.',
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