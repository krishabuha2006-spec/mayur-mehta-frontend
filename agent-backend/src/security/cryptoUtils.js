import crypto from 'node:crypto';

/**
 * Cryptographic helpers for NexAlliance JARVIS Master PRD v2.0
 *   - payloadHash(): binds preview data to confirmation approval (SHA-256)
 *   - auditHash(): builds tamper-evident append-only audit chain (prevHash -> hash)
 *   - generateRequestId(): unique trace ID per request
 */
function stableStringify(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function computePayloadHash(payload) {
  return `sha256:${crypto.createHash('sha256').update(stableStringify(payload)).digest('hex')}`;
}

export function computeAuditHash(prevHash, entryBody) {
  const material = `${prevHash || 'GENESIS'}|${stableStringify(entryBody)}`;
  return `sha256:${crypto.createHash('sha256').update(material).digest('hex')}`;
}

export function generateRequestId() {
  return `req_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}
