import express from 'express';
import {
  processCommandWithAI,
  confirmPendingAction,
  cancelPendingAction,
  undoAction
} from '../services/agentService.js';
import { agentStore } from '../services/store.js';
import { listTools } from '../services/toolRegistry.js';
import { speechToText, textToSpeech } from '../services/speech.js';

const router = express.Router();

function getContext(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const role = String(req.headers['x-user-role'] || body.role || 'MEMBER').toUpperCase();
  const companyId = String(req.headers['x-company-id'] || req.query.companyId || body.companyId || 'default');
  const userId = String(req.headers['x-user-id'] || req.query.userId || body.userId || 'anonymous');
  return { role, companyId, userId };
}

/**
 * POST /api/assistant/stt
 * Server-side Speech-to-Text via Sarvam AI (Saaras v4 + saarika:v2.5 fallback).
 * Accepts JSON: { audioBase64, mimeType, language }.
 */
router.post('/stt', async (req, res) => {
  const { audioBase64, mimeType = 'audio/webm', language = 'en-IN' } = req.body || {};
  if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
    return res.status(400).json({
      type: 'error',
      message: 'Provide base64 audio in "audioBase64".'
    });
  }
  try {
    const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const buffer = Buffer.from(cleanB64, 'base64');
    const result = await speechToText(buffer, mimeType, language);
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({
      type: 'error',
      message: err?.message || 'Failed to transcribe audio.'
    });
  }
});

/**
 * POST /api/assistant/tts
 * Server-side Text-to-Speech via Sarvam AI Bulbul v3 (returns base64 WAV).
 */
router.post('/tts', async (req, res) => {
  const { text, language = 'en-IN' } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ type: 'error', message: 'Provide "text" for speech output.' });
  }
  try {
    const result = await textToSpeech(text, language);
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.status || 500).json({
      type: 'error',
      message: err?.message || 'Failed to generate speech.'
    });
  }
});

/**
 * POST /api/assistant/text
 * Hybrid AI parser + Gemini Tool-Calling agent (Chat | Plan | Agent).
 */
router.post('/text', async (req, res) => {
  const { text, mode = 'agent', language = 'en-IN' } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({
      type: 'error',
      message: 'Please provide a non-empty "text" command.'
    });
  }
  if (text.length > 1000) {
    return res.status(400).json({
      type: 'error',
      message: 'Command text must be 1000 characters or fewer.'
    });
  }

  const { role, companyId, userId } = getContext(req);
  const result = await processCommandWithAI({
    text: text.trim(),
    mode,
    language,
    role,
    companyId,
    userId
  });
  return res.status(200).json(result);
});

/**
 * GET /api/assistant/audits
 * Audit history with before/after snapshots (per guide Section 5).
 */
router.get('/audits', (req, res) => {
  const { companyId, userId } = getContext(req);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const audits = agentStore.getAudits({ companyId, userId, limit });
  return res.status(200).json({ count: audits.length, audits });
});

/**
 * GET /api/assistant/audits/verify
 * Verifies SHA-256 append-only audit hash chain integrity (Master PRD v2.0).
 */
router.get('/audits/verify', (_req, res) => {
  return res.status(200).json(agentStore.verifyAuditChain());
});

/**
 * GET /api/assistant/operations
 * Returns tracked operations with requestId, payloadHash, and lifecycle status.
 */
router.get('/operations', (req, res) => {
  const { companyId, userId } = getContext(req);
  const operations = agentStore.getOperations({ companyId, userId, limit: Number(req.query.limit) || 30 });
  return res.status(200).json({ count: operations.length, operations });
});

/**
 * GET /api/assistant/governance & POST /api/assistant/killswitch
 * One-click Kill Switch stops all write actions immediately (OWNER / ADMIN only).
 */
router.get('/governance', (_req, res) => {
  return res.status(200).json({
    governance: agentStore.getGovernance(),
    auditIntegrity: agentStore.verifyAuditChain()
  });
});

router.post('/killswitch', (req, res) => {
  const { role, userId } = getContext(req);
  if (!['OWNER', 'ADMIN'].includes(role)) {
    return res.status(403).json({
      type: 'error',
      message: 'Only OWNER or ADMIN can toggle the Write Kill Switch.'
    });
  }
  const active = Boolean(req.body?.active);
  const reason = String(req.body?.reason || '').trim();
  const governance = agentStore.setKillSwitch({ active, updatedBy: userId, reason });
  agentStore.addAudit({
    companyId: req.headers['x-company-id'] || 'default',
    userId,
    action: active ? 'killswitch_enabled' : 'killswitch_disabled',
    entity: 'governance',
    after: governance
  });
  return res.status(200).json({ ok: true, governance });
});

/**
 * GET /api/assistant/chat-history & DELETE /api/assistant/chat-history
 * Last 6 exchanges (12 turns) per user (per guide Section 5).
 */
