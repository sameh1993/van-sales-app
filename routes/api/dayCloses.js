const express = require('express');
const router = express.Router();
const dayCloseModel = require('../../models/dayCloseModel');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    const { repId, date } = req.body;

    // Input validation
    if (!repId || !date) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: repId and date are required'
      });
    }

    // Create or get open day close
    const result = await dayCloseModel.createOrGet(repId, date);

    if (result.message) {
      // Existing open day close found
      return res.status(200).json({
        success: true,
        existing: true,
        id: result.id,
        repId: result.rep_id,
        date: result.date,
        status: result.status,
        totalSales: result.total_sales,
        totalExpenses: result.total_expenses,
        netBalance: result.net_balance,
        message: 'Existing open day close found for this rep and date.'
      });
    }

    // New day close created
    res.status(201).json({
      success: true,
      existing: false,
      id: result.id,
      repId: result.rep_id,
      date: result.date,
      status: result.status,
      totalSales: result.total_sales,
      totalExpenses: result.total_expenses,
      netBalance: result.net_balance,
      message: 'Day close record created successfully.'
    });
  } catch (error) {
    console.error('Error creating day close:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create day close'
    });
  }
});

router.put('/:id/totals', authService.hasPermission, async (req, res) => {
  try {
    const { id } = req.params;
    const { totalSales, totalExpenses } = req.body;

    // Input validation
    if (totalSales === undefined || totalExpenses === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: totalSales and totalExpenses are required'
      });
    }

    // Validate that values are non-negative decimals
    if (typeof totalSales !== 'number' || typeof totalExpenses !== 'number') {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: totalSales and totalExpenses must be numbers'
      });
    }

    // Update totals
    const updated = await dayCloseModel.updateTotals(id, totalSales, totalExpenses);

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'Day close record not found or cannot be updated (may be already closed)'
      });
    }

    // Get the updated record
    const [dayClose] = await dayCloseModel.getById(id);

    res.status(200).json({
      success: true,
      id: dayClose.id,
      totalSales: dayClose.total_sales,
      totalExpenses: dayClose.total_expenses,
      netBalance: dayClose.net_balance,
      message: 'Day close totals updated successfully.'
    });
  } catch (error) {
    console.error('Error updating day close totals:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update day close totals'
    });
  }
});

router.post('/:id/close', authService.hasPermission, async (req, res) => {
  try {
    const { id } = req.params;

    // Close the day
    const closed = await dayCloseModel.closeDay(id);

    if (!closed) {
      return res.status(400).json({
        success: false,
        error: 'Cannot close day close record not found or already closed'
      });
    }

    // Get the updated record
    const [dayClose] = await dayCloseModel.getById(id);

    res.status(200).json({
      success: true,
      id: dayClose.id,
      status: dayClose.status,
      closedAt: dayClose.closed_at,
      closedBy: dayClose.closed_by,
      message: 'Day close completed successfully. Day is now closed.'
    });
  } catch (error) {
    console.error('Error closing day close:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to close day close'
    });
  }
});

module.exports = router;