// Which admin pages a signed-in account may open. A module page's key is also
// the privilege that grants it; Admins can open every page.

const ADMIN_ONLY_PAGES = new Set(['users', 'branches', 'sales-officers', 'audit-logs']);
// These show every customer's data. Sales Officers have My Dashboard for their own.
const NOT_FOR_SALES_OFFICERS = new Set(['dashboard', 'analytics']);

// Where an account lands when the page it asked for is not available to it.
const LANDING_PAGES = ['so-dashboard', 'dashboard', 'leads', 'kyc', 'forms', 'analytics', 'appointments', 'technician', 'users'];

const roleIs = (account, pattern) => pattern.test(String(account?.role || '').trim());

/**
 * True when the account may open this page.
 *
 * The Backups page is the exception: who may use it is decided by the server
 * (BACKUP_ALLOWED_ROLES), not by a role name here. Pass `{ backups: true }` once
 * GET /api/admin/backups/access has said yes. The server enforces it anyway (403).
 */
export function canOpenPage(account, page, { backups = false } = {}) {
  if (page === 'backups') return backups === true;
  if (page === 'so-dashboard') return roleIs(account, /^sales\s*officer$/i);
  if (roleIs(account, /^admin$/i)) return true;
  if (ADMIN_ONLY_PAGES.has(page)) return false;
  if (NOT_FOR_SALES_OFFICERS.has(page) && roleIs(account, /^sales\s*officer$/i)) return false;
  return (account?.permissions || []).includes(page);
}

/** The first page this account may open, or null when it has none. */
export const landingPage = (account, options) => LANDING_PAGES.find((page) => canOpenPage(account, page, options)) || null;
