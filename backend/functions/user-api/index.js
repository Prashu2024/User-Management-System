/**
 * user-api/index.js
 * ─────────────────────────────────────────────────────────────────
 * Zoho Catalyst Serverless Function — User CRUD API
 *
 * GET    ?page&limit&search&role  → list users (paginated, filtered)
 * GET    ?id=<rowid>              → get single user
 * POST                            → create user
 * PUT                             → update user
 * DELETE                          → delete user
 *
 * All endpoints enforce:
 *   - JWT authentication (Authorization: Bearer <token>)
 *   - Multi-tenant isolation (X-Organization-Id header)
 *   - RBAC (admin / manager / user)
 * ─────────────────────────────────────────────────────────────────
 */

const catalyst  = require('zcatalyst-sdk-node');
const bcrypt    = require('bcryptjs');
const { withAuth }             = require('../middleware/auth');
const { validateCreateUser, validateUpdateUser, throwIfInvalid } = require('../middleware/validate');

// ── Helpers ────────────────────────────────────────────────────────

function sanitize(row) {
  return {
    id:        row.ROWID,
    name:      row.Name,
    email:     row.Email,
    phone:     row.Phone || '',
    roleId:    row.RoleID,
    isActive:  row.IsActive === true || row.IsActive === 'true',
    orgId:     row.OrgID,
    createdAt: row.CREATEDTIME,
    updatedAt: row.MODIFIEDTIME,
  };
}

async function auditLog(ds, { userId, orgId, action, description }) {
  await ds.table('AuditLogs').insertRow({ UserID: userId, OrgID: orgId, Action: action, Description: description });
}

// ── Handler ────────────────────────────────────────────────────────

module.exports = withAuth(async (context, req, res, decoded) => {
  const app    = catalyst.initialize(req);
  const ds     = app.datastore();
  const method = req.method?.toUpperCase();
  const body   = req.body || {};
  const query  = req.query || {};
  const orgId  = decoded.orgId;

  // ── GET ──────────────────────────────────────────────────────────
  if (method === 'GET') {
    // Single user by id
    if (query.id) {
      const row = await ds.table('Users').getRow(query.id);
      if (!row || String(row.OrgID) !== String(orgId))
        return res.status(404).json({ error: { message: 'User not found' } });
      return res.status(200).json({ user: sanitize(row) });
    }

    // List users — paginated, scoped to org
    const allRows = await ds.table('Users').getTableRows();
    let rows = allRows.filter(r => String(r.OrgID) === String(orgId));

    // Search
    if (query.search) {
      const q = query.search.toLowerCase();
      rows = rows.filter(r =>
        r.Name?.toLowerCase().includes(q) ||
        r.Email?.toLowerCase().includes(q)
      );
    }

    // Role filter
    if (query.role) {
      rows = rows.filter(r => String(r.RoleID) === String(query.role));
    }

    const total = rows.length;
    const page  = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, parseInt(query.limit) || 20);
    const start = (page - 1) * limit;
    const paged = rows.slice(start, start + limit).map(sanitize);

    return res.status(200).json({ users: paged, total, page, limit });
  }

  // ── POST (create) ────────────────────────────────────────────────
  if (method === 'POST') {
    // Only admins can create users
    if (decoded.role !== 'admin')
      return res.status(403).json({ error: { message: 'Admin role required to create users' } });

    throwIfInvalid(validateCreateUser(body));

    // Duplicate check within org
    const existing = await ds.table('Users').getTableRows();
    if (existing.some(r => r.Email?.toLowerCase() === body.email.toLowerCase() && String(r.OrgID) === String(orgId)))
      return res.status(409).json({ error: { message: 'Email already exists in this organisation' } });

    const hash = await bcrypt.hash(body.password, 12);

    const newRow = await ds.table('Users').insertRow({
      Name:         body.name.trim(),
      Email:        body.email.trim().toLowerCase(),
      PasswordHash: hash,
      Phone:        body.phone || '',
      RoleID:       body.roleId,
      OrgID:        orgId,
      IsActive:     true,
    });

    await auditLog(ds, {
      userId: decoded.userId, orgId,
      action: 'CREATE',
      description: `User "${body.name}" created by ${decoded.userId}`,
    });

    return res.status(201).json({ user: sanitize(newRow), message: 'User created' });
  }

  // ── PUT (update) ─────────────────────────────────────────────────
  if (method === 'PUT') {
    throwIfInvalid(validateUpdateUser(body));

    const row = await ds.table('Users').getRow(body.id);
    if (!row || String(row.OrgID) !== String(orgId))
      return res.status(404).json({ error: { message: 'User not found' } });

    // Managers can update anyone; users can only update themselves
    if (decoded.role === 'user' && String(row.ROWID) !== String(decoded.userId))
      return res.status(403).json({ error: { message: 'You can only update your own profile' } });

    const updates = {};
    if (body.name)     updates.Name     = body.name.trim();
    if (body.email)    updates.Email    = body.email.trim().toLowerCase();
    if (body.phone !== undefined) updates.Phone = body.phone;
    if (body.roleId && decoded.role === 'admin') updates.RoleID   = body.roleId;
    if (body.isActive !== undefined && decoded.role === 'admin') updates.IsActive = body.isActive;
    if (body.password) {
      if (body.currentPassword) {
        const valid = await bcrypt.compare(body.currentPassword, row.PasswordHash);
        if (!valid) return res.status(400).json({ error: { message: 'Current password is incorrect' } });
      }
      updates.PasswordHash = await bcrypt.hash(body.password, 12);
    }

    await ds.table('Users').updateRow({ ROWID: body.id, ...updates });

    await auditLog(ds, {
      userId: decoded.userId, orgId,
      action: 'UPDATE',
      description: `User ${body.id} updated by ${decoded.userId}`,
    });

    return res.status(200).json({ message: 'User updated' });
  }

  // ── DELETE ───────────────────────────────────────────────────────
  if (method === 'DELETE') {
    if (decoded.role !== 'admin')
      return res.status(403).json({ error: { message: 'Admin role required to delete users' } });

    const { id } = body;
    if (!id) return res.status(400).json({ error: { message: 'User ID required' } });

    // Prevent self-deletion
    if (String(id) === String(decoded.userId))
      return res.status(400).json({ error: { message: 'You cannot delete your own account' } });

    const row = await ds.table('Users').getRow(id);
    if (!row || String(row.OrgID) !== String(orgId))
      return res.status(404).json({ error: { message: 'User not found' } });

    await ds.table('Users').deleteRow(id);

    await auditLog(ds, {
      userId: decoded.userId, orgId,
      action: 'DELETE',
      description: `User "${row.Name}" (${id}) deleted by ${decoded.userId}`,
    });

    return res.status(200).json({ message: 'User deleted' });
  }

  return res.status(405).json({ error: { message: `Method ${method} not allowed` } });
}, 'view_users');