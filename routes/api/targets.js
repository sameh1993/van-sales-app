/**
 * API ??????? ??????? - ?????? ????? ????? ?????? ?????? ?????? ??????? ???????.
 */
const express = require('express');
const router = express.Router();
const targetModel = require('../../models/targetModel');
const authorizationModel = require('../../models/authorizationModel');
const { can, canAny } = require('../../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** ????? ??????? ??????? */
router.get(
  '/',
  can('sales_stats.view'),
  wrap(async (req, res) => {
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'sales_stats.view');
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const rows = await targetModel.list({ repIds: allowedRepIds, month });
    res.json({ rows });
  }),
);

/** ????? ??????? ??????? ????? ???? */
router.get(
  '/achievement',
  can('sales_stats.view'),
  wrap(async (req, res) => {
    const allowedRepIds = authorizationModel.allowedRepIds(req.authorization, 'sales_stats.view');
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const achievement = await targetModel.achievements(allowedRepIds, month);
    res.json({ rows: achievement });
  }),
);

/** ????? ????? ??????? */
router.post(
  '/',
  can('target.set'),
  wrap(async (req, res) => {
    const user = req.session.user;
    const repId = req.body.rep_id || user.repId;
    const month = req.body.month;
    const type = req.body.type;
    const itemId = req.body.item_id;
    const value = req.body.value;

    if (!repId || !month || !type || !value) {
      return res.status(400).json({ error: '???? ????????' });
    }

    const conn = await targetModel.db.pool.getConnection();
    try {
      await targetModel.upsert({ repId, month, type, itemId, value, userId: user.id }, conn);
      await conn.commit();
      res.json({ message: '?? ??????? ?????? ??????' });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }),
);

module.exports = router;