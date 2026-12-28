import {
  apiClient,
  setVendorToken,
  clearVendorToken,
  getVendorToken,
  refreshVendorToken
} from './apiClient';

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res.data !== undefined ? res.data : res;
  if (payload && typeof payload === 'object' && payload.data !== undefined && !Array.isArray(payload.data)) {
    return payload.data;
  }
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, preferredKeys = []) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  const root = res.data !== undefined ? res.data : res;
  if (Array.isArray(root)) return root;
  const inner = root?.data && !Array.isArray(root.data) ? root.data : root;
  const keys = [...preferredKeys, 'rfqs', 'workOrders', 'updates', 'links', 'items', 'data'];
  for (const k of keys) {
    if (Array.isArray(inner?.[k])) return inner[k];
    if (Array.isArray(root?.[k])) return root[k];
  }
  return [];
}

function companyConfig(companyId, extra = {}) {
  const { vendorLinkId, ...rest } = extra;
  const cfg = { ...rest };
  const headers = { ...(rest.headers || {}) };
  if (companyId) {
    headers['x-vendor-company-id'] = companyId;
    cfg.params = { ...(rest.params || {}), companyId };
  }
  if (vendorLinkId && !headers['x-vendor-link-id']) {
    headers['x-vendor-link-id'] = vendorLinkId;
  }
  if (Object.keys(headers).length > 0) cfg.headers = headers;
  return cfg;
}

/**
 * External Vendor Portal Service (23 Backend Endpoints)
 *
 * Auth (6):
 * - POST /vendor/auth/register
 * - POST /vendor/auth/login
 * - POST /vendor/auth/refresh
 * - POST /vendor/auth/logout
 * - POST /vendor/auth/forgot-password
 * - POST /vendor/auth/reset-password
 *
 * Profile (4):
 * - GET  /vendor/me
 * - POST /vendor/auth/change-password
 * - GET  /vendor/links
 * - POST /vendor/connect/redeem
 *
 * RFQs & Quotes (8):
 * - GET  /vendor/rfqs
 * - GET  /vendor/rfqs/{rfqId}
 * - POST /vendor/rfqs/{rfqId}/decline
 * - GET  /vendor/rfqs/{rfqId}/my-quote
 * - POST /vendor/rfqs/{rfqId}/quotes/draft
 * - POST /vendor/quotes/{quoteId}/submit
 * - POST /vendor/quotes/{quoteId}/revise
 * - POST /vendor/quotes/{quoteId}/withdraw
 *
 * Work Orders (5):
 * - GET  /vendor/work-orders
 * - GET  /vendor/work-orders/{id}
 * - POST /vendor/work-orders/{id}/accept
 * - GET  /vendor/work-orders/{id}/updates
 * - POST /vendor/work-orders/{id}/updates
 */
