/**
 * catalystService.js  (Python FastAPI backend)
 * ─────────────────────────────────────────────────────────────────
 * HTTP client for the FastAPI backend hosted on Zoho Catalyst.
 *
 * In production: frontend + FastAPI served on same Catalyst domain.
 * In local dev:  Vite proxies /api/* → http://localhost:8000
 * ─────────────────────────────────────────────────────────────────
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

class ApiService {
  getToken()  { return localStorage.getItem('ums_token'); }
  getOrgId()  { return localStorage.getItem('ums_org_id'); }

  buildHeaders(extra = {}) {
    const token = this.getToken();
    const orgId = this.getOrgId();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(orgId ? { 'X-Organization-Id': orgId }       : {}),
      ...extra,
    };
  }

  async request(path, method = 'GET', body = null, queryParams = {}) {
    const url = new URL(`${window.location.origin}${API_BASE}${path}`);
    Object.entries(queryParams).forEach(([k, v]) =>
      v !== undefined && v !== null && url.searchParams.append(k, v)
    );
    const opts = {
      method,
      headers: this.buildHeaders(),
      ...(body ? { body: JSON.stringify(body) } : {}),
    };

    let res = await fetch(url.toString(), opts);

    if (res.status === 401) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        opts.headers = this.buildHeaders();
        res = await fetch(url.toString(), opts);
      }
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        json?.error?.message ||
        json?.detail?.message ||
        (typeof json?.detail === 'string' ? json.detail : null) ||
        `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  async tryRefresh() {
    try {
      const refreshToken = localStorage.getItem('ums_refresh_token');
      if (!refreshToken) return false;
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      localStorage.setItem('ums_token', data.token);
      return true;
    } catch { return false; }
  }

  get(path, query = {})   { return this.request(path, 'GET',    null,  query); }
  post(path, body = {})   { return this.request(path, 'POST',   body); }
  put(path, body = {})    { return this.request(path, 'PUT',    body); }
  delete(path, body = {}) { return this.request(path, 'DELETE', body); }
}

export const catalystService = new ApiService();



// /**
//  * catalystService.js
//  * ─────────────────────────────────────────────────────────────────
//  * Central HTTP client that talks to Zoho Catalyst serverless
//  * functions. All requests include the JWT bearer token and the
//  * organisation header so the backend can enforce multi-tenant
//  * isolation on every call.
//  *
//  * Catalyst Function URLs follow the pattern:
//  *   https://<project>.catalyst.zoho.com/baas/v1/project/<id>/function/<name>/execute
//  *
//  * We use VITE_ env vars so secrets never ship to the browser bundle
//  * except for the public base URL.
//  * ─────────────────────────────────────────────────────────────────
//  */

// const BASE_URL = import.meta.env.VITE_CATALYST_BASE_URL || 'https://api-ums.catalyst.zoho.com';
// const PROJECT_ID = import.meta.env.VITE_CATALYST_PROJECT_ID || '';

// class CatalystService {
//   constructor() {
//     this.baseUrl = `${BASE_URL}/baas/v1/project/${PROJECT_ID}/function`;
//   }

//   /**
//    * Returns the token stored by the auth layer, or null.
//    */
//   getToken() {
//     return localStorage.getItem('ums_token');
//   }

//   /**
//    * Returns org ID stored after login, used for multi-tenant header.
//    */
//   getOrgId() {
//     return localStorage.getItem('ums_org_id');
//   }

//   /**
//    * Build common headers for every request.
//    */
//   buildHeaders(extra = {}) {
//     const token = this.getToken();
//     const orgId = this.getOrgId();
//     return {
//       'Content-Type': 'application/json',
//       ...(token  ? { Authorization: `Bearer ${token}` }      : {}),
//       ...(orgId  ? { 'X-Organization-Id': orgId }            : {}),
//       ...extra,
//     };
//   }

//   /**
//    * Generic fetch wrapper with retry (once on 401 → token refresh).
//    */
//   async request(fnName, method = 'GET', body = null, queryParams = {}) {
//     const url = new URL(`${this.baseUrl}/${fnName}/execute`);
//     Object.entries(queryParams).forEach(([k, v]) =>
//       v !== undefined && v !== null && url.searchParams.append(k, v)
//     );

//     const opts = {
//       method,
//       headers: this.buildHeaders(),
//       ...(body ? { body: JSON.stringify(body) } : {}),
//     };

//     let res = await fetch(url.toString(), opts);

//     // Attempt token refresh once on 401
//     if (res.status === 401) {
//       const refreshed = await this.tryRefresh();
//       if (refreshed) {
//         opts.headers = this.buildHeaders();
//         res = await fetch(url.toString(), opts);
//       }
//     }

//     const json = await res.json().catch(() => ({}));

//     if (!res.ok) {
//       const msg = json?.error?.message || json?.message || `HTTP ${res.status}`;
//       const err = new Error(msg);
//       err.status = res.status;
//       err.data   = json;
//       throw err;
//     }

//     return json;
//   }

//   async tryRefresh() {
//     try {
//       const refreshToken = localStorage.getItem('ums_refresh_token');
//       if (!refreshToken) return false;
//       const res = await fetch(`${this.baseUrl}/auth-api/execute`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ action: 'refresh', refreshToken }),
//       });
//       if (!res.ok) return false;
//       const data = await res.json();
//       localStorage.setItem('ums_token', data.token);
//       return true;
//     } catch {
//       return false;
//     }
//   }

//   // ── Convenience wrappers ───────────────────────────────────────
//   get(fn, query = {})         { return this.request(fn, 'GET',    null,  query); }
//   post(fn, body = {})         { return this.request(fn, 'POST',   body);         }
//   put(fn, body = {})          { return this.request(fn, 'PUT',    body);         }
//   patch(fn, body = {})        { return this.request(fn, 'PATCH',  body);         }
//   delete(fn, body = {})       { return this.request(fn, 'DELETE', body);         }
// }

// export const catalystService = new CatalystService();