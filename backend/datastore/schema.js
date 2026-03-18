/**
 * datastore/schema.js
 * ─────────────────────────────────────────────────────────────────
 * Zoho Catalyst Datastore Table Definitions
 *
 * How to apply:
 *   1. Open Catalyst Console → Data Store → Create Table
 *   2. Create each table below with its columns exactly as named
 *   3. Column types: Text, Boolean, Long, DateTime are Catalyst types
 *
 * NOTE: Catalyst automatically adds ROWID, CREATEDTIME, MODIFIEDTIME
 * to every table — do NOT create those columns manually.
 * ─────────────────────────────────────────────────────────────────
 */

const SCHEMA = {

    /**
     * Organizations
     * One row per tenant. Root of multi-tenant isolation.
     * All other tables reference OrgID (= ROWID of this table).
     */
    Organizations: {
      columns: [
        { name: 'Name',     type: 'Text',    maxSize: 100, notNull: true  },
        { name: 'Plan',     type: 'Text',    maxSize: 20,  default: 'free' },  // free|pro|enterprise
        { name: 'IsActive', type: 'Boolean',               default: true  },
      ],
      notes: 'Created automatically on signup. Never share data across orgs.',
    },
  
    /**
     * Roles
     * Scoped to an organisation — each org has its own admin/manager/user roles.
     */
    Roles: {
      columns: [
        { name: 'Name',        type: 'Text', maxSize: 50,   notNull: true },
        { name: 'OrgID',       type: 'Long',                notNull: true },  // FK → Organizations.ROWID
        { name: 'Permissions', type: 'Text', maxSize: 2000, default: '[]' },  // JSON array of permission strings
      ],
      notes: 'Seed: admin, manager, user for each new org on signup.',
    },
  
    /**
     * Users
     * Tenant-scoped user accounts. PasswordHash uses bcrypt (cost 12).
     */
    Users: {
      columns: [
        { name: 'Name',         type: 'Text',    maxSize: 100, notNull: true  },
        { name: 'Email',        type: 'Text',    maxSize: 200, notNull: true  },
        { name: 'PasswordHash', type: 'Text',    maxSize: 200, notNull: true  },
        { name: 'Phone',        type: 'Text',    maxSize: 30                  },
        { name: 'OrgID',        type: 'Long',                  notNull: true  },  // FK → Organizations.ROWID
        { name: 'RoleID',       type: 'Long',                  notNull: true  },  // FK → Roles.ROWID
        { name: 'IsActive',     type: 'Boolean',               default: true  },
      ],
      notes: 'Email must be unique per org. PasswordHash never returned to frontend.',
    },
  
    /**
     * Permissions
     * Fine-grained permission definitions (optional extension table).
     * Currently permissions are stored as JSON in Roles.Permissions.
     * Use this table when you need UI-driven permission management.
     */
    Permissions: {
      columns: [
        { name: 'Name',        type: 'Text', maxSize: 80,  notNull: true },  // e.g. "create_user"
        { name: 'Description', type: 'Text', maxSize: 200                },
        { name: 'OrgID',       type: 'Long',                notNull: true },
      ],
      notes: 'Optional — extend when RBAC needs UI management.',
    },
  
    /**
     * AuditLogs
     * Immutable append-only log of every state-changing operation.
     * Never delete rows from this table.
     */
    AuditLogs: {
      columns: [
        { name: 'UserID',      type: 'Long', notNull: true },   // who performed the action
        { name: 'OrgID',       type: 'Long', notNull: true },   // tenant scoping
        { name: 'Action',      type: 'Text', maxSize: 20,  notNull: true }, // CREATE|UPDATE|DELETE|LOGIN
        { name: 'Description', type: 'Text', maxSize: 500 },
      ],
      notes: 'CREATEDTIME (auto) is the event timestamp. Never update or delete rows.',
    },
  };
  
  module.exports = SCHEMA;
  
  /*
   ──────────────────────────────────────────────────────────────────
   SEED DATA (run once after schema creation)
   ──────────────────────────────────────────────────────────────────
   After schema is live, run the following via Catalyst Functions
   console or a one-time seed script:
  
   Roles to seed per new organisation (created automatically on signup):
     { Name: 'admin',   Permissions: '["create_user","update_user","delete_user","view_users","manage_org","view_audit"]' }
     { Name: 'manager', Permissions: '["view_users","update_user"]' }
     { Name: 'user',    Permissions: '["update_own"]' }
  
   Permissions master list (for Permissions table if used):
     create_user, update_user, delete_user, view_users,
     manage_org, view_audit, update_own
  */