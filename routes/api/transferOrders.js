const express = require('express');
const router = express.Router();
const transferService = require('../../services/transferService');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    const { senderType, senderId, receiverType, receiverId, items } = req.body;

    if (!senderType || !senderId || !receiverType || !receiverId || !items || !items.length) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: senderType, senderId, receiverType, receiverId, and items are required'
      });
    }

    const result = await transferService.createTransferOrder(
      senderType,
      senderId,
      receiverType,
      receiverId,
      items
    );

    // Generate notification for the receiver
    // Note: In full implementation, would create notification

    res.status(201).json({
      success: true,
      transferOrderId: result.transferOrderId,
      code: result.code,
      status: result.status,
      reservedQty: result.reservedQty,
      message: result.message
    });
  } catch (error) {
    console.error('Error creating transfer order:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create transfer order'
    });
  }
});

router.get('/in-transit', authService.hasPermission, async (req, res) => {
  try {
    const receiverType = req.query.receiver_type || 'rep';
    // In full implementation, get receiverId from auth context
    // For now, use a default or null - the service method will handle it
    const receiverId = req.userId || 1;

    const transfers = await transferService.getIncomingTransfers(receiverId, receiverType);

    res.status(200).json({
      success: true,
      transfers,
      count: transfers.length,
    });
  } catch (error) {
    console.error('Error fetching in-transit transfers:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch in-transit transfers'
    });
  }
});

router.post('/:id/verify-code', authService.hasPermission, async (req, res) => {
  try {
    const { code } = req.body;
    const { id } = req.params;

    if (!code) {
      // Count current attempts from the transfer order
      const transfer = await TransferOrder.findById(id);
      const attempts = transfer ? transfer.attempts + 1 : 1;

      // After 5 failed attempts, block input for 10 minutes without canceling
      let blocked_until = null;
      if (attempts >= 5) {
        const blockMinutes = 10;
        blocked_until = new Date(Date.now() + blockMinutes * 60 * 1000);
      }

      return res.status(422).json({
        success: false,
        error: 'Invalid code',
        attempts,
        blocked_until: blocked_until ? blocked_until.toISOString() : null,
        message: attempts >= 5 ? 'تم حظر المدخلات مؤقتاً، سيعود الإدخال خلال 10 دقائق دون إلغاء التحويل' : 'كود خاطئ'
      });
    }

    // Verify code and complete transfer
    const completed = await transferService.verifyCodeAndComplete(id, code);
    if (completed) {
      return res.status(200).json({
        success: true,
        completed: true,
        message: 'Transfer completed successfully. Code verified.',
        attempts: 0,
        blocked_until: null,
      });
    }

    // Code was invalid
    const transfer = await TransferOrder.findById(id);
    const newAttempts = (transfer ? transfer.attempts : 0) + 1;

    let blocked_until = null;
    if (newAttempts >= 5) {
      const blockMinutes = 10;
      blocked_until = new Date(Date.now() + blockMinutes * 60 * 1000);
    }

    return res.status(422).json({
      success: false,
      error: 'Invalid code',
      attempts: newAttempts,
      blocked_until: blocked_until ? blocked_until.toISOString() : null,
      message: newAttempts >= 5 ? 'تم حظر المدخلات مؤقتاً، سيعود الإدخال خلال 10 دقائق دون إلغاء التحويل' : 'كود خاطئ'
    });
  } catch (error) {
    console.error('Error verifying code:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to verify code'
    });
  }
});

router.post('/:id/edit', authService.hasPermission, async (req, res) => {
  try {
    const { newItems } = req.body;
    const editorUserId = req.session.user.id;

    const edited = await transferService.editTransferOrder(
      req.params.id,
      newItems,
      editorUserId
    );
    if (!edited.affectedRows) {
      return res.status(400).json({
        success: false,
        error: 'Transfer not found, not in pending status, or not authorized to edit'
      });
    }
    return res.json({
      success: true,
      transferOrderId: edited.id,
      newCode: edited.newCode,
      status: 'pending',
      reservedQty: edited.reserved_qty,
      message: 'Transfer edited successfully. A new code has been generated and sent to the other party.',
    });
  } catch (error) {
    console.error('Error editing transfer order:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to edit transfer order'
    });
  }
});

module.exports = router;