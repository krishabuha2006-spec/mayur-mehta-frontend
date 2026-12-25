/**
 * Client for the standalone AI Agent Backend (`frontend/agent-backend` on port 5055).
 * Sends user context headers (`x-user-role`, `x-company-id`, `x-user-id`).
 */
const AGENT_BASE_URL = String(
  import.meta.env.VITE_AGENT_BACKEND_URL || 'http://localhost:5055'
).replace(/\/+$/, '');

function buildHeaders(user) {
  const role = String(user?.role || 'MEMBER').toUpperCase();
  const companyId = String(user?.companyId || user?.company?._id || user?.company?.id || 'default');
  const userId = String(user?._id || user?.id || user?.email || 'anonymous');
  return {
    'Content-Type': 'application/json',
    'x-user-role': role,
    'x-company-id': companyId,
    'x-user-id': userId
  };
}

async function request(path, { method = 'GET', body, user, timeoutMs = 6000 } = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${AGENT_BASE_URL}${path}`, {
      method,
      headers: buildHeaders(user),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.message || `Agent backend error (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export const agentBackendService = {
  baseUrl: AGENT_BASE_URL,

  health: () => request('/health', { timeoutMs: 3000 }),

  sendText: ({ text, mode = 'agent', language = 'en-IN', user }) =>
    request('/api/assistant/text', {
      method: 'POST',
      body: { text, mode, language },
      user
    }),

  confirmAction: ({ actionId, params, user }) =>
    request(`/api/assistant/actions/${encodeURIComponent(actionId)}/confirm`, {
      method: 'POST',
      body: params ? { params } : {},
      user
    }),

  cancelAction: ({ actionId, user }) =>
    request(`/api/assistant/actions/${encodeURIComponent(actionId)}/cancel`, {
      method: 'POST',
      user
    }),

  undoAction: ({ actionId, user }) =>
    request(`/api/assistant/actions/${encodeURIComponent(actionId)}/undo`, {
      method: 'POST',
      user
    }),

  getHistory: ({ user, limit = 30 } = {}) =>
    request(`/api/assistant/history?limit=${encodeURIComponent(limit)}`, { user }),

  getTools: () => request('/api/assistant/tools'),

  transcribeAudio: ({ audioBase64, mimeType = 'audio/webm', language = 'en-IN', user }) =>
    request('/api/assistant/stt', {
      method: 'POST',
      body: { audioBase64, mimeType, language },
      user,
      timeoutMs: 15000
    }),

  synthesizeSpeech: ({ text, language = 'en-IN', user }) =>
    request('/api/assistant/tts', {
      method: 'POST',
      body: { text, language },
      user,
      timeoutMs: 15000
    }),

  getAudits: ({ user, limit = 50 } = {}) =>
    request(`/api/assistant/audits?limit=${encodeURIComponent(limit)}`, { user }),

  getChatHistory: ({ user } = {}) =>
    request('/api/assistant/chat-history', { user }),

  clearChatHistory: ({ user } = {}) =>
    request('/api/assistant/chat-history', { method: 'DELETE', user }),

  getGovernance: ({ user } = {}) =>
    request('/api/assistant/governance', { user }),

  setKillSwitch: ({ active, reason = '', user }) =>
    request('/api/assistant/killswitch', {
      method: 'POST',
      body: { active, reason },
      user
    }),

  verifyAudits: ({ user } = {}) =>
    request('/api/assistant/audits/verify', { user }),

  getOperations: ({ user, limit = 30 } = {}) =>
    request(`/api/assistant/operations?limit=${encodeURIComponent(limit)}`, { user })
};
