const fs = require('fs');
let s = fs.readFileSync('D:/task/van-sales-app/models/routeModel.js', 'utf8');
const old = `module.exports = {
  DAY_NAMES, list, findById, create, update, repOptions, customerOptions,
  listDistributionRoutes, getDistributionRoute, listDistributionRouteCustomers,
  saveDistributionRoute, listRepOptions, listAssignments, outstandingInvoicesForReps,
  scopeWhere, normalizeCode,
};`;
const neu = `async function hasMovementsForRoute(routeOrId, conn) {
  const route = (routeOrId && typeof routeOrId === 'object') ? routeOrId : await findById(routeOrId, conn);
  if (!route) return false;
  return hasMovements(conn, route.warehouse_id || null, route.treasury_id || null);
}

module.exports = {
  DAY_NAMES, list, findById, create, update, repOptions, customerOptions,
  listDistributionRoutes, getDistributionRoute, listDistributionRouteCustomers,
  saveDistributionRoute, listRepOptions, listAssignments, outstandingInvoicesForReps,
  scopeWhere, normalizeCode, hasMovements: hasMovementsForRoute,
};`;
if (!s.includes(old)) { console.log('NOT FOUND'); process.exit(2); }
fs.writeFileSync('D:/task/van-sales-app/models/routeModel.js', s.replace(old, neu));
console.log('ok');
