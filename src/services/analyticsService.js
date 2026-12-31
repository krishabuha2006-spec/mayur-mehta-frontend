import { apiClient } from './apiClient';

/**
 * M4.4 Analytics Service — Full Integration (33/33 Endpoints)
 * - Catalog & Metric Queries (5)
 * - Profitability & Cost Coverage (3)
 * - Custom Dashboards & Templates (13)
 * - Dashboard Digest Subscriptions (4)
 * - Metric Targets & Pacing (6)
 * - Company Analytics Settings (2)
 */

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res.data !== undefined ? res.data : res;
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, keys = []) {
  const payload = unwrapPayload(res);
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const k of keys) {
      if (Array.isArray(payload[k])) return payload[k];
    }
  }
  return [];
}

const enc = (val) => encodeURIComponent(String(val || '').trim());

export const analyticsService = {
  // =========================================================================
  // 1. Catalog & Query (5 Endpoints)
  // =========================================================================

  /** GET /analytics/catalog — List permitted analytics metrics grouped by category */
  getCatalog: async (params = {}) => {
    const res = await apiClient.get('/analytics/catalog', { params });
    return unwrapPayload(res);
  },

  /** GET /analytics/catalog/{metricKey} — Get definition & availability of a single metric */
  getMetricDefinition: async (metricKey) => {
    const res = await apiClient.get(`/analytics/catalog/${enc(metricKey)}`);
    return unwrapPayload(res);
  },

  /** POST /analytics/query — Execute a single analytics metric query */
  runQuery: async (body = {}) => {
    const res = await apiClient.post('/analytics/query', body);
    return unwrapPayload(res);
  },

  /** POST /analytics/query/batch — Execute a batch of analytics queries */
  runBatchQuery: async (body = {}) => {
    const res = await apiClient.post('/analytics/query/batch', body);
    return unwrapPayload(res);
  },

  /** POST /analytics/query/export — Queue an async XLSX export for a single query */
  exportQuery: async (body = {}) => {
    const res = await apiClient.post('/analytics/query/export', body);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 2. Profitability (3 Endpoints)
  // =========================================================================

  /** GET /analytics/projects/{projectId}/profitability */
  getProjectProfitability: async (projectId, params = {}) => {
    const res = await apiClient.get(`/analytics/projects/${enc(projectId)}/profitability`, { params });
    return unwrapPayload(res);
  },

  /** GET /analytics/clients/{clientId}/profitability */
  getClientProfitability: async (clientId, params = {}) => {
    const res = await apiClient.get(`/analytics/clients/${enc(clientId)}/profitability`, { params });
    return unwrapPayload(res);
  },

  /** GET /analytics/profitability/coverage */
  getProfitabilityCoverage: async (params = {}) => {
    const res = await apiClient.get('/analytics/profitability/coverage', { params });
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Dashboards & Templates (13 Endpoints)
  // =========================================================================

  /** GET /analytics/dashboards/templates — List standard dashboard templates */
  getDashboardTemplates: async () => {
    const res = await apiClient.get('/analytics/dashboards/templates');
    return unwrapList(res, ['templates', 'items']);
  },

  /** GET /analytics/dashboards/home — Resolve home dashboard for logged-in user */
  getHomeDashboard: async (params = {}) => {
    const res = await apiClient.get('/analytics/dashboards/home', { params });
    return unwrapPayload(res);
  },

  /** POST /analytics/dashboards/from-template — Create a private dashboard copy from a template */
  createDashboardFromTemplate: async (body = {}) => {
    const res = await apiClient.post('/analytics/dashboards/from-template', body);
    return unwrapPayload(res);
  },

  /** GET /analytics/dashboards — List visible dashboards (mine, shared, archived) */
  listDashboards: async (params = {}) => {
    const res = await apiClient.get('/analytics/dashboards', { params });
    return unwrapList(res, ['dashboards', 'items']);
  },

  /** POST /analytics/dashboards — Create a custom dashboard */
  createDashboard: async (body = {}) => {
    const res = await apiClient.post('/analytics/dashboards', body);
    return unwrapPayload(res);
  },

  /** GET /analytics/dashboards/{id} — Get dashboard layout (no computed numbers) */
  getDashboard: async (id) => {
    const res = await apiClient.get(`/analytics/dashboards/${enc(id)}`);
    return unwrapPayload(res);
  },

  /** PUT /analytics/dashboards/{id} — Update dashboard layout with optimistic concurrency version */
  updateDashboard: async (id, body = {}) => {
    const res = await apiClient.put(`/analytics/dashboards/${enc(id)}`, body);
    return unwrapPayload(res);
  },

  /** PATCH /analytics/dashboards/{id}/sharing — Update visibility, sharedRoles, defaultRoles */
  updateDashboardSharing: async (id, body = {}) => {
    const res = await apiClient.patch(`/analytics/dashboards/${enc(id)}/sharing`, body);
    return unwrapPayload(res);
  },

  /** POST /analytics/dashboards/{id}/duplicate — Duplicate visible dashboard as private copy */
  duplicateDashboard: async (id, body = {}) => {
    const res = await apiClient.post(`/analytics/dashboards/${enc(id)}/duplicate`, body);
    return unwrapPayload(res);
  },

  /** POST /analytics/dashboards/{id}/archive — Archive dashboard (restorable within 30 days) */
  archiveDashboard: async (id) => {
    const res = await apiClient.post(`/analytics/dashboards/${enc(id)}/archive`, {});
    return unwrapPayload(res);
  },

  /** POST /analytics/dashboards/{id}/restore — Restore archived dashboard within 30-day window */
  restoreDashboard: async (id) => {
    const res = await apiClient.post(`/analytics/dashboards/${enc(id)}/restore`, {});
    return unwrapPayload(res);
  },

  /** GET /analytics/dashboards/{id}/view — Resolve all dashboard widgets inside viewer scope */
  viewDashboard: async (id, params = {}) => {
    const res = await apiClient.get(`/analytics/dashboards/${enc(id)}/view`, { params });
    return unwrapPayload(res);
  },

  /** POST /analytics/dashboards/{id}/export — Queue an async PDF or XLSX export */
  exportDashboard: async (id, body = {}) => {
    const res = await apiClient.post(`/analytics/dashboards/${enc(id)}/export`, body);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Digests (4 Endpoints)
  // =========================================================================

  /** PUT /analytics/dashboards/{id}/digest — Subscribe or update weekly/monthly digest */
  upsertDashboardDigest: async (id, body = {}) => {
    const res = await apiClient.put(`/analytics/dashboards/${enc(id)}/digest`, body);
    return unwrapPayload(res);
  },

  /** DELETE /analytics/dashboards/{id}/digest — Unsubscribe from dashboard digest */
  deleteDashboardDigest: async (id) => {
    const res = await apiClient.delete(`/analytics/dashboards/${enc(id)}/digest`);
    return unwrapPayload(res);
  },

  /** GET /analytics/digests — List digest subscriptions (own, or all for OWNER/ADMIN with ?all=true) */
  listDigests: async (params = {}) => {
    const res = await apiClient.get('/analytics/digests', { params });
    return unwrapList(res, ['digests', 'items']);
  },

  /** PATCH /analytics/digests/{id} — Pause or resume a digest subscription */
  updateDigest: async (id, body = {}) => {
    const res = await apiClient.patch(`/analytics/digests/${enc(id)}`, body);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 5. Targets (6 Endpoints)
  // =========================================================================

  /** GET /analytics/targets — List visible targets with current progress & pacing */
  listTargets: async (params = {}) => {
    const res = await apiClient.get('/analytics/targets', { params });
    return unwrapList(res, ['targets', 'items']);
  },

  /** POST /analytics/targets — Create a metric target */
  createTarget: async (body = {}) => {
    const res = await apiClient.post('/analytics/targets', body);
    return unwrapPayload(res);
  },

  /** GET /analytics/targets/{id} — Get target with progress */
  getTarget: async (id) => {
    const res = await apiClient.get(`/analytics/targets/${enc(id)}`);
    return unwrapPayload(res);
  },

  /** PATCH /analytics/targets/{id} — Update target name, value, or direction */
  updateTarget: async (id, body = {}) => {
    const res = await apiClient.patch(`/analytics/targets/${enc(id)}`, body);
    return unwrapPayload(res);
  },

  /** POST /analytics/targets/{id}/archive — Archive a target */
  archiveTarget: async (id) => {
    const res = await apiClient.post(`/analytics/targets/${enc(id)}/archive`, {});
    return unwrapPayload(res);
  },

  /** GET /analytics/targets/{id}/progress — Compute live progress, elapsed bps, pacing & projection */
  getTargetProgress: async (id, params = {}) => {
    const res = await apiClient.get(`/analytics/targets/${enc(id)}/progress`, { params });
    return unwrapPayload(res);
  },

  // =========================================================================
  // 6. Settings (2 Endpoints)
  // =========================================================================

  /** GET /analytics/settings — Get company analytics settings */
  getSettings: async () => {
    const res = await apiClient.get('/analytics/settings');
    return unwrapPayload(res);
  },

  /** PATCH /analytics/settings — Update company analytics settings (OWNER/ADMIN only) */
  updateSettings: async (body = {}) => {
    const res = await apiClient.patch('/analytics/settings', body);
    return unwrapPayload(res);
  }
};

export default analyticsService;