router.get('/chat-history', (req, res) => {
  const { userId } = getContext(req);
  const turns = agentStore.getChatTurns(userId);
  return res.status(200).json({ count: turns.length, turns });
});

router.delete('/chat-history', (req, res) => {
  const { userId } = getContext(req);
  agentStore.clearChatTurns(userId);
  return res.status(200).json({ ok: true, message: 'Chat memory cleared.' });
});

/**
 * POST /api/assistant/actions/:id/confirm
 * Confirm a single-use, 5-minute PendingAction (re-checks role permission).
 */
router.post('/actions/:id/confirm', (req, res) => {
  const { role, companyId, userId } = getContext(req);
  const updatedParams = req.body && typeof req.body.params === 'object' ? req.body.params : undefined;
  const idempotencyKey = req.headers['idempotency-key'] || req.body?.idempotencyKey;
  const result = confirmPendingAction({
    actionId: req.params.id,
    userId,
    companyId,
    role,
    updatedParams,
    idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined
  });
  if (!result.ok) {
    return res.status(result.status || 400).json({ type: 'error', message: result.message });
  }
  return res.status(200).json(result);
});

/**
 * POST /api/assistant/actions/:id/cancel
 * Cancel a pending preview action.
 */
router.post('/actions/:id/cancel', (req, res) => {
  const { companyId, userId } = getContext(req);
  const result = cancelPendingAction({
    actionId: req.params.id,
    userId,
    companyId
  });
  if (!result.ok) {
    return res.status(result.status || 400).json({ type: 'error', message: result.message });
  }
  return res.status(200).json(result);
});

/**
 * POST /api/assistant/actions/:id/undo
 * Consume and return an undo snapshot for a confirmed action.
 */
router.post('/actions/:id/undo', (req, res) => {
  const { companyId, userId } = getContext(req);
  const result = undoAction({
    actionId: req.params.id,
    userId,
    companyId
  });
  if (!result.ok) {
    return res.status(result.status || 400).json({ type: 'error', message: result.message });
  }
  return res.status(200).json(result);
});

/**
 * GET /api/assistant/history
 * Returns scoped VoiceLog entries (90-day retention).
 */
router.get('/history', (req, res) => {
  const { companyId, userId } = getContext(req);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const logs = agentStore.getLogs({ companyId, userId, limit });
  return res.status(200).json({ count: logs.length, logs });
});

/**
 * GET /api/assistant/tools
 * Lists all approved tools and their confirmation requirements.
 */
router.get('/tools', (_req, res) => {
  return res.status(200).json({ tools: listTools() });
});

/**
 * GET /api/assistant/access
 * Returns VoicePermission matrix (OWNER / ADMIN only).
 */
router.get('/access', (req, res) => {
  const { role } = getContext(req);
  if (!['OWNER', 'ADMIN'].includes(role)) {
    return res.status(403).json({
      type: 'error',
      message: 'Only OWNER or ADMIN can view voice tool permissions.'
    });
  }
  return res.status(200).json({ permissions: agentStore.getPermissions() });
});

/**
 * PUT /api/assistant/access
 * Updates VoicePermission toggles for a role (OWNER only).
 */
router.put('/access', (req, res) => {
  const { role, userId } = getContext(req);
  if (role !== 'OWNER') {
    return res.status(403).json({
      type: 'error',
      message: 'Only OWNER can update voice tool permissions.'
    });
  }

  const { targetRole, permissions } = req.body || {};
  if (!targetRole || typeof permissions !== 'object' || permissions === null) {
    return res.status(400).json({
      type: 'error',
      message: 'Provide "targetRole" (OWNER|ADMIN|MEMBER) and "permissions" object.'
    });
  }

  try {
    const updated = agentStore.updatePermissions(targetRole, permissions, userId);
    return res.status(200).json({ ok: true, permissions: updated });
  } catch (err) {
    return res.status(400).json({ type: 'error', message: err.message });
  }
});

/**
 * GET /api/assistant/settings
 */
router.get('/settings', (_req, res) => {
  return res.status(200).json({ settings: agentStore.getSettings() });
});

/**
 * PUT /api/assistant/settings
 */
router.put('/settings', (req, res) => {
  const { role } = getContext(req);
  if (!['OWNER', 'ADMIN'].includes(role)) {
    return res.status(403).json({
      type: 'error',
      message: 'Only OWNER or ADMIN can update assistant settings.'
    });
  }
  const { enabled, ttsAllowed, defaultLanguage } = req.body || {};
  const patch = {};
  if (typeof enabled === 'boolean') patch.enabled = enabled;
  if (typeof ttsAllowed === 'boolean') patch.ttsAllowed = ttsAllowed;
  if (typeof defaultLanguage === 'string' && defaultLanguage.trim()) {
    patch.defaultLanguage = defaultLanguage.trim();
  }
  return res.status(200).json({ ok: true, settings: agentStore.updateSettings(patch) });
});

export default router;
