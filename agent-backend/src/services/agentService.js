import { parseCommand } from '../parser/commandParser.js';
import { getToolMeta } from './toolRegistry.js';
import { agentStore } from './store.js';
import { runGeminiAgent } from './geminiAgent.js';
import { maskPII } from '../security/piiMask.js';
import { computePayloadHash, generateRequestId } from '../security/cryptoUtils.js';

/**
 * Core Agent Orchestrator (Chat | Plan | Agent modes)
 * Implements the 4-stage pipeline:
 *   1. Parse intent & details
 *   2. Enforce role permission (VoicePermission)
 *   3. Respect Chat / Plan / Agent mode
 *   4. Create single-use 5-min PendingAction for mutations
 */
export function processTextCommand({
  text,
  mode = 'agent',
  language = 'en-IN',
  role = 'MEMBER',
  companyId = 'default',
  userId = 'anonymous'
}) {
  const startedAt = Date.now();
  const safeMode = ['chat', 'plan', 'agent'].includes(String(mode).toLowerCase())
    ? String(mode).toLowerCase()
    : 'agent';
  const safeRole = String(role || 'MEMBER').toUpperCase();

  const parsed = parseCommand(text);

  if (parsed.tool === 'empty') {
    return {
      type: 'error',
      message: 'Please speak or type a command.'
    };
  }

  if (parsed.tool === 'cancel') {
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: 'cancel', result: 'cancelled', durationMs: Date.now() - startedAt });
    return {
      type: 'done',
      message: 'Cancelled. Nothing was changed.'
    };
  }

  if (parsed.tool === 'blocked') {
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: 'blocked', result: 'error', errorReason: parsed.reason, durationMs: Date.now() - startedAt });
    return {
      type: 'error',
      message: parsed.reason
    };
  }

  if (parsed.tool === 'greeting') {
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: 'greeting', result: 'success', durationMs: Date.now() - startedAt });
    return {
      type: 'answer',
      tool: 'greeting',
      message:
        'Hi! I am your Studio Agent. Ask me: "Show my tasks today", "Show pending projects", "How many seats left", "Show contacts", or "Create task site visit for tomorrow".'
    };
  }

  if (parsed.tool === 'unknown') {
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: 'unknown', result: 'unmatched', durationMs: Date.now() - startedAt });
    return {
      type: 'answer',
      tool: 'unknown',
      message: 'Command not recognized. Try "Show my tasks today", "Show pending projects", "How many seats left", or "Create task site visit for Friday".'
    };
  }

  const meta = getToolMeta(parsed.tool);
  if (!meta) {
    return {
      type: 'error',
      message: `Tool "${parsed.tool}" is not on the approved list.`
    };
  }

  // Enforce Owner-managed VoicePermission table
  if (!agentStore.isToolAllowed(safeRole, parsed.tool)) {
    const reason = `Role ${safeRole} does not have voice permission for "${parsed.tool}".`;
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: parsed.tool, result: 'denied', errorReason: reason, durationMs: Date.now() - startedAt });
    return {
      type: 'error',
      tool: parsed.tool,
      message: reason
    };
  }

  // Chat Mode blocks mutating tools
  if (safeMode === 'chat' && meta.mutating) {
    const reason = 'Mutating actions are paused in Chat mode. Switch to Agent mode to proceed.';
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: parsed.tool, result: 'blocked_chat_mode', durationMs: Date.now() - startedAt });
    return {
      type: 'error',
      tool: parsed.tool,
      message: reason
    };
  }

  // Plan Mode returns step-by-step plan without saving anything
  if (safeMode === 'plan' && meta.mutating) {
    const steps = buildPlanSteps(parsed.tool, parsed.params, safeRole);
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: parsed.tool, result: 'planned', details: parsed.params, durationMs: Date.now() - startedAt });
    return {
      type: 'answer',
      kind: 'plan',
      tool: parsed.tool,
      params: parsed.params,
      steps,
      message: `Execution plan ready for "${parsed.tool}" (no changes made).`
    };
  }

  // Mutating tool in Agent Mode -> enforce Kill Switch, then save 5-min PendingAction with payloadHash!
  if (meta.mutating) {
    const gov = agentStore.getGovernance();
    if (gov.killSwitchActive) {
      const reason = 'Write actions are paused by the Governance Kill Switch. Reads, calculations, and summaries still work.';
      agentStore.addLog({ companyId, userId, role: safeRole, text: maskPII(text), tool: parsed.tool, result: 'killswitch_blocked', errorReason: reason, durationMs: Date.now() - startedAt });
      return { type: 'error', tool: parsed.tool, message: reason };
    }

    const requestId = generateRequestId();
    const payloadHash = computePayloadHash({ tool: parsed.tool, params: parsed.params, companyId, userId });
    const pending = agentStore.savePendingAction({
      companyId,
      userId,
      role: safeRole,
      tool: parsed.tool,
      confirmType: meta.confirm,
      params: parsed.params,
      payloadHash,
      requestId,
      originalText: maskPII(text),
      language
    });
    agentStore.recordOperation({
      id: pending.id,
      requestId,
      companyId,
      userId,
      tool: parsed.tool,
      payloadHash,
      status: 'awaiting_confirm'
    });
    agentStore.addLog({ companyId, userId, role: safeRole, text: maskPII(text), tool: parsed.tool, result: 'preview', actionId: pending.id, details: parsed.params, durationMs: Date.now() - startedAt });
    return {
      type: 'preview',
      tool: parsed.tool,
      confirmType: meta.confirm,
      actionId: pending.id,
      requestId,
      payloadHash,
      expiresAt: pending.expiresAt,
      params: parsed.params,
      message: meta.confirm === 'BUTTON_ONLY'
        ? 'Delete requires pressing the explicit Delete button. Spoken confirmation is disabled.'
        : 'Please review the preview and press Confirm to execute.'
    };
  }

  // Read-only tool -> return structured intent so frontend/main backend runs it against live DB
  agentStore.addLog({ companyId, userId, role: safeRole, text: maskPII(text), tool: parsed.tool, result: 'success', details: parsed.params, durationMs: Date.now() - startedAt });
  if (parsed.tool === 'calculate') {
    return {
      type: 'answer',
      kind: 'calculation',
      tool: 'calculate',
      params: parsed.params,
      language,
      message: parsed.params?.message || 'Calculated.'
    };
  }
  if (parsed.tool === 'get_summary') {
    return {
      type: 'answer',
      kind: 'summary',
      tool: 'get_summary',
      params: parsed.params,
      language,
      message: 'Preparing your studio briefing...'
    };
  }
  if (parsed.tool === 'navigate_page') {
    return {
      type: 'answer',
      tool: 'navigate_page',
      params: parsed.params,
      language,
      message: `Opening ${parsed.params?.label || parsed.params?.path}...`
    };
  }
  return {
    type: 'answer',
    tool: parsed.tool,
    params: parsed.params,
    language,
    message: `Resolved read command: ${parsed.tool}`
  };
}

