import { catalystService } from './catalystService';

export const userService = {
  // GET /user-api?page=1&limit=20&search=&role=
  async getUsers({ page = 1, limit = 20, search = '', role = '' } = {}) {
    return catalystService.get('user-api', { page, limit, search, role });
  },

  async getUserById(id) {
    return catalystService.get('user-api', { id });
  },

  async createUser({ name, email, password, roleId, phone }) {
    return catalystService.post('user-api', { name, email, password, roleId, phone });
  },

  async updateUser(id, updates) {
    return catalystService.put('user-api', { id, ...updates });
  },

  async deleteUser(id) {
    return catalystService.delete('user-api', { id });
  },

  async getRoles() {
    return catalystService.get('org-api', { resource: 'roles' });
  },

  async getOrgStats() {
    return catalystService.get('org-api', { resource: 'stats' });
  },

  async getAuditLogs({ page = 1, limit = 50 } = {}) {
    return catalystService.get('org-api', { resource: 'audit', page, limit });
  },
};