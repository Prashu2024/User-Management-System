/**
 * userService.js — calls FastAPI REST endpoints
 * All paths are relative to /api/v1 (set in catalystService)
 */
import { catalystService } from './catalystService';

export const userService = {

  // ── Users ──────────────────────────────────────────────────────
  getUsers({ page = 1, limit = 10, search = '', role = '' } = {}) {
    return catalystService.get('/users', { page, limit, search, role });
  },

  getUserById(id) {
    return catalystService.get(`/users/${id}`);
  },

  createUser({ name, email, password, roleId, phone }) {
    return catalystService.post('/users', { name, email, password, roleId, phone });
  },

  updateUser(id, updates) {
    return catalystService.put(`/users/${id}`, updates);
  },

  deleteUser(id) {
    return catalystService.delete(`/users/${id}`);
  },

  // ── Org ────────────────────────────────────────────────────────
  getRoles() {
    return catalystService.get('/org/roles');
  },

  getOrgStats() {
    return catalystService.get('/org/stats');
  },

  getAuditLogs({ page = 1, limit = 20 } = {}) {
    return catalystService.get('/org/audit', { page, limit });
  },
};


// import { catalystService } from './catalystService';

// export const userService = {
//   // GET /user-api?page=1&limit=20&search=&role=
//   async getUsers({ page = 1, limit = 20, search = '', role = '' } = {}) {
//     return catalystService.get('/users', { page, limit, search, role });
//   },

//   async getUserById(id) {
//     return catalystService.get('/users/${ id }');
//   },

//   async createUser({ name, email, password, roleId, phone }) {
//     return catalystService.post('/user-api', { name, email, password, roleId, phone });
//   },

//   async updateUser(id, updates) {
//     return catalystService.put('/user-api', { id, ...updates });
//   },

//   async deleteUser(id) {
//     return catalystService.delete('/user-api', { id });
//   },

//   async getRoles() {
//     return catalystService.get('/org-api', { resource: 'roles' });
//   },

//   async getOrgStats() {
//     return catalystService.get('/org-api', { resource: 'stats' });
//   },

//   async getAuditLogs({ page = 1, limit = 50 } = {}) {
//     return catalystService.get('/org-api', { resource: 'audit', page, limit });
//   },
// };