export function confirmPendingAction({ actionId, userId = 'anonymous', companyId = 'default', role = 'MEMBER', updatedParams, idempotencyKey }) {
  // Enforce Governance Kill Switch at confirm time too
  if (agentStore.getGovernance().killSwitchActive) {
    return { ok: false, status: 423, message: 'Write Kill Switch is active. Action blocked.' };
  }

  // Idempotency protection: duplicate request executes at most once
  if (idempotencyKey && !agentStore.claimIdempotencyKey(idempotencyKey, actionId)) {
    return { ok: false, status: 409, message: 'Duplicate request ignored (idempotencyKey already claimed).' };
  }

  const rec = agentStore.getPendingAction(actionId);
  if (!rec) return { ok: false, status: 404, message: 'Pending action not found.' };
  if (rec.userId !== userId || rec.companyId !== companyId) {
    return { ok: false, status: 403, message: 'You cannot confirm another user or company action.' };
  }
  if (rec.status === 'EXPIRED') {
    return { ok: false, status: 410, message: 'Preview expired after 5 minutes. Please run the command again.' };
  }
  if (rec.status !== 'PENDING') {
    return { ok: false, status: 409, message: `Action already ${rec.status.toLowerCase()}.` };
  }

  // Re-check role permission at confirmation time (Test T17!)
  if (!agentStore.isToolAllowed(role, rec.tool)) {
    agentStore.updatePendingAction(actionId, { status: 'DENIED' });
    agentStore.recordOperation({ id: actionId, requestId: rec.requestId, companyId, userId, tool: rec.tool, payloadHash: rec.payloadHash, status: 'rejected' });
    return { ok: false, status: 403, message: 'Permission changed while awaiting confirmation. Action refused.' };
  }

  const finalParams = updatedParams ? { ...rec.params, ...updatedParams } : rec.params;
  const finalHash = computePayloadHash({ tool: rec.tool, params: finalParams, companyId, userId });
  agentStore.updatePendingAction(actionId, { status: 'CONFIRMED', finalParams, finalHash });
  agentStore.saveUndo(actionId, { tool: rec.tool, params: finalParams, userId, companyId });
  agentStore.recordOperation({ id: actionId, requestId: rec.requestId, companyId, userId, tool: rec.tool, payloadHash: finalHash, status: 'success' });
  agentStore.addAudit({
    companyId,
    userId,
    action: rec.tool,
    entity: rec.tool.split('_')[1] || rec.tool,
    recordId: actionId,
    requestId: rec.requestId,
    payloadHash: finalHash,
    before: rec.params,
    after: finalParams
  });
  agentStore.appendChatTurn(userId, 'yes', `Confirmed ${rec.tool}.`);
  agentStore.addLog({ companyId, userId, role, text: rec.originalText, tool: rec.tool, result: 'confirmed', actionId, details: finalParams });

  return {
    ok: true,
    type: 'done',
    tool: rec.tool,
    actionId,
    params: finalParams,
    message: `Confirmed ${rec.tool}.`
  };
}

