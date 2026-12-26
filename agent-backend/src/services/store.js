import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeAuditHash } from '../security/cryptoUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const STATE_FILE = path.join(DATA_DIR, 'agent-state.json');

const DEFAULT_PERMISSIONS = {
  OWNER: {
    find_tasks: true,
    create_task: true,
    create_project: true,
    update_task: true,
    delete_task: true,
    find_projects: true,
    find_contact: true,
    find_files: true,
    seat_status: true,
    list_users: true,
    navigate_page: true,
    create_note: true,
    calculate: true,
    get_summary: true
  },
  ADMIN: {
    find_tasks: true,
    create_task: true,
    create_project: true,
    update_task: true,
    delete_task: true,
    find_projects: true,
    find_contact: true,
    find_files: true,
    seat_status: true,
    list_users: true,
    navigate_page: true,
    create_note: true,
    calculate: true,
    get_summary: true
  },
  MEMBER: {
    find_tasks: true,
    create_task: false,
    create_project: false,
    update_task: true,
    delete_task: false,
    find_projects: true,
    find_contact: true,
    find_files: true,
    seat_status: false,
    list_users: false,
    navigate_page: true,
    create_note: true,
    calculate: true,
    get_summary: true
  }
};

function defaultState() {
  return {
    permissions: structuredClone(DEFAULT_PERMISSIONS),
    logs: [],
    pendingActions: {},
    undoHistory: {},
    chatTurns: {},
    audits: [],
    operations: {},
    idempotencyKeys: {},
    governance: {
      killSwitchActive: false,
      updatedBy: 'SYSTEM',
      updatedAt: null,
      reason: ''
    },
    settings: {
      enabled: true,
      ttsAllowed: false,
      defaultLanguage: 'en-IN'
    }
  };
}

let state = loadState();

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      return {
        ...defaultState(),
        ...parsed,
        permissions: { ...structuredClone(DEFAULT_PERMISSIONS), ...(parsed.permissions || {}) }
      };
    }
  } catch {
    // start fresh if corrupted
  }
  return defaultState();
}

function persist() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

