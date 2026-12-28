import { apiClient, setClientToken, clearClientToken, getClientToken } from './apiClient';

/**
 * Module M2.6: External Client Portal Service
 * Conforms 100% to Module M2.6 Specification:
 * - 4.1 Client Authentication (/api/v1/client/auth)
 * - 4.2 Client Profile (/api/v1/client/me)
 * - 4.3 Connect Codes (/api/v1/client/connect-codes)
 * - 4.4 Firm Connections & Curated Portal Reads (/api/v1/client/links)
 */

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res.data !== undefined ? res.data : res;
  return payload?.data !== undefined ? payload.data : payload;
}

function normalizeGroupedList(payload, nestedKeys = []) {
  let raw = [];
  if (Array.isArray(payload)) {
    raw = payload;
  } else if (payload && typeof payload === 'object') {
    for (const k of nestedKeys) {
      if (Array.isArray(payload[k])) {
        raw = payload[k];
        break;
      }
    }
  }

  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const matchedNestedKey = nestedKeys.find((k) => Array.isArray(entry[k]));
    if (matchedNestedKey) {
      for (const child of entry[matchedNestedKey]) {
        if (child && typeof child === 'object' && (child._id || child.id)) {
          out.push({
            ...child,
            linkId: child.linkId || entry.linkId,
            firmName: child.firmName || entry.firmName
          });
        }
      }
    } else if (entry._id || entry.id) {
      out.push(entry);
    }
  }
  return out;
}

