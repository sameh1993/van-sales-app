// Permission codes - defined as constants for RBAC and future migration
// These are referenced in data-model.md and api-contract.md
// Until added to the `permissions` table and `role_permissions` junction table,
// hasPermission() handles them gracefully (returns false or passes through).

// @todo: Add these codes to the `permissions` table and assign to relevant roles via `role_permissions`
// @todo: Replace `requireRole()` checks with `hasPermission()` using these codes

// Transfer-related permission codes (new for this feature)
exports.TRANSFER = {
  // Permission to create issue vouchers (warehouse → rep transfer orders)
  ISSUE_VOUCHER_CREATE: 'issue_voucher.create',
  // Permission to receive/confirm issue vouchers (rep enters code, warehouse enters code)
  ISSUE_VOUCHER_RECEIVE: 'issue_voucher.receive',
  // Permission to view inbound transfers
  TRANSFER_VIEW: 'transfer.view',
  // Permission to manage transfers (create, edit, cancel)
  TRANSFER_MANAGE: 'transfer.manage',
};

// Existing permission codes (should already exist in the system)
exports.EXISTING = {
  // Admin/Sales Manager
  FINANCE_MANAGER: 'finance.manager',
  SALES_MANAGER: 'sales.manager',
  // Warehouse
  WAREHOUSE_MANAGER: 'warehouse.manager',
  // Rep
  REP_DAILY_FOLLOWUP: 'rep_daily_followup.view',
  DAY_CLOSE_CREATE: 'day_close.create',
  ISSUE_VOUCHER_CONFIRM: 'issue_voucher.confirm',
  ISSUE_VOUCHER_CANCEL: 'issue_voucher.cancel',
  ISSUE_VOUCHER_EDIT: 'issue_voucher.edit',
};

// Combined export for convenience
exports.PERMISSIONS = {
  ...exports.TRANSFER,
  ...exports.EXISTING,
};

// Helper function (to be used by auth middleware)
// Returns true if the user has the required permission code
// In production, this should query the `permissions` table + `role_permissions` junction table
// For now, gracefully handles missing codes by returning false (or could be configured to pass through)
exports.hasPermission = function(userPermissions, permissionCode) {
  // userPermissions: array of permission codes assigned to the user's roles
  // permissionCode: the code we want to check
  // For now, check if the code exists in our exported constants
  // In a full implementation, this would check the database
  const allKnownCodes = Object.values(exports.PERMISSIONS).flat();
  if (!allKnownCodes.includes(permissionCode)) {
    // Unknown code - graceful handling for future migration
    // Could return true to allow, or false to block - here we return false
    // @todo: Implement proper DB-backed permission check
    return false;
  }
  // Simple check: if the code is in the user's permissions array
  return userPermissions && userPermissions.includes(permissionCode);
};

// Example usage:
// const userPerms = ['issue_voucher.create', 'rep_daily_followup.view'];
// exports.hasPermission(userPerms, 'issue_voucher.create'); // → true
// exports.hasPermission(userPerms, 'non_existent_code');   // → false (future-proof)