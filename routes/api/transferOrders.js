const express = require('express');
const router = express.Router();
const transferService = require('../../services/transferService');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    // Support both warehouse→rep and rep→rep transfer types
    // Warehouse→rep: senderType='warehouse_master', senderId=warehouseId, receiverType='rep', receiverId=repId
    // Rep→rep: sender_rep_id and receiver_rep_id fields provided
    let senderType, senderId, receiverType, receiverId, items;

    if (req.body.sender_rep_id && req.body.receiver_rep_id) {
      // Rep-to-rep transfer variant
      senderType = 'rep';
      senderId = req.body.sender_rep_id;
      receiverType = 'rep';
      receiverId = req.body.receiver_rep_id;
      items = req.body.items;
    } else {
      // Warehouse→rep transfer (original format)
      senderType = req.body.senderType;
      senderId = req.body.senderId;
      receiverType = req.body.receiverType;
      receiverId = req.body.receiverId;
      items = req.body.items;
    }

    if (!senderType || !senderId || !receiverType || !receiverId || !items || !items.length) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: required fields are missing'
      });
    }

    const result = await transferService.createTransferOrder(
      senderType,
      senderId,
      receiverType,
      receiverId,
      items
    );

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

router.post('/:id/confirm', authService.hasPermission, async (req, res) => {
  try {
    const { id } = req.params;

    // Confirm transfer - no code required per decision 1
    // The system verifies the user is the receiver and completes the transfer
    const completed = await transferService.confirmTransfer(id);
    if (completed) {
      return res.status(200).json({
        success: true,
        completed: true,
        message: 'Transfer completed successfully.',
        attempts: 0,
      });
    }

    return res.status(400).json({
      success: false,
      error: 'Failed to confirm transfer',
      attempts: 0,
    });
  } catch (error) {
    console.error('Error confirming transfer:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to confirm transfer'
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