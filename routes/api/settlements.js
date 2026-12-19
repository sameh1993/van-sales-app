const express = require('express');
const router = express.Router();
const settlementModel = require('../../models/settlementModel');
const authService = require('../../services/authService');

router.post('/', authService.hasPermission, async (req, res) => {
  try {
    const { repId, settlementDate, totalSales, totalExpenses, cashAmount } = req.body;

    // Input validation
    if (!repId || !settlementDate || totalSales === undefined || totalExpenses === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: repId, settlementDate, totalSales, and totalExpenses are required'
      });
    }

    // Create or get pending settlement
    const result = await settlementModel.createOrGet(repId, settlementDate);

    if (result.message) {
      // Existing pending settlement found
      return res.status(200).json({
        success: true,
        existing: true,
        id: result.id,
        repId: result.rep_id,
        settlementDate: result.settlement_date,
        status: result.status,
        totalSales: result.total_sales,
        totalExpenses: result.total_expenses,
        netBalance: result.net_balance,
        cashAmount: result.cash_amount,
        message: 'Existing pending settlement found for this rep and date.'
      });
    }

    // New settlement created - update totals if provided
    if (totalSales !== undefined || totalExpenses !== undefined) {
      await settlementModel.updateTotals(
        result.id,
        totalSales !== undefined ? totalSales : result.total_sales,
        totalExpenses !== undefined ? totalExpenses : result.total_expenses,
        cashAmount !== undefined ? cashAmount : result.cash_amount
      );
    }

    // Get the updated record
    const [settlement] = await settlementModel.getById(result.id);

    res.status(201).json({
      success: true,
      existing: false,
      id: settlement.id,
      repId: settlement.rep_id,
      settlementDate: settlement.settlement_date,
      status: settlement.status,
      totalSales: settlement.total_sales,
      totalExpenses: settlement.total_expenses,
      netBalance: settlement.net_balance,
      cashAmount: settlement.cash_amount,
      message: 'Settlement record created successfully.'
    });
  } catch (error) {
    console.error('Error creating settlement:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create settlement'
    });
  }
});

router.put('/:id', authService.hasPermission, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, totalSales, totalExpenses, cashAmount, notes } = req.body;

    // Input validation
    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'Invalid input: status is required'
      });
    }

    // Update settlement status
    const statusUpdated = await settlementModel.updateStatus(id, status, notes);

    if (!statusUpdated) {
      return res.status(404).json({
        success: false,
        error: 'Settlement not found or cannot be updated (may already be finalized)'
      });
    }

    // Update totals if provided
    if (totalSales !== undefined || totalExpenses !== undefined || cashAmount !== undefined) {
      await settlementModel.updateTotals(id, totalSales !== undefined ? totalSales : undefined, totalExpenses !== undefined ? totalExpenses : undefined, cashAmount !== undefined ? cashAmount : undefined);
    }

    // Get the updated record
    const [settlement] = await settlementModel.getById(id);

    res.status(200).json({
      success: true,
      id: settlement.id,
      status: settlement.status,
      totalSales: settlement.total_sales,
      totalExpenses: settlement.total_expenses,
      netBalance: settlement.net_balance,
      cashAmount: settlement.cash_amount,
      notes: settlement.notes,
      message: 'Settlement updated successfully.'
    });
  } catch (error) {
    console.error('Error updating settlement:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update settlement'
    });
  }
});

router.get('/in-transit', authService.hasPermission, async (req, res) => {
  try {
    const repId = req.query.repId || 1; // In full implementation, get from auth context

    const { rows, total } = await settlementModel.getPaginated(repId, 'pending');

    res.status(200).json({
      success: true,
      settlements: rows,
      count: rows.length,
      total: total,
    });
  } catch (error) {
    console.error('Error fetching settlement in-transit list:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch settlement in-transit list'
    });
  }
});

module.exports = router;