/**
 * auth-api/index.js
 * ─────────────────────────────────────────────────────────────────
 * Zoho Catalyst Node.js Serverless Function
 * Handles: login, signup, logout, token validation, refresh
 *
 * Deploy path: functions/auth-api/index.js
 * Environment vars (set in Catalyst Console → Functions → Environment):
 *   JWT_SECRET        - 64-char random hex string
 *   JWT_REFRESH_SECRET- separate 64-char secret for refresh tokens
 *   JWT_EXPIRES_IN    - e.g. "15m"
 *   JWT_REFRESH_EXPIRES_IN - e.g. "7d"
 * ─────────────────────────────────────────────────────────────────
 */

const catalyst = require('zcatalyst-sdk-node');
const jwt      = require('jsonwebtoken');
const bcrypt   = require('bcryptjs');

const JWT_SECRET         = process.env.JWT_SECRET         || 'dev_secret_CHANGE_ME';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev_refresh_CHANGE_ME';
const JWT_EXPIRES        = process.env.JWT_EXPIRES_IN     || '15m';
const JWT_REFRESH_EXPIRES= process.env.JWT_REFRESH_EXPIRES_IN || '7d';

// ── Helpers ────────────────────────────────────────────────────────

function respond(res, status, body) {
  res.status(status).json(body);
}

function signTokens(payload) {
  const token        = jwt.sign(payload, JWT_SECRET,         { expiresIn: JWT_EXPIRES });
  const refreshToken = jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES });
  return { token, refreshToken };
}

function sanitizeUser(row) {
  return {
    id:        row.ROWID,
    name:      row.Name,
    email:     row.Email,
    phone:     row.Phone || '',
    roleId:    row.RoleID,
    isActive:  row.IsActive === true || row.IsActive === 'true',
    orgId:     row.OrgID,
    createdAt: row.CREATEDTIME,
  };
}

// ── Main handler ──────────────────────────────────────────────────

module.exports = async (context, req, res) => {
  const app  = catalyst.initialize(req);
  const ds   = app.datastore();
  const body = req.body || {};

  try {
    switch (body.action) {

      // ── LOGIN ────────────────────────────────────────────────
      case 'login': {
        const { email, password } = body;
        if (!email || !password) return respond(res, 400, { error: { message: 'Email and password required' } });

        const table = ds.table('Users');
        const rows  = await table.getTableRows();  // In production: use query with WHERE clause
        const userRow = rows.find(r => r.Email?.toLowerCase() === email.toLowerCase());

        if (!userRow) return respond(res, 401, { error: { message: 'Invalid credentials' } });

        const match = await bcrypt.compare(password, userRow.PasswordHash);
        if (!match)  return respond(res, 401, { error: { message: 'Invalid credentials' } });
        if (!userRow.IsActive) return respond(res, 403, { error: { message: 'Account is inactive' } });

        // Fetch org
        const orgRow = await ds.table('Organizations').getRow(userRow.OrgID);
        // Fetch role
        const roleRow = await ds.table('Roles').getRow(userRow.RoleID);

        const user = sanitizeUser(userRow);
        const org  = { id: orgRow.ROWID, name: orgRow.Name, plan: orgRow.Plan };
        const role = roleRow?.Name?.toLowerCase() || 'user';

        const tokens = signTokens({ userId: user.id, orgId: org.id, role });

        // Audit log
        await ds.table('AuditLogs').insertRow({
          UserID:      user.id,
          OrgID:       org.id,
          Action:      'LOGIN',
          Description: `${user.name} signed in`,
        });

        return respond(res, 200, { ...tokens, user, org, role });
      }

      // ── SIGNUP ───────────────────────────────────────────────
      case 'signup': {
        const { name, email, password, orgName } = body;
        if (!name || !email || !password || !orgName)
          return respond(res, 400, { error: { message: 'All fields required' } });

        // Check duplicate email
        const existing = await ds.table('Users').getTableRows();
        if (existing.some(r => r.Email?.toLowerCase() === email.toLowerCase()))
          return respond(res, 409, { error: { message: 'Email already registered' } });

        const hash = await bcrypt.hash(password, 12);

        // Create org
        const orgRow = await ds.table('Organizations').insertRow({
          Name:      orgName,
          Plan:      'free',
          IsActive:  true,
        });

        // Get/create admin role for this org
        let roleRow = await ds.table('Roles').getTableRows()
          .then(rows => rows.find(r => r.Name === 'admin' && r.OrgID === orgRow.ROWID));
        if (!roleRow) {
          roleRow = await ds.table('Roles').insertRow({
            Name:        'admin',
            OrgID:       orgRow.ROWID,
            Permissions: JSON.stringify(['create_user','update_user','delete_user','view_users','manage_org','view_audit']),
          });
        }

        // Create user
        const userRow = await ds.table('Users').insertRow({
          Name:         name,
          Email:        email,
          PasswordHash: hash,
          OrgID:        orgRow.ROWID,
          RoleID:       roleRow.ROWID,
          IsActive:     true,
        });

        const user = sanitizeUser(userRow);
        const org  = { id: orgRow.ROWID, name: orgRow.Name, plan: orgRow.Plan };
        const role = 'admin';

        const tokens = signTokens({ userId: user.id, orgId: org.id, role });

        await ds.table('AuditLogs').insertRow({
          UserID:      user.id,
          OrgID:       org.id,
          Action:      'CREATE',
          Description: `Organisation "${orgName}" created by ${name}`,
        });

        return respond(res, 201, { ...tokens, user, org, role });
      }

      // ── VALIDATE ─────────────────────────────────────────────
      case 'validate': {
        const { token } = body;
        if (!token) return respond(res, 400, { error: { message: 'Token required' } });

        let decoded;
        try {
          decoded = jwt.verify(token, JWT_SECRET);
        } catch (err) {
          if (err.name === 'TokenExpiredError')
            return respond(res, 401, { error: { message: 'Token expired', code: 'TOKEN_EXPIRED' } });
          return respond(res, 401, { error: { message: 'Invalid token' } });
        }

        const userRow = await ds.table('Users').getRow(decoded.userId);
        if (!userRow || !userRow.IsActive)
          return respond(res, 401, { error: { message: 'User not found or inactive' } });

        const orgRow  = await ds.table('Organizations').getRow(decoded.orgId);
        const roleRow = await ds.table('Roles').getRow(userRow.RoleID);

        return respond(res, 200, {
          user: sanitizeUser(userRow),
          org:  { id: orgRow.ROWID, name: orgRow.Name, plan: orgRow.Plan },
          role: roleRow?.Name?.toLowerCase() || 'user',
        });
      }

      // ── REFRESH ──────────────────────────────────────────────
      case 'refresh': {
        const { refreshToken } = body;
        if (!refreshToken) return respond(res, 400, { error: { message: 'Refresh token required' } });

        let decoded;
        try {
          decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
        } catch {
          return respond(res, 401, { error: { message: 'Invalid refresh token' } });
        }

        const tokens = signTokens({ userId: decoded.userId, orgId: decoded.orgId, role: decoded.role });
        return respond(res, 200, tokens);
      }

      // ── LOGOUT ───────────────────────────────────────────────
      case 'logout': {
        // JWT is stateless; client discards tokens.
        // For server-side revocation, add token to a blocklist table.
        return respond(res, 200, { message: 'Logged out' });
      }

      default:
        return respond(res, 400, { error: { message: `Unknown action: ${body.action}` } });
    }
  } catch (err) {
    console.error('[auth-api] Error:', err);
    return respond(res, 500, { error: { message: 'Internal server error' } });
  }
};