export const clientPortalService = {
  // =========================================================================
  // 1. Client Authentication (/api/v1/client/auth)
  // =========================================================================

  /**
   * POST /client/auth/register - Self-service registration with anti-enumeration
   */
  register: async ({ email, password, fullName, name, phone }) => {
    const res = await apiClient.post('/client/auth/register', {
      email: String(email).trim().toLowerCase(),
      password,
      name: String(name || fullName || '').trim(),
      phone: phone ? String(phone).trim() : undefined
    });
    return unwrapPayload(res);
  },

  /**
   * POST /client/auth/verify-email - Verify 6-digit email OTP
   */
  verifyEmail: async ({ email, otp }) => {
    const res = await apiClient.post('/client/auth/verify-email', {
      email: String(email).trim().toLowerCase(),
      otp: String(otp).trim()
    });
    const payload = unwrapPayload(res);
    if (payload?.accessToken) {
      setClientToken(payload.accessToken);
    }
    return payload;
  },

  /**
   * POST /client/auth/resend-otp - Resend verification email OTP
   */
  resendOtp: async (email) => {
    const res = await apiClient.post('/client/auth/resend-otp', {
      email: String(email).trim().toLowerCase()
    });
    return unwrapPayload(res);
  },

  /**
   * POST /client/auth/login - Password login with lockout protection
   */
  login: async ({ email, password }) => {
    const res = await apiClient.post('/client/auth/login', {
      email: String(email).trim().toLowerCase(),
      password
    });
    const payload = unwrapPayload(res);
    if (payload?.accessToken) {
      setClientToken(payload.accessToken);
    }
    return payload;
  },

  /**
   * POST /client/auth/refresh - Rotate refresh token via HTTP-only cookie
   */
  refresh: async () => {
    try {
      const res = await apiClient.post('/client/auth/refresh');
      const payload = unwrapPayload(res);
      if (payload?.accessToken) {
        setClientToken(payload.accessToken);
      }
      return payload;
    } catch (err) {
      clearClientToken();
      throw err;
    }
  },

  /**
   * POST /client/auth/logout - Invalidate current session and clear cookie
   */
  logout: async () => {
    try {
      await apiClient.post('/client/auth/logout').catch(() => null);
    } finally {
      clearClientToken();
    }
  },

  /**
   * POST /client/auth/forgot-password - Request password reset email
   */
  forgotPassword: async (email) => {
    const res = await apiClient.post('/client/auth/forgot-password', {
      email: String(email).trim().toLowerCase()
    });
    return unwrapPayload(res);
  },

  /**
   * POST /client/auth/reset-password - Complete password reset via OTP (or token fallback)
   */
  resetPassword: async ({ email, otp, token, newPassword }) => {
    const res = await apiClient.post('/client/auth/reset-password', {
      email: email ? String(email).trim().toLowerCase() : undefined,
      otp: otp ? String(otp).trim() : undefined,
      token: token || undefined,
      newPassword
    });
    return unwrapPayload(res);
  },

  isLoggedIn: () => {
    return Boolean(getClientToken());
  },

  // =========================================================================
  // 2. Client Profile (/api/v1/client/me)
  // =========================================================================

  /**
   * GET /client/me - Get client account profile
   */
  getProfile: async () => {
    const res = await apiClient.get('/client/me');
    return unwrapPayload(res);
  },

  /**
   * PATCH /client/me - Update name or phone
   */
  updateProfile: async (data = {}) => {
    const payload = {
      ...((data.name || data.fullName) ? { name: String(data.name || data.fullName).trim() } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {})
    };
    const res = await apiClient.patch('/client/me', payload);
    return unwrapPayload(res);
  },

  /**
   * POST /client/me/change-password - Change password and revoke other sessions
   */
  changePassword: async ({ currentPassword, newPassword }) => {
    const res = await apiClient.post('/client/me/change-password', {
      currentPassword,
      newPassword
    });
    return unwrapPayload(res);
  },

  /**
   * DELETE /client/me - Soft delete account and revoke active links
   */
  deleteAccount: async () => {
    const res = await apiClient.delete('/client/me');
    clearClientToken();
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Connect Codes (/api/v1/client/connect-codes)
  // =========================================================================

  /**
   * POST /client/connect-codes - Generate a new 10-character human-friendly connect code (e.g. ABCD-EFGH-99)
   */
  generateConnectCode: async () => {
    const res = await apiClient.post('/client/connect-codes');
    return unwrapPayload(res);
  },

  /**
   * GET /client/connect-codes/active - Get active code metadata (expiry, partial code)
   */
  getActiveConnectCode: async () => {
    try {
      const res = await apiClient.get('/client/connect-codes/active');
      return unwrapPayload(res);
    } catch {
      return null;
    }
  },

  /**
   * DELETE /client/connect-codes/active - Revoke active connect code
   */
  revokeActiveConnectCode: async () => {
    const res = await apiClient.delete('/client/connect-codes/active');
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Firm Connections & Curated Portal Reads (/api/v1/client/links)
  // =========================================================================

  /**
   * GET /client/links - List all connected firms for the client account
   */
  getLinks: async () => {
    try {
      const res = await apiClient.get('/client/links');
      const payload = unwrapPayload(res);
      return Array.isArray(payload) ? payload : (payload?.links || []);
    } catch {
      return [];
    }
  },

  /**
   * DELETE /client/links/{linkId} - Disconnect firm link from client side
   */
  disconnectLink: async (linkId) => {
    const res = await apiClient.delete(`/client/links/${linkId}`);
    return unwrapPayload(res);
  },

  /**
   * GET /client/links/{linkId}/projects - List projects for firm matching linked clientRef
   */
  getLinkProjects: async (linkId) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/projects`);
      const payload = unwrapPayload(res);
      return normalizeGroupedList(payload, ['projects', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/projects/{projectId} - Curated project detail (manager, site, stages)
   */
  getProjectDetail: async (linkId, projectId) => {
    const res = await apiClient.get(`/client/links/${linkId}/projects/${projectId}`);
    return unwrapPayload(res);
  },

  /**
   * GET /client/links/{linkId}/projects/{projectId}/files - List files explicitly shared with client
   */
  getProjectFiles: async (linkId, projectId) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/projects/${projectId}/files`);
      const payload = unwrapPayload(res);
      return Array.isArray(payload) ? payload : (payload?.files || []);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/projects/{projectId}/files/{fileId}/download - Stream shared file download
   */
  downloadProjectFile: async (linkId, projectId, fileId, fileName = 'shared-document') => {
    const response = await apiClient.get(
      `/client/links/${linkId}/projects/${projectId}/files/${fileId}/download`,
      { responseType: 'blob' }
    );
    const blob = response instanceof Blob ? response : new Blob([response.data || response]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    return true;
  },

  /**
   * GET /client/links/{linkId}/portfolio - List firm's shareable portfolio showcase items
   */
  getLinkPortfolio: async (linkId) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/portfolio`);
      const payload = unwrapPayload(res);
      return Array.isArray(payload) ? payload : (payload?.items || payload?.portfolio || []);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/projects - Cross-firm aggregated projects list
   */
  getAllProjects: async () => {
    try {
      const res = await apiClient.get('/client/projects');
      const payload = unwrapPayload(res);
      return normalizeGroupedList(payload, ['projects', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/summary - Pending approvals and unread messages summary
   */
  getLinkSummary: async (linkId) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/summary`);
      return unwrapPayload(res);
    } catch {
      return null;
    }
  },

  // =========================================================================
  // 5. Client Portal - Approvals (/api/v1/client/approvals & /links/:id/approvals)
  // =========================================================================

  /**
   * GET /client/approvals - List all approval requests across all linked firms
   */
  getAllApprovals: async (params = {}) => {
    try {
      const res = await apiClient.get('/client/approvals', { params });
      const payload = unwrapPayload(res);
      return normalizeGroupedList(payload, ['approvals', 'requests', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/approvals - List approval requests within a firm link
   */
  getLinkApprovals: async (linkId, params = {}) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/approvals`, { params });
      const payload = unwrapPayload(res);
      return normalizeGroupedList(payload, ['approvals', 'requests', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/approvals/{requestId} - Approval request details, items & timeline
   */
  getApprovalDetail: async (linkId, requestId) => {
    const res = await apiClient.get(`/client/links/${linkId}/approvals/${requestId}`);
    return unwrapPayload(res);
  },

  /**
   * POST /client/links/{linkId}/approvals/{requestId}/items/{itemId}/decision
   * decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED'
   */
  submitApprovalDecision: async (linkId, requestId, itemId, { decision, comment, notes }) => {
    const res = await apiClient.post(
      `/client/links/${linkId}/approvals/${requestId}/items/${itemId}/decision`,
      {
        decision,
        comment: comment?.trim() || undefined,
        notes: notes?.trim() || comment?.trim() || undefined
      }
    );
    return unwrapPayload(res);
  },

  /**
   * POST /client/links/{linkId}/approvals/{requestId}/items/{itemId}/comments
   */
  addApprovalComment: async (linkId, requestId, itemId, text) => {
    const cleanText = typeof text === 'string' ? text.trim() : (text?.comment || text?.text || '').trim();
    const res = await apiClient.post(
      `/client/links/${linkId}/approvals/${requestId}/items/${itemId}/comments`,
      { comment: cleanText, text: cleanText }
    );
    return unwrapPayload(res);
  },

  /**
   * GET /client/links/{linkId}/approvals/{requestId}/items/{itemId}/asset - Stream attachment/asset
   */
  downloadApprovalAsset: async (linkId, requestId, itemId, fileName = 'approval-attachment') => {
    const response = await apiClient.get(
      `/client/links/${linkId}/approvals/${requestId}/items/${itemId}/asset`,
      { responseType: 'blob' }
    );
    const blob = response instanceof Blob ? response : new Blob([response.data || response]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    return true;
  },

  // =========================================================================
  // 6. Client Portal - Chat (/api/v1/client/links/:linkId/chat)
  // =========================================================================

  /**
   * GET /client/links/{linkId}/chat - List project client chat threads for firm link
   */
  getLinkChatThreads: async (linkId) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/chat`);
      const payload = unwrapPayload(res);
      return Array.isArray(payload) ? payload : (payload?.threads || payload?.chats || []);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/links/{linkId}/projects/{projectId}/chat/messages - List chat messages for project
   */
  getProjectChatMessages: async (linkId, projectId, params = {}) => {
    try {
      const res = await apiClient.get(`/client/links/${linkId}/projects/${projectId}/chat/messages`, { params });
      const payload = unwrapPayload(res);
      return Array.isArray(payload) ? payload : (payload?.messages || []);
    } catch {
      return [];
    }
  },

  /**
   * POST /client/links/{linkId}/projects/{projectId}/chat/messages - Send message from client to project chat
   */
  sendProjectChatMessage: async (linkId, projectId, messageText) => {
    const text = typeof messageText === 'string' ? messageText.trim() : (messageText?.text || messageText?.body || '').trim();
    const res = await apiClient.post(`/client/links/${linkId}/projects/${projectId}/chat/messages`, {
      text,
      body: text,
      message: text
    });
    return unwrapPayload(res);
  },

  /**
   * PUT /client/links/{linkId}/projects/{projectId}/chat/read - Mark client chat messages as read
   */
  markProjectChatRead: async (linkId, projectId) => {
    try {
      const res = await apiClient.put(`/client/links/${linkId}/projects/${projectId}/chat/read`);
      return unwrapPayload(res);
    } catch {
      return null;
    }
  },

  /**
   * DELETE /client/links/{linkId}/projects/{projectId}/chat/messages/{messageId} - Delete own chat message
   */
  deleteProjectChatMessage: async (linkId, projectId, messageId) => {
    const res = await apiClient.delete(`/client/links/${linkId}/projects/${projectId}/chat/messages/${messageId}`);
    return unwrapPayload(res);
  },

  /**
   * GET /client/projects/{projectId}/site-photos - Client-safe shared site photos
   */
  getProjectSitePhotos: async (projectId, params = {}) => {
    try {
      const res = await apiClient.get(`/client/projects/${encodeURIComponent(projectId)}/site-photos`, { params });
      return normalizeGroupedList(unwrapPayload(res), ['photos', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/projects/{projectId}/site-updates - Client-safe published site visit summaries
   */
  getProjectSiteUpdates: async (projectId, params = {}) => {
    try {
      const res = await apiClient.get(`/client/projects/${encodeURIComponent(projectId)}/site-updates`, { params });
      return normalizeGroupedList(unwrapPayload(res), ['updates', 'visits', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/projects/{projectId}/meetings - List published client-safe meeting summaries
   */
  getProjectMeetings: async (projectId, params = {}) => {
    try {
      const res = await apiClient.get(`/client/projects/${encodeURIComponent(projectId)}/meetings`, { params });
      return normalizeGroupedList(unwrapPayload(res), ['meetings', 'items']);
    } catch {
      return [];
    }
  },

  /**
   * GET /client/projects/{projectId}/meetings/{id} - Get client-safe meeting summary copy
   */
  getProjectMeetingDetail: async (projectId, meetingId) => {
    const res = await apiClient.get(
      `/client/projects/${encodeURIComponent(projectId)}/meetings/${encodeURIComponent(meetingId)}`
    );
    return unwrapPayload(res);
  },

  /**
   * Legacy / direct portal access by code fallback
   */
  getPortalByCode: async (code) => {
    const res = await apiClient.get(`/portal/${code}`, { silent: true });
    return unwrapPayload(res);
  }
};

export default clientPortalService;

