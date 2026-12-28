import { apiClient } from './apiClient';

const unwrap = (res) => (res?.data !== undefined ? res.data : res);

/**
 * JARVIS AI Service — 100% synced to all 21 live backend endpoints (`/api/v1/jarvis/*`)
 * per JARVIS_FRONTEND_COMPLETE_GUIDE.md & `config/swagger.jarvis.js`.
 *
 * Uses existing Tenant JWT automatically via `apiClient`
 * (`Authorization: Bearer <accessToken>`, `withCredentials: true`, `X-Request-Id`).
 */
export const jarvisService = {
  /**
   * 1. POST /jarvis/chat — Main 2-Pass Gemini 2.5 Flash Brain endpoint.
   * Returns 1 of 8 types: ANSWER | PLAN | RESULT | ANALYTICS | DIAGRAM | UPLOAD_FORM | CLARIFICATION | CONFIRM_REQUIRED
   */
  chat: async ({
    message,
    mode = 'agent',
    language = 'en-IN',
    input_mode = 'text',
    history = [],
    context,
    sessionId,
    draftId,
    conversationId,
    selectedOption,
    guided = true
  } = {}) => {
    const normalizedInputMode = input_mode === 'voice' ? 'voice' : 'text';
    const baseBody = {
      message: String(message || '').trim(),
      mode,
      language,
      history: Array.isArray(history) ? history.slice(-6) : [],
      guided
    };
    if (context && typeof context === 'object') baseBody.context = context;
    if (sessionId) baseBody.sessionId = sessionId;
    if (draftId) baseBody.draftId = draftId;
    if (conversationId) baseBody.conversationId = conversationId;
    if (selectedOption && typeof selectedOption === 'object') baseBody.selectedOption = selectedOption;

    try {
      const res = await apiClient.post(
        '/jarvis/chat',
        { ...baseBody, input_mode: normalizedInputMode },
        { timeout: 25000 }
      );
      return unwrap(res);
    } catch (err) {
      const status = err?.response?.status;
      if (status !== 400 && status !== 422) throw err;
      // Fallback if live backend schema strictly rejects unknown `input_mode` key
      const res = await apiClient.post('/jarvis/chat', baseBody, { timeout: 25000 });
      return unwrap(res);
    }
  },

  /**
   * 1b. POST /jarvis/plan — Build a multi-step execution plan for complex goals.
   */
  planTask: async (message) =>
    unwrap(await apiClient.post('/jarvis/plan', { message: String(message || '').trim() }, { timeout: 25000 })),

  /**
   * 2. POST /jarvis/operations/:id/confirm — Confirm (with edited params / typedConfirm) or reject pending write.
   */
  confirmOperation: async ({ id, decision = 'CONFIRM', params, typedConfirm, idempotencyKey }) => {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const body = {
      decision,
      ...(params !== undefined ? { params } : {}),
      ...(typedConfirm ? { typedConfirm } : {})
    };
    const res = await apiClient.post(
      `/jarvis/operations/${encodeURIComponent(id)}/confirm`,
      body,
      { headers, timeout: 25000 }
    );
    return unwrap(res);
  },

  /**
   * Guided Conversation APIs (JARVIS_GUIDED_CONVERSATION_GUIDE.md Section 2)
   */
  getSchemas: async (language = 'en-IN') =>
    unwrap(await apiClient.get('/jarvis/schemas', { params: { language }, silent: true })),

  getDrafts: async () => {
    const res = await apiClient.get('/jarvis/drafts', { silent: true });
    const data = unwrap(res);
    return Array.isArray(data) ? data : (data?.drafts || data?.items || []);
  },

  getDraft: async (id) =>
    unwrap(await apiClient.get(`/jarvis/drafts/${encodeURIComponent(id)}`, { silent: true })),

  patchDraftField: async (id, key, value) =>
    unwrap(await apiClient.patch(`/jarvis/drafts/${encodeURIComponent(id)}/fields/${encodeURIComponent(key)}`, { value })),

  reviewDraft: async (id) =>
    unwrap(await apiClient.post(`/jarvis/drafts/${encodeURIComponent(id)}/review`, {})),

  parkDraft: async (id) =>
    unwrap(await apiClient.post(`/jarvis/drafts/${encodeURIComponent(id)}/park`, {})),

  resumeDraft: async (id) =>
    unwrap(await apiClient.post(`/jarvis/drafts/${encodeURIComponent(id)}/resume`, {})),

  cancelDraft: async (id) =>
    unwrap(await apiClient.post(`/jarvis/drafts/${encodeURIComponent(id)}/cancel`, {})),

  /**
   * 3. GET /jarvis/operations/:id — Get one operation's status.
   */
  getOperation: async (id) => unwrap(await apiClient.get(`/jarvis/operations/${encodeURIComponent(id)}`, { silent: true })),

  /**
   * 3b. POST /jarvis/operations/:id/undo — Undo a completed reversible operation.
   */
  undoOperation: async (id) => unwrap(await apiClient.post(`/jarvis/operations/${encodeURIComponent(id)}/undo`, {})),

  /**
   * Direct Drawing Upload helper used by <JarvisUploadFormCard />.
   * POST /projects/:projectId/drawings (multipart/form-data)
   */
  uploadDrawing: async (projectId, formData) =>
    unwrap(
      await apiClient.post(`/projects/${encodeURIComponent(projectId)}/drawings`, formData, {
        timeout: 60000
      })
    ),

  /**
   * 4. GET /jarvis/tools — Tools allowed for current user & enabled Module Packs.
   */
  getTools: async () => {
    const data = unwrap(await apiClient.get('/jarvis/tools', { silent: true }));
    return Array.isArray(data) ? data : data?.tools || [];
  },

  /**
   * 5. GET /jarvis/routes — Real frontend routes synced to src/constants/routes.js.
   */
  getRoutes: async () => {
    const data = unwrap(await apiClient.get('/jarvis/routes', { silent: true }));
    return Array.isArray(data) ? data : data?.routes || data || {};
  },

  /**
   * 6. GET /jarvis/audit — Append-only audit events (?page&limit&moduleKey&tool&status).
   */
  getAudit: async ({ page = 1, limit = 25, moduleKey, tool, status } = {}) => {
    const params = { page, limit };
    if (moduleKey && moduleKey !== 'all') params.moduleKey = moduleKey;
    if (tool) params.tool = tool;
    if (status) params.status = status;
    const res = await apiClient.get('/jarvis/audit', { params, silent: true });
    const data = unwrap(res);
    return {
      events: Array.isArray(data) ? data : data?.events || data?.items || data?.logs || [],
      meta: data?.meta || data?.pagination || res?.meta || null
    };
  },

  /**
   * 7. GET /jarvis/audit/verify — Verify SHA-256 hash chain integrity.
   */
  verifyAudit: async () => unwrap(await apiClient.get('/jarvis/audit/verify', { silent: true })),

  /**
   * 8–9. GET / PUT /jarvis/config — Read / update company config.
   */
  getConfig: async () => unwrap(await apiClient.get('/jarvis/config', { silent: true })),
  updateConfig: async (patch) => unwrap(await apiClient.put('/jarvis/config', patch)),

  /**
   * 10. POST /jarvis/killswitch — Global OR per-module kill switch.
   */
  setKillSwitch: async (writesEnabled, moduleKey) =>
    unwrap(
      await apiClient.post('/jarvis/killswitch', {
        writesEnabled: Boolean(writesEnabled),
        ...(moduleKey ? { moduleKey } : {})
      })
    ),

  /**
   * 11–14. Module Packs (crm, hrm, erp) — List, Enable, Disable, Rollback (OWNER/ADMIN).
   */
  getModules: async () => {
    const data = unwrap(await apiClient.get('/jarvis/modules', { silent: true }));
    return Array.isArray(data) ? data : data?.modules || data?.packs || [];
  },
  enableModule: async (key, allowCloud = false) =>
    unwrap(await apiClient.post(`/jarvis/modules/${encodeURIComponent(key)}/enable`, { allowCloud: Boolean(allowCloud) })),
  disableModule: async (key) =>
    unwrap(await apiClient.post(`/jarvis/modules/${encodeURIComponent(key)}/disable`)),
  rollbackModule: async (key) =>
    unwrap(await apiClient.post(`/jarvis/modules/${encodeURIComponent(key)}/rollback`)),

  /**
   * 15. Voice & Speech endpoints (Live ElevenLabs Multilingual v2 + Sarvam STT + DPDP consent)
   */
  getVoiceStatus: async () =>
    unwrap(await apiClient.get('/jarvis/voice/status', { silent: true })),

  saveVoiceConsent: async ({ agreed, granted, voiceLanguage = 'en-IN', speed = 1, version = '1.0' } = {}) => {
    const isAgreed = agreed !== undefined ? Boolean(agreed) : Boolean(granted);
    return unwrap(
      await apiClient.put('/jarvis/voice/consent', {
        agreed: isAgreed,
        voiceLanguage,
        speed: Number(speed) || 1,
        version
      })
    );
  },

  transcribeSpeech: async ({ text, audioBlob, audioFile, audioBase64, mimeType = 'audio/webm', language = 'en-IN' } = {}) => {
    const fileOrBlob = audioFile || audioBlob;
    if (fileOrBlob && typeof FormData !== 'undefined') {
      const fd = new FormData();
      const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';
      fd.append('audio', fileOrBlob, fileOrBlob.name || `speech.${ext}`);
      fd.append('language', language);
      return unwrap(
        await apiClient.post('/jarvis/speech/transcribe', fd, {
          headers: { 'Content-Type': undefined },
          silent: true,
          timeout: 25000
        })
      );
    }
    const body = { language };
    if (text) body.text = text;
    if (audioBase64) {
      body.audioBase64 = audioBase64;
      body.mimeType = mimeType;
    }
    return unwrap(await apiClient.post('/jarvis/speech/transcribe', body, { silent: true, timeout: 25000 }));
  },

  synthesizeSpeech: async ({ text, language = 'en-IN', speed = 1, gender } = {}) => {
    const clean = String(text || '').trim().slice(0, 1000);
    const normalizedSpeed = Number(speed) || 1;
    const normalizedGender = gender === 'male' || gender === 'female' ? gender : '';
    const basePayload = { text: clean, language, speed: normalizedSpeed };
    if (normalizedGender) {
      try {
        return unwrap(
          await apiClient.post(
            '/jarvis/speech/synthesize',
            { ...basePayload, gender: normalizedGender },
            { silent: true, timeout: 25000 }
          )
        );
      } catch (err) {
        const status = err?.response?.status;
        if (status !== 400 && status !== 422) throw err;
        // Fallback if backend schema strictly rejects unknown `gender` key
      }
    }
    return unwrap(
      await apiClient.post(
        '/jarvis/speech/synthesize',
        basePayload,
        { silent: true, timeout: 25000 }
      )
    );
  },

  /**
   * 16–17. Approval Inbox & Decision.
   */
  getApprovals: async () => {
    const data = unwrap(await apiClient.get('/jarvis/approvals', { silent: true }));
    return Array.isArray(data) ? data : data?.approvals || data?.items || [];
  },
  decideApproval: async (id, decision = 'CONFIRM', reason) =>
    unwrap(
      await apiClient.post(`/jarvis/approvals/${encodeURIComponent(id)}/decision`, {
        decision,
        ...(reason && String(reason).trim() ? { reason: String(reason).trim() } : {})
      })
    ),

  /**
   * 18. GET /jarvis/usage — { totalRequests, failedRequests, blockedRequests, byModule }.
   */
  getUsage: async () => unwrap(await apiClient.get('/jarvis/usage', { silent: true })),

  /**
   * 19–21. User Memory / Preferences (upsert via PUT /jarvis/memory/:key).
   */
  getMemory: async () => {
    const data = unwrap(await apiClient.get('/jarvis/memory', { silent: true }));
    return Array.isArray(data) ? data : data?.memory || data?.items || data?.memories || [];
  },
  savePreference: async (key, value) =>
    unwrap(await apiClient.put(`/jarvis/memory/${encodeURIComponent(key)}`, { value: String(value) })),
  deleteMemory: async (key) =>
    unwrap(await apiClient.delete(`/jarvis/memory/${encodeURIComponent(key)}`)),

  /**
   * 22–23. Server-Side Private Chat History (90-day TTL, PII masked).
   */
  getHistory: async ({ page = 1, limit = 50 } = {}) => {
    const data = unwrap(await apiClient.get('/jarvis/history', { params: { page, limit }, silent: true }));
    return Array.isArray(data) ? { items: data } : { items: data?.items || data?.messages || [], meta: data?.meta || data?.pagination || null };
  },
  clearHistory: async () =>
    unwrap(await apiClient.delete('/jarvis/history')),

  /**
   * 24–30. Server-Side Conversations API (pinned first, owner-only, PII-masked exports).
   */
  listConversations: async (params = {}) => {
    const data = unwrap(await apiClient.get('/jarvis/conversations', { params, silent: true }));
    return Array.isArray(data) ? data : data?.conversations || data?.items || [];
  },
  createConversation: async (data = {}) =>
    unwrap(await apiClient.post('/jarvis/conversations', data, { silent: true })),
  exportAllConversations: async () => {
    const res = await apiClient.get('/jarvis/conversations/export', { responseType: 'blob', silent: true });
    return res instanceof Blob ? res : new Blob([res?.data ?? res], { type: 'text/markdown;charset=utf-8' });
  },
  getConversationMessages: async (id, params = {}) => {
    const data = unwrap(await apiClient.get(`/jarvis/conversations/${encodeURIComponent(id)}/messages`, { params, silent: true }));
    return Array.isArray(data) ? data : data?.messages || data?.items || [];
  },
  updateConversation: async (id, patch = {}) =>
    unwrap(await apiClient.patch(`/jarvis/conversations/${encodeURIComponent(id)}`, patch, { silent: true })),
  deleteConversation: async (id) =>
    unwrap(await apiClient.delete(`/jarvis/conversations/${encodeURIComponent(id)}`, { silent: true })),
  exportConversation: async (id, format = 'md') => {
    const res = await apiClient.get(`/jarvis/conversations/${encodeURIComponent(id)}/export`, {
      params: { format },
      responseType: format === 'json' ? 'json' : 'blob',
      silent: true
    });
    if (format === 'json') return unwrap(res);
    return res instanceof Blob ? res : new Blob([res?.data ?? res], { type: 'text/markdown;charset=utf-8' });
  },

  /**
   * 31–32. JARVIS Settings Panel Preferences (sanitized, PII-masked).
   */
  getPreferences: async () =>
    unwrap(await apiClient.get('/jarvis/preferences', { silent: true })),
  savePreferences: async (prefs = {}) =>
    unwrap(await apiClient.put('/jarvis/preferences', prefs, { silent: true })),

  /**
   * 33–34. Role-Tool Policy Grid (Screen S-10, hash-chained audit).
   */
  getRolePolicies: async () =>
    unwrap(await apiClient.get('/jarvis/role-policies', { silent: true })),
  saveRolePolicies: async (policies) =>
    unwrap(await apiClient.put('/jarvis/role-policies', { policies })),

  /**
   * 26–27. Feedback queue (POST with reason/note + GET list).
   */
  listFeedback: async (params = { status: 'open', page: 1, limit: 20 }) =>
    unwrap(await apiClient.get('/jarvis/feedback', { params, silent: true })),
  submitFeedback: async ({ rating, messageId, tool, moduleKey, reason, note } = {}) =>
    unwrap(
      await apiClient.post(
        '/jarvis/feedback',
        {
          rating: rating === 'down' ? 'down' : 'up',
          ...(messageId ? { messageId } : {}),
          ...(tool ? { tool } : {}),
          ...(moduleKey ? { moduleKey } : {}),
          ...(reason ? { reason } : {}),
          ...(note ? { note: String(note).slice(0, 500) } : {})
        },
        { silent: true }
      )
    )
};

export default jarvisService;