export const vendorPortalService = {
  isLoggedIn: () => Boolean(getVendorToken()),

  // =========================================================
  // 1. Vendor Portal - Auth (6 Endpoints)
  // =========================================================

  /** POST /vendor/auth/register */
  register: async ({ name, fullName, companyName, email, phone, password, gstNumber }) => {
    const resolvedName = String(companyName || name || fullName || '').trim();
    const res = await apiClient.post('/vendor/auth/register', {
      name: resolvedName,
      email: String(email || '').trim().toLowerCase(),
      phone: String(phone || '').trim(),
      password,
      ...(gstNumber && String(gstNumber).trim() ? { gstNumber: String(gstNumber).trim() } : {})
    });
    const payload = unwrapPayload(res);
    if (payload?.accessToken) setVendorToken(payload.accessToken);
    return payload;
  },

  /** POST /vendor/auth/login */
  login: async ({ email, password }) => {
    const res = await apiClient.post('/vendor/auth/login', {
      email: String(email || '').trim().toLowerCase(),
      password
    });
    const payload = unwrapPayload(res);
    if (payload?.accessToken) setVendorToken(payload.accessToken);
    return payload;
  },

  /** POST /vendor/auth/refresh */
  refresh: async () => refreshVendorToken(),

  /** POST /vendor/auth/logout */
  logout: async () => {
    try {
      await apiClient.post('/vendor/auth/logout', {});
    } catch {
      // Clear local session regardless
    } finally {
      clearVendorToken();
    }
    return true;
  },

  /** POST /vendor/auth/forgot-password */
  forgotPassword: async (email) => {
    const res = await apiClient.post('/vendor/auth/forgot-password', {
      email: String(email || '').trim().toLowerCase()
    });
    return unwrapPayload(res);
  },

  /** POST /vendor/auth/reset-password */
  resetPassword: async ({ token, otp, newPassword, password }) => {
    const resolvedPassword = newPassword ?? password;
    const res = await apiClient.post('/vendor/auth/reset-password', {
      token: String(token || otp || '').trim(),
      newPassword: resolvedPassword,
      password: resolvedPassword
    });
    return unwrapPayload(res);
  },

  // =========================================================
  // 2. Vendor Portal - Profile & Firm Links (4 Endpoints)
  // =========================================================

  /** GET /vendor/me */
  getMe: async () => {
    const res = await apiClient.get('/vendor/me');
    const data = unwrapPayload(res);
    return data?.vendor || data?.user || data;
  },

  /** POST /vendor/auth/change-password */
  changePassword: async ({ currentPassword, newPassword }) => {
    const res = await apiClient.post('/vendor/auth/change-password', {
      currentPassword,
      newPassword
    });
    return unwrapPayload(res);
  },

  /** GET /vendor/links */
  getLinks: async () => {
    const res = await apiClient.get('/vendor/links');
    return unwrapList(res, ['links', 'firms', 'items']);
  },

  /** POST /vendor/connect/redeem */
  redeemConnectCode: async (code) => {
    const res = await apiClient.post('/vendor/connect/redeem', {
      code: String(code || '').trim().toUpperCase()
    });
    return unwrapPayload(res);
  },

  // =========================================================
  // 3. Vendor Portal - RFQs & Quotes (8 Endpoints)
  // =========================================================

  /** GET /vendor/rfqs */
  getRfqs: async (companyId = '', params = {}) => {
    const res = await apiClient.get('/vendor/rfqs', companyConfig(companyId, { params }));
    return unwrapList(res, ['rfqs', 'items']);
  },

  /** GET /vendor/rfqs/{rfqId} */
  getRfqById: async (rfqId, companyId = '') => {
    const res = await apiClient.get(`/vendor/rfqs/${encodeURIComponent(rfqId)}`, companyConfig(companyId));
    const data = unwrapPayload(res);
    return data?.rfq || data;
  },

  /** POST /vendor/rfqs/{rfqId}/decline */
  declineRfq: async (rfqId, companyId = '', reason = '') => {
    const res = await apiClient.post(
      `/vendor/rfqs/${encodeURIComponent(rfqId)}/decline`,
      { reason: reason?.trim() || 'Unable to participate at this time' },
      companyConfig(companyId)
    );
    return unwrapPayload(res);
  },

  /** GET /vendor/rfqs/{rfqId}/my-quote */
  getMyQuote: async (rfqId, companyId = '') => {
    try {
      const res = await apiClient.get(`/vendor/rfqs/${encodeURIComponent(rfqId)}/my-quote`, companyConfig(companyId, { silent: true }));
      const data = unwrapPayload(res);
      return data?.quote || data;
    } catch {
      return null;
    }
  },

  /** POST /vendor/rfqs/{rfqId}/quotes/draft */
  saveQuoteDraft: async (rfqId, companyId = '', data = {}) => {
    const res = await apiClient.post(`/vendor/rfqs/${encodeURIComponent(rfqId)}/quotes/draft`, data, companyConfig(companyId));
    const payload = unwrapPayload(res);
    return payload?.quote || payload;
  },

  /** POST /vendor/quotes/{quoteId}/submit */
  submitQuote: async (quoteId, companyId = '', data = {}) => {
    const res = await apiClient.post(`/vendor/quotes/${encodeURIComponent(quoteId)}/submit`, data, companyConfig(companyId));
    const payload = unwrapPayload(res);
    return payload?.quote || payload;
  },

  /** POST /vendor/quotes/{quoteId}/revise */
  reviseQuote: async (quoteId, companyId = '', data = {}) => {
    const res = await apiClient.post(`/vendor/quotes/${encodeURIComponent(quoteId)}/revise`, data, companyConfig(companyId));
    const payload = unwrapPayload(res);
    return payload?.quote || payload;
  },

  /** POST /vendor/quotes/{quoteId}/withdraw */
  withdrawQuote: async (quoteId, companyId = '', reason = '') => {
    const res = await apiClient.post(
      `/vendor/quotes/${encodeURIComponent(quoteId)}/withdraw`,
      { reason: reason?.trim() || 'Withdrawn by vendor' },
      companyConfig(companyId)
    );
    return unwrapPayload(res);
  },

  // =========================================================
  // 4. Vendor Portal - Work Orders (5 Endpoints)
  // =========================================================

  /** GET /vendor/work-orders */
  getWorkOrders: async (companyId = '', params = {}) => {
    const res = await apiClient.get('/vendor/work-orders', companyConfig(companyId, { params }));
    return unwrapList(res, ['workOrders', 'orders', 'items']);
  },

  /** GET /vendor/work-orders/{id} */
  getWorkOrderById: async (workOrderId, companyId = '') => {
    const res = await apiClient.get(`/vendor/work-orders/${encodeURIComponent(workOrderId)}`, companyConfig(companyId));
    const data = unwrapPayload(res);
    return data?.workOrder || data;
  },

  /** POST /vendor/work-orders/{id}/accept */
  acceptWorkOrder: async (workOrderId, companyId = '', data = {}) => {
    const res = await apiClient.post(`/vendor/work-orders/${encodeURIComponent(workOrderId)}/accept`, data, companyConfig(companyId));
    return unwrapPayload(res);
  },

  /** GET /vendor/work-orders/{id}/updates */
  getWorkOrderUpdates: async (workOrderId, companyId = '') => {
    const res = await apiClient.get(`/vendor/work-orders/${encodeURIComponent(workOrderId)}/updates`, companyConfig(companyId));
    return unwrapList(res, ['updates', 'items']);
  },

  /** POST /vendor/uploads - Upload external vendor site photos or quote attachments */
  uploadFiles: async (vendorLinkId, files = [], { kind = 'WORK_UPDATE', refId = '', companyId = '' } = {}) => {
    if (!vendorLinkId) {
      throw new Error('Active vendor link ID is required to upload files');
    }
    const list = Array.isArray(files) ? files.filter(Boolean) : [files].filter(Boolean);
    if (list.length === 0) return { files: [], fileIds: [] };

    const fd = new FormData();
    fd.append('kind', kind);
    if (refId) fd.append('refId', refId);
    list.forEach((file) => fd.append('files', file));

    const cfg = companyConfig(companyId, {
      headers: {
        'x-vendor-link-id': vendorLinkId,
        'Content-Type': undefined
      }
    });
    const res = await apiClient.post('/vendor/uploads', fd, cfg);
    const payload = unwrapPayload(res);
    const uploaded = Array.isArray(payload) ? payload : (payload?.files || payload?.items || []);
    const fileIds =
      payload?.fileIds ||
      uploaded.map((f) => f?._id || f?.id || f?.fileId || (typeof f === 'string' ? f : '')).filter(Boolean);
    return { files: uploaded, fileIds };
  },

  /** POST /vendor/work-orders/{id}/updates - Milestone progress update (JSON) */
  submitWorkOrderUpdate: async (workOrderId, companyId = '', data = {}) => {
    const summaryText =
      (data.summary && String(data.summary).trim()) ||
      [data.milestone?.trim(), data.notes?.trim()].filter(Boolean).join(' — ');
    const photoUrls = Array.isArray(data.photos)
      ? data.photos.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
      : [];
    const fileIds = Array.isArray(data.fileIds)
      ? data.fileIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];

    const pct = Number(data.reportedPercent ?? data.progressPercent ?? 0);
    const body = {
      reportedPercent: pct,
      progressPercent: pct,
      ...(summaryText ? { summary: summaryText } : {}),
      ...(photoUrls.length > 0 ? { photos: photoUrls } : {}),
      ...(fileIds.length > 0 ? { fileIds } : {})
    };
    const res = await apiClient.post(`/vendor/work-orders/${encodeURIComponent(workOrderId)}/updates`, body, companyConfig(companyId));
    return unwrapPayload(res);
  }
};

export default vendorPortalService;
