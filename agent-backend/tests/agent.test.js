import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPII } from '../src/security/piiMask.js';
import { evaluateCalculation } from '../src/tools/calculator.js';
import { parseCommand } from '../src/parser/commandParser.js';
import { processTextCommand, confirmPendingAction } from '../src/services/agentService.js';
import { agentStore } from '../src/services/store.js';

test('PII masking hides email, phone, Aadhaar, and PAN', () => {
  const input = 'Call 9876543210 or email raj@example.com, PAN ABCDE1234F, Aadhaar 1234 5678 9012';
  const out = maskPII(input);
  assert.ok(!out.includes('9876543210'));
  assert.ok(!out.includes('raj@example.com'));
  assert.ok(!out.includes('ABCDE1234F'));
  assert.ok(!out.includes('1234 5678 9012'));
  assert.ok(out.includes('[PHONE]'));
  assert.ok(out.includes('[EMAIL]'));
  assert.ok(out.includes('[PAN]'));
  assert.ok(out.includes('[AADHAAR]'));
});

test('Safe calculator computes GST, discount, and arithmetic without eval', () => {
  assert.equal(evaluateCalculation('12500 + 18% GST').result, 14750);
  assert.equal(evaluateCalculation('18 percent GST on 12500').result, 14750);
  assert.equal(evaluateCalculation('10000 - 15%').result, 8500);
  assert.equal(evaluateCalculation('18% of 50000').result, 9000);
  assert.equal(evaluateCalculation('2500 * 4').result, 10000);
  assert.equal(evaluateCalculation('2 lakh + 5 hajaar').result, 205000);
});

test('Parser resolves navigation, counts, summary, and dangerous blocks', () => {
  assert.deepEqual(parseCommand('open dashboard'), {
    tool: 'navigate_page',
    params: { path: '/dashboard', label: 'Dashboard' }
  });
  assert.deepEqual(parseCommand('open teams'), {
    tool: 'navigate_page',
    params: { path: '/team', label: 'Team' }
  });
  assert.deepEqual(parseCommand('how many project existing in my software ?'), {
    tool: 'find_projects',
    params: { query: '', status: null }
  });
  assert.equal(parseCommand('good morning jarvis').tool, 'get_summary');
  assert.equal(parseCommand('aaj nu summary aapo').tool, 'get_summary');
  assert.equal(parseCommand('delete company').tool, 'blocked');
  assert.equal(parseCommand('change my password').tool, 'blocked');
  assert.equal(parseCommand('add one sticky notes').tool, 'create_note');
});

test('Single-use PendingAction blocks replay and cross-user confirm', () => {
  const preview = processTextCommand({
    text: 'create sticky note test audit',
    mode: 'agent',
    role: 'OWNER',
    companyId: 'sec_test',
    userId: 'owner_1'
  });
  assert.equal(preview.type, 'preview');
  assert.ok(preview.actionId);

  const otherUser = confirmPendingAction({
    actionId: preview.actionId,
    userId: 'attacker_2',
    companyId: 'sec_test',
    role: 'OWNER'
  });
  assert.equal(otherUser.ok, false);
  assert.equal(otherUser.status, 403);

  const first = confirmPendingAction({
    actionId: preview.actionId,
    userId: 'owner_1',
    companyId: 'sec_test',
    role: 'OWNER'
  });
  assert.equal(first.ok, true);

  const replay = confirmPendingAction({
    actionId: preview.actionId,
    userId: 'owner_1',
    companyId: 'sec_test',
    role: 'OWNER'
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.status, 409);
});

test('Chat mode blocks mutating actions', () => {
  const res = processTextCommand({
    text: 'create task site visit',
    mode: 'chat',
    role: 'OWNER',
    companyId: 'sec_test',
    userId: 'owner_1'
  });
  assert.equal(res.type, 'error');
});

test('Idempotency key prevents duplicate confirms and payloadHash is attached', () => {
  const preview = processTextCommand({
    text: 'create sticky note idempotent check',
    mode: 'agent',
    role: 'OWNER',
    companyId: 'sec_test',
    userId: 'owner_1'
  });
  assert.equal(preview.type, 'preview');
  assert.ok(String(preview.payloadHash || '').startsWith('sha256:'));
  assert.ok(String(preview.requestId || '').startsWith('req_'));

  const key = `idem_${Date.now()}`;
  const first = confirmPendingAction({
    actionId: preview.actionId,
    userId: 'owner_1',
    companyId: 'sec_test',
    role: 'OWNER',
    idempotencyKey: key
  });
  assert.equal(first.ok, true);

  const dup = confirmPendingAction({
    actionId: preview.actionId,
    userId: 'owner_1',
    companyId: 'sec_test',
    role: 'OWNER',
    idempotencyKey: key
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.status, 409);
});

test('Kill Switch stops writes while keeping reads and calculator working', () => {
  agentStore.setKillSwitch({ active: true, updatedBy: 'owner_1', reason: 'test' });
  try {
    const blockedWrite = processTextCommand({
      text: 'create sticky note should fail',
      mode: 'agent',
      role: 'OWNER',
      companyId: 'sec_test',
      userId: 'owner_1'
    });
    assert.equal(blockedWrite.type, 'error');

    const allowedRead = processTextCommand({
      text: 'open dashboard',
      mode: 'agent',
      role: 'OWNER',
      companyId: 'sec_test',
      userId: 'owner_1'
    });
    assert.equal(allowedRead.type, 'answer');
    assert.equal(allowedRead.tool, 'navigate_page');

    const allowedCalc = processTextCommand({
      text: '12500 + 18% GST',
      mode: 'agent',
      role: 'OWNER',
      companyId: 'sec_test',
      userId: 'owner_1'
    });
    assert.equal(allowedCalc.type, 'answer');
    assert.equal(allowedCalc.params.result, 14750);
  } finally {
    agentStore.setKillSwitch({ active: false, updatedBy: 'owner_1', reason: 'test done' });
  }
});

test('Audit hash-chain integrity verifies cleanly', () => {
  const verify = agentStore.verifyAuditChain();
  assert.equal(verify.valid, true);
  assert.ok(verify.checked >= 1);
});
