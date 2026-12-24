import { apiClient } from './apiClient';

/**
 * M3.5 Leads Service — Full Integration (38/38 Endpoints)
 * - Pipeline stages, duplicate check, board, column paging, summary, funnel, today, trash, CSV export/import & bulk assign
 * - Website intake configuration & key management + public intake endpoint
 * - Lead CRUD, restore, anonymise, assign, stage move, lost, reopen, convert
 * - Lead activities & follow-ups lifecycle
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

function triggerBlobDownload(response, fileName) {
  const blob = response instanceof Blob ? response : new Blob([response?.data || response]);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
  return true;
}

export const leadService = {
  // =========================================================================
  // 1. Pipeline Meta, Board, Analytics, Bulk & Intake Config (15 Endpoints)
  // =========================================================================

  /** GET /leads/stages */
  getStages: async () => {
    const res = await apiClient.get('/leads/stages');
    return unwrapList(res, ['stages', 'items']);
  },

  /** GET /leads/duplicates-check */
  checkDuplicates: async (params = {}) => {
    const res = await apiClient.get('/leads/duplicates-check', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/board */
  getBoard: async (params = {}) => {
    const res = await apiClient.get('/leads/board', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/board/column */
  getBoardColumn: async (params = {}) => {
    const res = await apiClient.get('/leads/board/column', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/summary */
  getSummary: async (params = {}) => {
    const res = await apiClient.get('/leads/summary', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/funnel */
  getFunnel: async (params = {}) => {
    const res = await apiClient.get('/leads/funnel', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/today */
  getTodayPanel: async (params = {}) => {
    const res = await apiClient.get('/leads/today', { params });
    return unwrapPayload(res);
  },

  /** GET /leads/trash */
  getTrash: async (params = {}) => {
    const res = await apiClient.get('/leads/trash', { params });
    return unwrapList(res, ['leads', 'items']);
  },

  /** GET /leads/export */
  exportLeadsCsv: async (params = {}, fileName = 'leads.csv') => {
    const res = await apiClient.get('/leads/export', { params, responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** POST /leads/import - Import leads CSV (dry-run or apply) */
  importLeadsCsv: async (fileOrData, { dryRun = true } = {}) => {
    if (fileOrData instanceof File || fileOrData instanceof Blob) {
      const fd = new FormData();
      fd.append('file', fileOrData);
      const res = await apiClient.post('/leads/import', fd, {
        params: { dryRun },
        headers: { 'Content-Type': undefined }
      });
      return unwrapPayload(res);
    }
    const res = await apiClient.post('/leads/import', fileOrData, { params: { dryRun } });
    return unwrapPayload(res);
  },

  /** POST /leads/assign-bulk */
  assignBulk: async (data = {}) => {
    const res = await apiClient.post('/leads/assign-bulk', data);
    return unwrapPayload(res);
  },

  /** GET /leads/intake */
  getIntakeConfig: async () => {
    const res = await apiClient.get('/leads/intake');
    return unwrapPayload(res);
  },

  /** PUT /leads/intake */
  updateIntakeConfig: async (data = {}) => {
    const res = await apiClient.put('/leads/intake', data);
    return unwrapPayload(res);
  },

  /** POST /leads/intake/key */
  generateIntakeKey: async () => {
    const res = await apiClient.post('/leads/intake/key');
    return unwrapPayload(res);
  },

  /** DELETE /leads/intake/key */
  revokeIntakeKey: async () => {
    const res = await apiClient.delete('/leads/intake/key');
    return unwrapPayload(res);
  },

  // =========================================================================
  // 2. Lead CRUD & Lifecycle (11 Endpoints)
  // =========================================================================

  /** POST /leads */
  createLead: async (data = {}) => {
    const res = await apiClient.post('/leads', data);
    return unwrapPayload(res);
  },

  /** GET /leads */
  getLeads: async (params = {}) => {
    const res = await apiClient.get('/leads', { params });
    return unwrapList(res, ['leads', 'items']);
  },

  /** GET /leads/{id} */
  getLeadById: async (id) => {
    const res = await apiClient.get(`/leads/${id}`);
    return unwrapPayload(res);
  },

  /** PATCH /leads/{id} */
  updateLead: async (id, data = {}) => {
    const res = await apiClient.patch(`/leads/${id}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /leads/{id} */
  deleteLead: async (id) => {
    const res = await apiClient.delete(`/leads/${id}`);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/restore */
  restoreLead: async (id) => {
    const res = await apiClient.post(`/leads/${id}/restore`);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/anonymise */
  anonymiseLead: async (id) => {
    const res = await apiClient.post(`/leads/${id}/anonymise`);
    return unwrapPayload(res);
  },

  /** PUT /leads/{id}/assign */
  assignLead: async (id, data = {}) => {
    const res = await apiClient.put(`/leads/${id}/assign`, data);
    return unwrapPayload(res);
  },

  /** PUT /leads/{id}/stage */
  moveLeadStage: async (id, data = {}) => {
    const res = await apiClient.put(`/leads/${id}/stage`, data);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/lost */
  markLeadLost: async (id, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/lost`, data);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/reopen */
  reopenLead: async (id, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/reopen`, data);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/convert - Convert lead into Client and optional Project */
  convertLead: async (id, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/convert`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Lead Activities & Follow-Ups (10 Endpoints)
  // =========================================================================

  /** GET /leads/{id}/activities */
  getLeadActivities: async (id, params = {}) => {
    const res = await apiClient.get(`/leads/${id}/activities`, { params });
    return unwrapList(res, ['activities', 'items']);
  },

  /** POST /leads/{id}/activities */
  logLeadActivity: async (id, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/activities`, data);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/activities/{activityId}/void */
  voidLeadActivity: async (id, activityId, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/activities/${activityId}/void`, data);
    return unwrapPayload(res);
  },

  /** POST /leads/{id}/follow-ups */
  scheduleFollowUp: async (id, data = {}) => {
    const res = await apiClient.post(`/leads/${id}/follow-ups`, data);
    return unwrapPayload(res);
  },

  /** GET /follow-ups */
  getFollowUps: async (params = {}) => {
    const res = await apiClient.get('/follow-ups', { params });
    return unwrapList(res, ['followUps', 'items']);
  },

  /** GET /follow-ups/today */
  getTodayFollowUps: async (params = {}) => {
    const res = await apiClient.get('/follow-ups/today', { params });
    return unwrapList(res, ['followUps', 'items']);
  },

  /** PATCH /follow-ups/{id} */
  updateFollowUp: async (followUpId, data = {}) => {
    const res = await apiClient.patch(`/follow-ups/${followUpId}`, data);
    return unwrapPayload(res);
  },

  /** POST /follow-ups/{id}/done */
  completeFollowUp: async (followUpId, data = {}) => {
    const res = await apiClient.post(`/follow-ups/${followUpId}/done`, data);
    return unwrapPayload(res);
  },

  /** POST /follow-ups/{id}/skip */
  skipFollowUp: async (followUpId, data = {}) => {
    const res = await apiClient.post(`/follow-ups/${followUpId}/skip`, data);
    return unwrapPayload(res);
  },

  /** POST /follow-ups/{id}/cancel */
  cancelFollowUp: async (followUpId, data = {}) => {
    const res = await apiClient.post(`/follow-ups/${followUpId}/cancel`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Public Website Enquiry Intake (1 Endpoint)
  // =========================================================================

  /** POST /public/lead-intake/{keyId} */
  submitPublicEnquiry: async (keyId, data = {}) => {
    const res = await apiClient.post(`/public/lead-intake/${keyId}`, data);
    return unwrapPayload(res);
  }
};

export default leadService;
