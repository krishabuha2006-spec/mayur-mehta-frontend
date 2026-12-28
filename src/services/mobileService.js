import { apiClient } from './apiClient';

/**
 * Mobile, Mobile Auth, Mobile Sync & Admin Mobile Service (21/21 Endpoints)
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

export const mobileService = {
  // Mobile (12)
  getConfig: async (params = {}) => unwrapPayload(await apiClient.get('/mobile/config', { params })),
  getBootstrap: async () => unwrapPayload(await apiClient.get('/mobile/bootstrap')),
  getBadges: async () => unwrapPayload(await apiClient.get('/mobile/badges')),
  getPreferences: async () => unwrapPayload(await apiClient.get('/mobile/preferences')),
  updatePreferences: async (data = {}) => unwrapPayload(await apiClient.put('/mobile/preferences', data)),
  getDevices: async () => unwrapList(await apiClient.get('/mobile/devices'), ['devices', 'items']),
  upsertCurrentDevice: async (data = {}) => unwrapPayload(await apiClient.put('/mobile/devices/current', data)),
  unlinkCurrentPushToken: async () => unwrapPayload(await apiClient.delete('/mobile/devices/current/push')),
  signOutDevice: async (id) => unwrapPayload(await apiClient.delete(`/mobile/devices/${encodeURIComponent(id)}`)),
  sendTestPush: async (data = {}) => unwrapPayload(await apiClient.post('/mobile/push/test', data)),
  getPushDeliveryStatus: async (id) => unwrapPayload(await apiClient.get(`/mobile/push/deliveries/${encodeURIComponent(id)}`)),
  resolveDeeplink: async (data = {}) => unwrapPayload(await apiClient.post('/mobile/deeplink/resolve', data)),

  // Mobile Auth (4)
  login: async (data = {}) => unwrapPayload(await apiClient.post('/mobile/auth/login', data)),
  refresh: async (data = {}) => unwrapPayload(await apiClient.post('/mobile/auth/refresh', data)),
  logout: async (data = {}) => unwrapPayload(await apiClient.post('/mobile/auth/logout', data)),
  logoutAll: async () => unwrapPayload(await apiClient.post('/mobile/auth/logout-all', {})),

  // Mobile Sync (2)
  getSyncChanges: async (entity, params = {}) =>
    unwrapPayload(await apiClient.get(`/mobile/sync/${encodeURIComponent(entity)}/changes`, { params })),
  getSyncIds: async (entity, params = {}) =>
    unwrapPayload(await apiClient.get(`/mobile/sync/${encodeURIComponent(entity)}/ids`, { params })),

  // Admin Mobile (3)
  getAdminConfigs: async () => unwrapList(await apiClient.get('/admin/mobile/config'), ['configs', 'items']),
  updateAdminConfig: async (platform, data = {}) =>
    unwrapPayload(await apiClient.put(`/admin/mobile/config/${encodeURIComponent(platform)}`, data)),
  getAdminHealth: async () => unwrapPayload(await apiClient.get('/admin/mobile/health'))
};

export default mobileService;
