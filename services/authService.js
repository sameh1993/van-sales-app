const PERMISSION_CODES = {
  // Warehouse operations
  'warehouse.view': 'warehouse',
  'warehouse.manage': 'warehouse',
  'issue_voucher.view': 'warehouse',
  'issue_voucher.approve': 'warehouse',
  'receipt_voucher.view': 'warehouse',
  'receipt_voucher.create': 'warehouse',
  'return_voucher.view': 'warehouse',
  'return_voucher.create': 'warehouse',
  'transfer.view': 'warehouse',
  'transfer.create': 'warehouse',
  'warehouse_ledger.view': 'warehouse',
  'car_balance.view': 'warehouse',

  // Sales operations
  'sales_stats.view': 'sales',
  'lost_sales.view': 'sales',
  'rep_daily_followup.view': 'sales',
  'invoice.view': 'sales',
  'invoice.create': 'sales',
  'invoice_return.create': 'sales',
  'invoice_return.review': 'sales',
  'target.set': 'sales',
  'forecast.propose': 'sales',
  'forecast.view': 'sales',
  'forecast.approve': 'sales',

  // Finance operations
  'cash_transfer.request': 'finance',
  'cash_transfer.confirm': 'finance',
  'collection.review': 'finance',
  'supplier_payment.request': 'finance',
  'supplier_payment.approve': 'finance',
  'supplier_payment.execute': 'finance',
  'expense.create': 'finance',
  'treasury.view': 'finance',
  'supplier_statement.view': 'finance',
  'customer_statement.view': 'finance',
  'aging.view': 'finance',
  'rep_statement.view': 'finance',
  'report.view': 'reports',

  // Customer/Supplier management
  'customer.manage': 'customers',
  'supplier.manage': 'suppliers',

  // Report viewing
  'report.view': 'reports',
};

async function getUserPermissions(userId) {
  // In a full implementation, this would query the database
  // For now, return empty array - authorization is checked per-endpoint
  return [];
}

async function hasPermission(userId, permissionCode) {
  const permissions = await getUserPermissions(userId);
  return permissions.some(p => p.code === permissionCode);
}

async function getPermissionScope(userId, permissionCode) {
  const permissions = await getUserPermissions(userId);
  const grant = permissions.find(p => p.code === permissionCode);
  return grant ? grant.scope : null;
}

async function getAllPermissions(userId) {
  const permissions = await getUserPermissions(userId);
  return permissions.map(p => p.code);
}

async function hasAllScope(userId, permissionCode) {
  const permissions = await getUserPermissions(userId);
  const grant = permissions.find(p => p.code === permissionCode);
  return grant && grant.scope === 'all';
}

async function hasOwnScope(userId, permissionCode) {
  const permissions = await getUserPermissions(userId);
  const grant = permissions.find(p => p.code === permissionCode);
  return grant && grant.scope === 'own';
}

async function hasTeamScope(userId, permissionCode) {
  const permissions = await getUserPermissions(userId);
  const grant = permissions.find(p => p.code === permissionCode);
  return grant && grant.scope === 'team';
}

module.exports = {
  hasPermission,
  getPermissionScope,
  getAllPermissions,
  hasAllScope,
  hasOwnScope,
  hasTeamScope,
  PERMISSION_CODES
};