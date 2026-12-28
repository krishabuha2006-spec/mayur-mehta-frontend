import { apiClient } from './apiClient';

/**
 * Integrations Service — OAuth, Calendar ICS Feeds & Mail (14/14 Endpoints)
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

export const integrationsService = {
  /** GET /integrations/oauth/callback/{provider} */
  handleOAuthCallback: async (provider, params = {}) => {
    const res = await apiClient.get(`/integrations/oauth/callback/${encodeURIComponent(provider)}`, { params });
    return unwrapPayload(res);
  },

  /** GET /calendar/feed/{token} */
  getPublicCalendarFeed: async (token) => {
    const res = await apiClient.get(`/calendar/feed/${encodeURIComponent(token)}`, { responseType: 'text' });
    return res?.data ?? res;
  },

  /** GET /me/integrations */
  getMyIntegrations: async () => {
    const res = await apiClient.get('/me/integrations');
    return unwrapPayload(res);
  },

  /** POST /me/integrations/connect/{provider} */
  connectProvider: async (provider, data = {}) => {
    const res = await apiClient.post(`/me/integrations/connect/${encodeURIComponent(provider)}`, data);
    return unwrapPayload(res);
  },

  /** GET /me/integrations/accounts/{id} */
  getAccountById: async (id) => {
    const res = await apiClient.get(`/me/integrations/accounts/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** DELETE /me/integrations/accounts/{id} */
  disconnectAccount: async (id) => {
    const res = await apiClient.delete(`/me/integrations/accounts/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** PATCH /me/integrations/accounts/{id}/settings */
  updateAccountSettings: async (id, data = {}) => {
    const res = await apiClient.patch(`/me/integrations/accounts/${encodeURIComponent(id)}/settings`, data);
    return unwrapPayload(res);
  },

  /** POST /me/integrations/accounts/{id}/mail/test */
  sendTestMail: async (id, data = {}) => {
    const res = await apiClient.post(`/me/integrations/accounts/${encodeURIComponent(id)}/mail/test`, data);
    return unwrapPayload(res);
  },

  /** GET /me/calendar/feed */
  getMyCalendarFeeds: async () => {
    const res = await apiClient.get('/me/calendar/feed');
    return unwrapList(res, ['feeds', 'tokens', 'items']);
  },

  /** POST /me/calendar/feed */
  createCalendarFeed: async (data = {}) => {
    const res = await apiClient.post('/me/calendar/feed', data);
    return unwrapPayload(res);
  },

  /** DELETE /me/calendar/feed/{id} */
  revokeCalendarFeed: async (id) => {
    const res = await apiClient.delete(`/me/calendar/feed/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** POST /calendar/availability */
  queryAvailability: async (data = {}) => {
    const res = await apiClient.post('/calendar/availability', data);
    return unwrapPayload(res);
  },

  /** GET /integrations/mail/log */
  getMailLog: async (params = {}) => {
    const res = await apiClient.get('/integrations/mail/log', { params });
    return unwrapList(res, ['logs', 'messages', 'items']);
  },

  /** GET /admin/integrations/health */
  getAdminHealth: async () => {
    const res = await apiClient.get('/admin/integrations/health');
    return unwrapPayload(res);
  }
};

export default integrationsService;
