const money = require('../lib/money');
const settingsModel = require('./settingsModel');

async function unitCosts(conn, today, itemMap, itemIds) {
  const method = (await settingsModel.getSetting(conn, 'inventory_cost_method', today)) || 'moving_average';
  if (method !== 'moving_average' && method !== 'purchase_price') {
    throw new Error(`طريقة تقييم المخزون غير مدعومة: ${method}`);
  }
  const costs = new Map();
  for (const itemId of itemIds) {
    const item = itemMap.get(itemId);
    const cost = method === 'purchase_price'
      ? item.purchase_price
      : (money.isZero(item.avg_cost) ? item.purchase_price : item.avg_cost);
    costs.set(itemId, money.round(cost || '0', 4));
  }
  return costs;
}

function totalCogs(lines, bonusLines, unitCostMap) {
  return [...lines, ...bonusLines].reduce((total, line) => {
    const cost = unitCostMap.get(line.itemId) || '0.0000';
    return money.add(total, money.mulQty(cost, line.stockQty));
  }, '0.0000');
}

module.exports = { unitCosts, totalCogs };