export function cancelPendingAction({ actionId, userId = 'anonymous', companyId = 'default' }) {
  const rec = agentStore.getPendingAction(actionId);
  if (!rec) return { ok: false, status: 404, message: 'Pending action not found.' };
  if (rec.userId !== userId || rec.companyId !== companyId) {
    return { ok: false, status: 403, message: 'Forbidden.' };
  }
  agentStore.updatePendingAction(actionId, { status: 'CANCELLED' });
  agentStore.addLog({ companyId, userId, tool: rec.tool, result: 'cancelled', actionId });
  return { ok: true, type: 'done', message: 'Action cancelled.' };
}

export function undoAction({ actionId, userId = 'anonymous', companyId = 'default' }) {
  const rec = agentStore.getUndo(actionId);
  if (!rec) return { ok: false, status: 404, message: 'No undo record found.' };
  if (rec.userId !== userId || rec.companyId !== companyId) {
    return { ok: false, status: 403, message: 'Forbidden.' };
  }
  agentStore.consumeUndo(actionId);
  agentStore.addLog({ companyId, userId, tool: rec.tool, result: 'undone', actionId });
  return { ok: true, type: 'done', tool: rec.tool, params: rec.params, message: 'Undo recorded.' };
}

/**
 * Hybrid AI Agent Orchestrator — per MERN_Voice_Assistant_Guide.pdf
 *   1. Fast rule parser (0ms for clear EN / Roman-GU / GU commands)
 *   2. If unmatched, calls Gemini Function Calling with last 6 chat exchanges (12 turns)
 *   3. Enforces role permission, Chat/Plan/Agent mode, and confirmation gate in code
 */
