const express = require('express');
const router = express.Router();
const repTransfer = require('../../models/repTransferModel');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    const { fromRepId, toRepId, items } = req.body;

    // Input validation
    if (!fromRepId || !toRepId || !items || !items.length) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: fromRepId, toRepId, and items are required'
      });
    }

    // Validate that qty > 0
    const totalRequestedQty = items.reduce((sum, item) => sum + (item.qty || 0), 0);
    if (totalRequestedQty <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Total quantity must be greater than zero'
      });
    }

    // Create rep transfer order
    const result = await repTransfer.create(fromRepId, toRepId, items);

    res.status(201).json({
      success: true,
      transferId: result.id,
      transferNo: result.transferNo,
      secretCode: result.secretCode,
      fromRepId: result.fromRepId,
      toRepId: result.toRepId,
      status: result.status,
      message: 'Rep transfer order created successfully. Secret code generated for verification.'
    });
  } catch (error) {
    console.error('Error creating rep transfer order:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create rep transfer order'
    });
  }
});

router.get('/in-transit', authService.hasPermission, async (req, res) => {
  try {
    const receiverId = req.query.receiver_id || 1; // In full implementation, get from auth context

    const transfers = await repTransfer.getIncoming(receiverId);

    // Map the transfers to a response format
    const formattedTransfers = transfers.map(t => ({
      id: t.id,
      code: t.code,
      fromRepId: t.from_rep_id || t.sender_id,
      toRepId: t.to_rep_id || t.receiver_id,
      status: t.status,
      created_at: t.created_at,
    }));

    res.status(200).json({
      success: true,
      transfers: formattedTransfers,
      count: formattedTransfers.length,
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
      const transfer = await repTransfer.findById(id);
      const attempts = transfer ? (transfer.attempts || 0) + 1 : 1;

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
    const completed = await repTransfer.verifyAndComplete(id, code);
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
    const transfer = await repTransfer.findById(id);
    const newAttempts = (transfer ? (transfer.attempts || 0) : 0) + 1;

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

module.exports = router;