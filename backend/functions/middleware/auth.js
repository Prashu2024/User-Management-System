/**
 * middleware/auth.js
 * ─────────────────────────────────────────────────────────────────
 * Reusable JWT auth + RBAC middleware for all Catalyst functions.
 * Validates Bearer token, injects decoded payload, enforces multi-
 * tenant isolation by cross-checking X-Organization-Id header.
 * ─────────────────────────────────────────────────────────────────
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_CHANGE_ME';

/**
 * RBAC permission matrix.
 * Add new permissions here as the app grows.
 */
const PERMISSIONS = {
  admin:   ['create_user','update_user','delete_user','view_users','manage_org','view_audit','update_own'],
  manager: ['view_users','update_user','update_own'],
  user:    ['update_own'],
};

/**
 * authenticate(req)
 * Extracts and verifies the Bearer token.
 * Returns decoded payload { userId, orgId, role } or throws.
 */
function authenticate(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    const err = new Error('Authentication required');
    err.status = 401;
    throw err;
  }

  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    const err = new Error(e.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
    err.status = 401;
    throw err;
  }
}

/**
 * authorize(decoded, permission)
 * Checks if the caller's role has the given permission.
 */
function authorize(decoded, permission) {
  const allowed = PERMISSIONS[decoded.role] || [];
  if (!allowed.includes(permission)) {
    const err = new Error(`Permission denied: ${permission} requires higher role`);
    err.status = 403;
    throw err;
  }
}

/**
 * enforceOrgIsolation(decoded, req)
 * Ensures the X-Organization-Id header matches the token's orgId.
 * Prevents cross-tenant data access.
 */
function enforceOrgIsolation(decoded, req) {
  const headerOrgId = req.headers?.['x-organization-id'] || req.headers?.['X-Organization-Id'];
  if (headerOrgId && String(headerOrgId) !== String(decoded.orgId)) {
    const err = new Error('Organization mismatch — cross-tenant access denied');
    err.status = 403;
    throw err;
  }
}

/**
 * withAuth(handler, permission?)
 * Wraps a Catalyst function handler with auth + optional permission check.
 *
 * Usage:
 *   module.exports = withAuth(async (context, req, res, decoded) => {
 *     // decoded.userId, decoded.orgId, decoded.role available here
 *   }, 'view_users');
 */
function withAuth(handler, permission = null) {
  return async (context, req, res) => {
    try {
      const decoded = authenticate(req);
      enforceOrgIsolation(decoded, req);
      if (permission) authorize(decoded, permission);
      return await handler(context, req, res, decoded);
    } catch (err) {
      return res.status(err.status || 500).json({
        error: { message: err.message, status: err.status || 500 },
      });
    }
  };
}

module.exports = { authenticate, authorize, enforceOrgIsolation, withAuth, PERMISSIONS };