export async function processCommandWithAI({
  text,
  mode = 'agent',
  language = 'en-IN',
  role = 'MEMBER',
  companyId = 'default',
  userId = 'anonymous'
}) {
  const fastResult = processTextCommand({ text, mode, language, role, companyId, userId });

  // Rule matched cleanly (or blocked/error/preview/plan) -> remember turn & return immediately
  if (fastResult.tool !== 'unknown') {
    if (fastResult.message) {
      agentStore.appendChatTurn(userId, text, fastResult.message);
    }
    return fastResult;
  }

  // Mask PII (phone, email, Aadhaar, PAN) BEFORE sending to Gemini AI!
  const maskedText = maskPII(text);
  const history = agentStore.getChatTurns(userId);
  const ai = await runGeminiAgent({ text: maskedText, history, language });
  if (!ai) {
    return fastResult;
  }

  if (ai.kind === 'text' && ai.reply) {
    agentStore.appendChatTurn(userId, text, ai.reply);
    agentStore.addLog({ companyId, userId, role: String(role).toUpperCase(), text, tool: 'gemini_chat', result: 'success' });
    return {
      type: 'answer',
      tool: 'ai_reply',
      message: ai.reply
    };
  }

  if (ai.kind === 'tool' && ai.tool) {
    const meta = getToolMeta(ai.tool);
    if (!meta) return fastResult;

    const safeRole = String(role || 'MEMBER').toUpperCase();
    const safeMode = ['chat', 'plan', 'agent'].includes(String(mode).toLowerCase()) ? String(mode).toLowerCase() : 'agent';

    if (!agentStore.isToolAllowed(safeRole, ai.tool)) {
      const reason = `Role ${safeRole} does not have voice permission for "${ai.tool}".`;
      agentStore.addLog({ companyId, userId, role: safeRole, text, tool: ai.tool, result: 'denied', errorReason: reason });
      return { type: 'error', tool: ai.tool, message: reason };
    }

    if (safeMode === 'chat' && meta.mutating) {
      return { type: 'error', tool: ai.tool, message: 'Mutating actions are paused in Chat mode. Switch to Agent mode to proceed.' };
    }

    if (safeMode === 'plan' && meta.mutating) {
      const steps = buildPlanSteps(ai.tool, ai.params, safeRole);
      agentStore.appendChatTurn(userId, text, `Plan ready for ${ai.tool}.`);
      return { type: 'answer', kind: 'plan', tool: ai.tool, params: ai.params, steps, message: `Execution plan ready for "${ai.tool}" (no changes made).` };
    }

    if (meta.mutating) {
      const pending = agentStore.savePendingAction({
        companyId,
        userId,
        role: safeRole,
        tool: ai.tool,
        confirmType: meta.confirm,
        params: ai.params,
        originalText: text,
        language
      });
      const msg = meta.confirm === 'BUTTON_ONLY'
        ? 'Delete requires pressing the explicit Delete button. Spoken confirmation is disabled.'
        : 'Please review the preview and press Confirm to execute.';
      agentStore.appendChatTurn(userId, text, msg);
      agentStore.addLog({ companyId, userId, role: safeRole, text, tool: ai.tool, result: 'preview', actionId: pending.id, details: ai.params });
      return { type: 'preview', tool: ai.tool, confirmType: meta.confirm, actionId: pending.id, expiresAt: pending.expiresAt, params: ai.params, message: msg };
    }

    const msg = ai.tool === 'navigate_page'
      ? `Opening ${ai.params?.label || ai.params?.path}...`
      : `Resolved command: ${ai.tool}`;
    agentStore.appendChatTurn(userId, text, msg);
    agentStore.addLog({ companyId, userId, role: safeRole, text, tool: ai.tool, result: 'success', details: ai.params });
    return { type: 'answer', tool: ai.tool, params: ai.params, language, message: msg };
  }

  return fastResult;
}

function buildPlanSteps(tool, params, role) {
  if (tool === 'create_note') {
    return [
      `Verify role permission (${role}) for create_note`,
      `Prepare editable sticky note preview "${params?.title || 'Studio Note'}"`,
      'Save note to Studio Sticky Notes only after Confirm click'
    ];
  }
  if (tool === 'create_task') {
    return [
      `Verify role permission (${role}) for create_task`,
      `Resolve project "${params?.projectHint || 'selected project'}" in company scope`,
      `Generate editable preview card for "${params?.title || 'New task'}"`,
      'Save only after explicit Confirm click'
    ];
  }
  if (tool === 'update_task') {
    return [
      `Verify role permission (${role}) for update_task`,
      `Locate task matching "${params?.query || 'task'}"`,
      'Display old vs new diff preview with version check',
      'Apply update on Confirm and register Undo snapshot'
    ];
  }
  return [
    `Verify Owner/Admin permission (current: ${role})`,
    `Locate task matching "${params?.query || 'task'}"`,
    'Require explicit Delete button click (spoken yes rejected)',
    'Soft delete with 30-day restore window'
  ];
}