export const agentStore = {
  getPermissions: () => state.permissions,

  updatePermissions: (role, toolMap, updatedBy = 'OWNER') => {
    const r = String(role || '').toUpperCase();
    if (!['OWNER', 'ADMIN', 'MEMBER'].includes(r)) {
      throw new Error(`Unsupported role: ${r}`);
    }
    state.permissions[r] = {
      ...(state.permissions[r] || {}),
      ...toolMap
    };
    state.permissions.updatedBy = updatedBy;
    state.permissions.updatedAt = new Date().toISOString();
    persist();
    return state.permissions;
  },

  isToolAllowed: (role, tool) => {
    const r = String(role || 'MEMBER').toUpperCase();
    return Boolean(state.permissions?.[r]?.[tool] ?? DEFAULT_PERMISSIONS[r]?.[tool]);
  },

  addLog: (entry) => {
    const retentionDays = Number(process.env.LOG_RETENTION_DAYS || 90);
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    state.logs = [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        ...entry
      },
      ...state.logs.filter((l) => new Date(l.createdAt).getTime() >= cutoff)
    ].slice(0, 500);
    persist();
    return state.logs[0];
  },

  getLogs: ({ companyId, userId, limit = 50 } = {}) => {
    return state.logs
      .filter((l) => (!companyId || l.companyId === companyId) && (!userId || l.userId === userId))
      .slice(0, Number(limit) || 50);
  },

  savePendingAction: (action) => {
    const ttlMs = Number(process.env.PENDING_ACTION_TTL_MS || 300_000);
    const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const record = {
      id,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + ttlMs,
      ...action
    };
    state.pendingActions[id] = record;
    persist();
    return record;
  },

  getPendingAction: (id) => {
    const rec = state.pendingActions[id];
    if (!rec) return null;
    if (rec.status === 'PENDING' && Date.now() > rec.expiresAt) {
      rec.status = 'EXPIRED';
      persist();
    }
    return rec;
  },

  updatePendingAction: (id, patch) => {
    if (!state.pendingActions[id]) return null;
    state.pendingActions[id] = {
      ...state.pendingActions[id],
      ...patch,
      updatedAt: new Date().toISOString()
    };
    persist();
    return state.pendingActions[id];
  },

  saveUndo: (id, payload) => {
    state.undoHistory[id] = {
      id,
      savedAt: new Date().toISOString(),
      ...payload
    };
    persist();
    return state.undoHistory[id];
  },

  getUndo: (id) => state.undoHistory[id] || null,

  consumeUndo: (id) => {
    const rec = state.undoHistory[id];
    if (!rec) return null;
    delete state.undoHistory[id];
    persist();
    return rec;
  },

  // Last result IDs kept for 10 minutes for follow-up references ("open the 2nd one")
  setLastResults: (userId = 'anonymous', items = []) => {
    if (!state.lastResults) state.lastResults = {};
    state.lastResults[userId] = {
      items: Array.isArray(items) ? items.slice(0, 20) : [],
      expiresAt: Date.now() + 10 * 60 * 1000
    };
    persist();
  },

  getLastResults: (userId = 'anonymous') => {
    const rec = state.lastResults?.[userId];
    if (!rec || Date.now() > rec.expiresAt) return [];
    return rec.items || [];
  },

  getSettings: () => state.settings,

  updateSettings: (patch) => {
    state.settings = { ...state.settings, ...patch };
    persist();
    return state.settings;
  },

  // Last 6 exchanges (12 turns) per user — per MERN_Voice_Assistant_Guide.pdf Section 5
  getChatTurns: (userId = 'anonymous') => {
    if (!state.chatTurns) state.chatTurns = {};
    return Array.isArray(state.chatTurns[userId]) ? state.chatTurns[userId] : [];
  },

  appendChatTurn: (userId = 'anonymous', userText = '', assistantReply = '') => {
    if (!state.chatTurns) state.chatTurns = {};
    const prev = Array.isArray(state.chatTurns[userId]) ? state.chatTurns[userId] : [];
    state.chatTurns[userId] = [
      ...prev,
      { role: 'user', content: String(userText || '') },
      { role: 'assistant', content: String(assistantReply || '') }
    ].slice(-12);
    persist();
    return state.chatTurns[userId];
  },

  clearChatTurns: (userId = 'anonymous') => {
    if (state.chatTurns) delete state.chatTurns[userId];
    persist();
  },

  // Append-only SHA-256 hash-chained audit log — per Master PRD v2.0 Section 11 & 24
  addAudit: ({ companyId = 'default', userId = 'anonymous', action, entity, recordId = null, requestId = null, payloadHash = null, before = null, after = null }) => {
    if (!Array.isArray(state.audits)) state.audits = [];
    const prevHash = state.audits[0]?.hash || 'GENESIS';
    const base = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      companyId,
      userId,
      action,
      entity,
      recordId,
      requestId,
      payloadHash,
      before,
      after,
      createdAt: new Date().toISOString(),
      prevHash
    };
    const entry = {
      ...base,
      hash: computeAuditHash(prevHash, base)
    };
    state.audits = [entry, ...state.audits].slice(0, 1000);
    persist();
    return entry;
  },

  verifyAuditChain: () => {
    const audits = Array.isArray(state.audits) ? [...state.audits].reverse() : [];
    let expectedPrev = 'GENESIS';
    let checked = 0;
    for (const item of audits) {
      if (!item.hash || !item.prevHash) continue; // legacy pre-v2 entry
      if (item.prevHash !== expectedPrev) {
        return { valid: false, checked, brokenId: item.id, reason: 'prevHash mismatch' };
      }
      const { hash, ...rest } = item;
      const recomputed = computeAuditHash(item.prevHash, rest);
      if (recomputed !== hash) {
        return { valid: false, checked, brokenId: item.id, reason: 'hash mismatch' };
      }
      expectedPrev = hash;
      checked += 1;
    }
    return { valid: true, checked, total: audits.length };
  },

  getAudits: ({ companyId, userId, limit = 50 } = {}) => {
    if (!Array.isArray(state.audits)) return [];
    return state.audits
      .filter((a) => (!companyId || a.companyId === companyId) && (!userId || a.userId === userId))
      .slice(0, Number(limit) || 50);
  },

  // Governance Kill Switch (stops all write actions in one click — PRD F-08)
  getGovernance: () => {
    if (!state.governance) {
      state.governance = { killSwitchActive: false, updatedBy: 'SYSTEM', updatedAt: null, reason: '' };
    }
    return state.governance;
  },

  setKillSwitch: ({ active, updatedBy = 'OWNER', reason = '' }) => {
    state.governance = {
      killSwitchActive: Boolean(active),
      updatedBy,
      reason: String(reason || '').slice(0, 200),
      updatedAt: new Date().toISOString()
    };
    persist();
    return state.governance;
  },

  // Operations & Idempotency tracking (PRD Section 11 & 13)
  recordOperation: (op) => {
    if (!state.operations) state.operations = {};
    state.operations[op.id] = {
      ...op,
      updatedAt: new Date().toISOString()
    };
    persist();
    return state.operations[op.id];
  },

  getOperations: ({ companyId, userId, limit = 30 } = {}) => {
    const list = Object.values(state.operations || {});
    return list
      .filter((o) => (!companyId || o.companyId === companyId) && (!userId || o.userId === userId))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .slice(0, Number(limit) || 30);
  },

  claimIdempotencyKey: (key, actionId) => {
    if (!key) return true;
    if (!state.idempotencyKeys) state.idempotencyKeys = {};
    if (state.idempotencyKeys[key]) return false;
    state.idempotencyKeys[key] = { actionId, claimedAt: new Date().toISOString() };
    persist();
    return true;
  }
};
