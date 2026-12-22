// Notification service using existing session/flash mechanism
// MUST NOT contain the secret code in message_body
// Supports transfer-related notifications and general voucher/return notifications

const { db } = require('../models/base');
const Notification = require('../models/notificationModel');

// Emit notification for transfer events
// Uses the existing notification table and session/flash mechanism
const notificationService = {
  // Emit notification for transfer creation
  // transferOrderId: the transfer order ID
  // recipientType: 'rep' or 'warehouse_master'
  // title: Arabic title
  // messageBody: Arabic message (MUST NOT contain code)
  async emitTransferCreate(transferOrderId, recipientType, title, messageBody) {
    // Validate that messageBody does not contain code-like patterns
    const codePattern = /\b\d{6}\b/;
    if (codePattern.test(messageBody)) {
      throw new Error('Message body must not contain 6-digit codes');
    }

    // Create notification in database
    await Notification.create(
      null, // user_id will be set based on recipientType/recipientId in the callers
      title,
      messageBody,
      'transfer_create',
      transferOrderId
    );

    // Trigger session/flash message for the recipient
    // This is handled by the caller - the flash message is set based on the returned notification
    return { success: true };
  },

  // Emit notification for transfer completion
  async emitTransferComplete(transferOrderId, recipientTypes, title, messageBody) {
    // Validate code pattern
    const codePattern = /\b\d{6}\b/;
    if (codePattern.test(messageBody)) {
      throw new Error('Message body must not contain 6-digit codes');
    }

    // Create notifications for all specified recipients
    for (const recipientType of recipientTypes) {
      // Determine recipient_id based on type
      // For 'rep': would be the rep's ID
      // For 'warehouse_master': would be the warehouse master's ID
      // In production, fetch the actual ID from the DB
      const recipientId = this.getRecipientId(recipientType);

      await Notification.create(
        recipientId,
        title,
        messageBody,
        'transfer_complete',
        transferOrderId
      );
    }

    return { success: true };
  },

  // Emit notification for transfer cancellation
  async emitTransferCancel(transferOrderId, recipientTypes, title, messageBody) {
    const codePattern = /\b\d{6}\b/;
    if (codePattern.test(messageBody)) {
      throw new Error('Message body must not contain 6-digit codes');
    }

    for (const recipientType of recipientTypes) {
      const recipientId = this.getRecipientId(recipientType);
      await Notification.create(
        recipientId,
        title,
        messageBody,
        'transfer_cancel',
        transferOrderId
      );
    }

    return { success: true };
  },

  // Emit notification on creator edit of pending transfer
  async emitTransferEdit(transferOrderId, recipientType, oldItems, newItems, title, messageBody) {
    const codePattern = /\b\d{6}\b/;
    if (codePattern.test(messageBody)) {
      throw new Error('Message body must not contain 6-digit codes');
    }

    // Format items change summary for the message
    const oldQtySum = oldItems.reduce((sum, i) => sum + (i.qty || 0), 0);
    const newQtySum = newItems.reduce((sum, i) => sum + (i.qty || 0), 0);

    // Build message with items change info
    let messageBodyCopy = messageBody;
    if (!codePattern.test(messageBodyCopy)) {
      // Append items change info if not already present
      messageBodyCopy = `${messageBodyCopy}. تغير الكميات: من ${oldQtySum} إلى ${newQtySum}`;
    }

    // Determine recipient ID
    const recipientId = this.getRecipientId(recipientType);

    await Notification.create(
      recipientId,
      title,
      messageBodyCopy,
      'transfer_edit',
      transferOrderId
    );

    return { success: true };
  },

  // Helper: get recipient ID based on type
  // In production, this would fetch from DB; for now returns a placeholder
  getRecipientId(recipientType) {
    // Placeholder: return null, caller should provide actual ID
    // This function is meant to be implemented with actual DB lookups
    return null;
  },

  // Emit notification on voucher creation (existing feature, reused)
  async emitVoucherCreate(voucherId, recipientType, title, messageBody, userId = null) {
    const codePattern = /\b\d{6}\b/;
    if (codePattern.test(messageBody)) {
      throw new Error('Message body must not contain 6-digit codes');
    }
    const recipientId = userId || this.getRecipientId(recipientType);
    if (!recipientId) return { success: false };
    await Notification.create({
      userId: recipientId,
      type: 'voucher_create',
      entityType: 'issue_voucher',
      entityId: voucherId,
      title,
      body: messageBody,
    });
    return { success: true };
  },

  // Get unread notifications for a user (reused from model)
  async getUnread(userId) {
    return await Notification.getUnread(userId);
  },

  // Get unread count for a user
  async getUnreadCount(userId) {
    return await Notification.getUnreadCount(userId);
  },
};

module.exports = notificationService;