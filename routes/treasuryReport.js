const express = require('express');
const router = express.Router();
const treasuryModel = require('../models/treasuryModel');
const { safeMessage } = require('../middleware/asyncHandler');
const authorizationModel = require('../models/authorizationModel');
const { requireLogin, can } = require('../middleware/auth');

function treasuryScope(req) {
  return authorizationModel.allowedRepIds(req.authorization, 'treasury.view');
}

function canAccessTreasury(req, treasury) {
  if (!treasury) return false;
  const scope = treasuryScope(req);
  if (scope === null) return true;
  return treasury.rep_id !== null && scope.includes(Number(treasury.rep_id));
}

router.get(
  '/',
  requireLogin,
  can('treasury.view'),
  async (req, res) => {
    try {
      const scope = treasuryScope(req);
      const treasuries = await treasuryModel.list(scope === null ? {} : { repIds: scope });
      
      // Get main treasury stats
      const mainTreasury = treasuries.find(t => t.type === 'main');
      const repTreasuries = treasuries.filter(t => t.type === 'rep');
      
      // Get recent transactions for main treasury
      let mainTxns = [], mainClosings = [];
      if (mainTreasury) {
        [mainTxns] = await treasuryModel.transactions(mainTreasury.id);
        [mainClosings] = await treasuryModel.closings(mainTreasury.id);
      }
      
      // Calculate totals across all treasuries
      let totalMainBalance = 0, totalRepBalance = 0, totalCollected = 0, totalPaid = 0;
      
      // Get recent transactions across all
      let allRecentTxns = [];
      for (const treasury of treasuries) {
        const txns = await treasuryModel.transactions(treasury.id);
        allRecentTxns = allRecentTxns.concat(txns.slice(0, 5));
      }
      
      // Get last 10 closings for main
      if (mainTreasury) {
        [mainClosings] = await treasuryModel.closings(mainTreasury.id);
      }
      
      // Render the standalone treasury report page
      res.render('treasury-report', {
        pageTitle: 'تقرير الخزينة',
        active: 'treasuries',
        mainTreasury,
        repTreasuries,
        mainTxns: mainTxns.slice(0, 10),
        mainClosings: mainClosings.slice(0, 10),
        totalMainBalance: mainTreasury ? mainTreasury.balance : 0,
        totalRepBalance: repTreasuries.reduce((sum, t) => sum + (t.balance || 0), 0),
        allRecentTxns: allRecentTxns.slice(0, 15),
      });
    } catch (err) {
      console.error(err);
      req.flash('error', safeMessage(err));
      res.redirect('/');
    }
  }
);

module.exports = router;