/**
 * org-api/index.js
 * ─────────────────────────────────────────────────────────────────
 * Zoho Catalyst Serverless Function — Organisation / Role / Audit APIs
 *
 * GET ?resource=stats    → org-level dashboard stats
 * GET ?resource=roles    → list roles for the org
 * GET ?resource=audit    → paginated audit log for the org
 * POST (resource=roles)  → create a new role (admin only)
 * ─────────────────────────────────────────────────────────────────
 */

const catalyst = require('zcatalyst-sdk-node');
const { withAuth } = require('../middleware/auth');

module.exports = withAuth(async (context, req, res, decoded) => {
  const app      = catalyst.initialize(req);
  const ds       = app.datastore();
  const method   = req.method?.toUpperCase();
  const query    = req.query || {};
  const body     = req.body || {};
  const orgId    = decoded.orgId;
  const resource = query.resource || body.resource;

  // ── GET stats ────────────────────────────────────────────────────
  if (method === 'GET' && resource === 'stats') {
    const [users, roles, audit] = await Promise.all([
      ds.table('Users').getTableRows(),
      ds.table('Roles').getTableRows(),
      ds.table('AuditLogs').getTableRows(),
    ]);

    const orgUsers = users.filter(u => String(u.OrgID) === String(orgId));
    const orgRoles = roles.filter(r => String(r.OrgID) === String(orgId));
    const orgAudit = audit.filter(a => String(a.OrgID) === String(orgId));

    // Role breakdown
    const roleBreakdown = orgRoles.map(r => ({
      role:  r.Name,
      count: orgUsers.filter(u => String(u.RoleID) === String(r.ROWID)).length,
    }));

    // Growth: users added this month vs last month
    const now     = new Date();
    const thisMonth = orgUsers.filter(u => {
      const d = new Date(u.CREATEDTIME);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    const lastMonth = orgUsers.filter(u => {
      const d = new Date(u.CREATEDTIME);
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return d.getMonth() === lm.getMonth() && d.getFullYear() === lm.getFullYear();
    }).length;
    const userGrowth = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : 0;

    return res.status(200).json({
      totalUsers:  orgUsers.length,
      activeUsers: orgUsers.filter(u => u.IsActive === true || u.IsActive === 'true').length,
      totalRoles:  orgRoles.length,
      auditCount:  orgAudit.length,
      roleBreakdown,
      userGrowth,
    });
  }

  // ── GET roles ────────────────────────────────────────────────────
  if (method === 'GET' && resource === 'roles') {
    const rows = await ds.table('Roles').getTableRows();
    const roles = rows
      .filter(r => String(r.OrgID) === String(orgId))
      .map(r => ({
        id:          r.ROWID,
        name:        r.Name,
        permissions: JSON.parse(r.Permissions || '[]'),
      }));
    return res.status(200).json({ roles });
  }

  // ── GET audit logs ───────────────────────────────────────────────
  if (method === 'GET' && resource === 'audit') {
    if (decoded.role !== 'admin')
      return res.status(403).json({ error: { message: 'Admin access required for audit logs' } });

    const all  = await ds.table('AuditLogs').getTableRows();
    const logs = all
      .filter(a => String(a.OrgID) === String(orgId))
      .sort((a, b) => new Date(b.CREATEDTIME) - new Date(a.CREATEDTIME));

    const page  = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, parseInt(query.limit) || 20);
    const start = (page - 1) * limit;

    return res.status(200).json({
      logs: logs.slice(start, start + limit).map(l => ({
        id:          l.ROWID,
        userId:      l.UserID,
        action:      l.Action,
        description: l.Description,
        createdAt:   l.CREATEDTIME,
      })),
      total: logs.length,
    });
  }

  // ── POST create role ─────────────────────────────────────────────
  if (method === 'POST' && resource === 'roles') {
    if (decoded.role !== 'admin')
      return res.status(403).json({ error: { message: 'Admin access required' } });

    const { name, permissions = [] } = body;
    if (!name?.trim()) return res.status(400).json({ error: { message: 'Role name required' } });

    const row = await ds.table('Roles').insertRow({
      Name:        name.trim(),
      OrgID:       orgId,
      Permissions: JSON.stringify(permissions),
    });

    return res.status(201).json({
      role: { id: row.ROWID, name: row.Name, permissions },
    });
  }

  return res.status(400).json({ error: { message: 'Invalid resource or method' } });
}, 'view_users');