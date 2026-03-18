/**
 * authService.js  (Python FastAPI backend)
 * Calls the FastAPI /api/v1/auth/* endpoints.
 */
import { catalystService } from './catalystService';

export const authService = {
  async login(email, password) {
    const data = await catalystService.post('/auth/login', { email, password });
    if (data.org?.id) localStorage.setItem('ums_org_id', data.org.id);
    if (data.refreshToken) localStorage.setItem('ums_refresh_token', data.refreshToken);
    return data;
  },

  async signup({ name, email, password, orgName }) {
    const data = await catalystService.post('/auth/signup', {
      name, email, password, orgName,
    });
    if (data.org?.id) localStorage.setItem('ums_org_id', data.org.id);
    if (data.refreshToken) localStorage.setItem('ums_refresh_token', data.refreshToken);
    return data;
  },

  async logout() {
    await catalystService.post('/auth/logout').catch(() => {});
    localStorage.removeItem('ums_org_id');
    localStorage.removeItem('ums_refresh_token');
  },

  async validateToken(token) {
    return catalystService.post('/auth/validate', { token });
  },
};


// import { catalystService } from './catalystService';

// export const authService = {
//   async login(email, password) {
//     const data = await catalystService.post('auth-api', { action: 'login', email, password });
//     if (data.org?.id) localStorage.setItem('ums_org_id', data.org.id);
//     if (data.refreshToken) localStorage.setItem('ums_refresh_token', data.refreshToken);
//     return data;
//   },

//   async signup({ name, email, password, orgName }) {
//     const data = await catalystService.post('auth-api', {
//       action: 'signup', name, email, password, orgName,
//     });
//     if (data.org?.id) localStorage.setItem('ums_org_id', data.org.id);
//     if (data.refreshToken) localStorage.setItem('ums_refresh_token', data.refreshToken);
//     return data;
//   },

//   async logout() {
//     await catalystService.post('auth-api', { action: 'logout' });
//     localStorage.removeItem('ums_org_id');
//     localStorage.removeItem('ums_refresh_token');
//   },

//   async validateToken(token) {
//     return catalystService.post('auth-api', { action: 'validate', token });
//   },
// };