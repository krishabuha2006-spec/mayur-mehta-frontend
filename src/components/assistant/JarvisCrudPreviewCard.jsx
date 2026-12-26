import React, { useState, useEffect } from 'react';
import { Check, Trash2, X, Clock, AlertTriangle, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';

const FILLER_RE = /^(task|hello|hi|hii|hey|ok|okay|yes|no|test|\?+)$/i;

function sanitizeInitialValue(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || FILLER_RE.test(s)) return '';
  return val;
}

function isoToDdMmYyyy(iso) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(iso);
}

function getShortcutIso(offsetDays = 0, nextMonday = false) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  if (nextMonday) {
    const day = d.getDay(); // 0=Sun..6=Sat
    const add = ((8 - day) % 7) || 7;
    d.setDate(d.getDate() + add);
  } else {
    d.setDate(d.getDate() + offsetDays);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Editable CRUD Preview, Diff, Expiry & Confirm Card
 * Aligned with JARVIS_Guided_Conversation_Frontend.md Section 2 & AGENTS.md Rules #4, #5.
 * - Never prefills filler defaults ("Task", "Hello").
 * - Never invents a local expiry timer when backend omits expiresAt.
 * - Shows Refresh review button when expired (never a dead disabled card).
 * - Displays India dd/mm/yyyy date format with Today / Tomorrow / Next Monday shortcuts.
 */
export function JarvisCrudPreviewCard({
  operation,
  projects = [],
  busy = false,
  onConfirm,
  onCancel,
  onRefreshReview
}) {
  const [formValues, setFormValues] = useState({});
  const [remainingSec, setRemainingSec] = useState(null);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (!operation) return;
    const init = {};
    (operation.editableFields || []).forEach((f) => {
      // Never prefill with junk/filler text; only keep explicit backend values
      init[f.key] = sanitizeInitialValue(f.value ?? f.default ?? '');
    });
    setFormValues(init);
    setConfirmText('');
  }, [operation]);

  useEffect(() => {
    if (!operation?.expiresAt) {
      setRemainingSec(null);
      return undefined;
    }
    const tick = () => {
      const expiryMs =
        typeof operation.expiresAt === 'number'
          ? operation.expiresAt
          : new Date(operation.expiresAt).getTime();
      if (!Number.isFinite(expiryMs)) {
        setRemainingSec(null);
        return;
      }
      const diff = Math.max(0, Math.round((expiryMs - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [operation?.expiresAt]);

  if (!operation) return null;

  const isDelete =
    operation.actionType === 'DELETE' || operation.confirmMode === 'BUTTON_ONLY';
  const requiredConfirmWord = String(
    operation.typedConfirmWord || operation.confirmWord || (isDelete ? 'DELETE' : '')
  ).trim().toUpperCase();
  const confirmWordOk = !requiredConfirmWord || confirmText.trim().toUpperCase() === requiredConfirmWord;
  const expired = operation.expired === true || (remainingSec !== null && remainingSec === 0);
  const mins = remainingSec !== null ? Math.floor(remainingSec / 60) : 0;
  const secs = remainingSec !== null ? String(remainingSec % 60).padStart(2, '0') : '00';

  const handleChange = (key, val) =>
    setFormValues((prev) => ({ ...prev, [key]: val }));

  const canConfirm =
    !expired &&
    !busy &&
    confirmWordOk &&
    (operation.editableFields || []).every((f) => {
      if (f.type === 'hidden' || !f.required) return true;
      return String(formValues[f.key] ?? '').trim().length > 0;
    });

  const changesObj = operation.preview?.changes || operation.changes || {};
  const beforeObj = operation.preview?.before || operation.before || null;
  const afterObj = operation.preview?.after || operation.after || null;
  const primaryLabel =
    operation.buttonLabel ||
    operation.actionLabel ||
    (isDelete
      ? `Delete ${operation.entity || ''}`.trim()
      : `Confirm ${operation.entity || operation.actionType || ''}`.trim());

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={`j-preview-card ${isDelete ? 'is-danger' : ''}`}
    >
      <div className="j-preview-head">
        <div className="j-preview-title-wrap">
          <span
            className={`j-action-badge is-${String(operation.actionType || 'update').toLowerCase()}`}
          >
            {operation.actionType || 'ACTION'}
          </span>
          <strong>{operation.title || `${operation.entity || 'Record'} Preview`}</strong>
        </div>
        {remainingSec !== null && (
          <span className={`j-expiry ${expired || remainingSec < 60 ? 'is-low' : ''}`}>
            <Clock size={11} /> {expired ? 'Expired' : `${mins}:${secs}`}
          </span>
        )}
      </div>

      {operation.summary && <p className="j-preview-summary">{operation.summary}</p>}

      {Array.isArray(operation.editableFields) && operation.editableFields.some((f) => f.type !== 'hidden') && (
        <div className="j-preview-grid">
          {operation.editableFields
            .filter((f) => f.type !== 'hidden')
            .map((f, idx) => (
            <label key={f.key} className="j-field">
              <span>
                {f.label}
                {f.required ? ' *' : ''}
              </span>
              {f.type === 'select' ? (
                <select
                  value={formValues[f.key] ?? ''}
                  onChange={(e) => handleChange(f.key, e.target.value)}
                >
                  {(f.options || []).map((opt) => {
                    const val = typeof opt === 'object' ? opt.value : opt;
                    const lbl = typeof opt === 'object' ? opt.label : opt;
                    return (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    );
                  })}
                </select>
              ) : f.type === 'projectSelect' ? (
                <select
                  value={formValues[f.key] ?? ''}
                  onChange={(e) => handleChange(f.key, e.target.value)}
                >
                  <option value="">Select project...</option>
                  {(Array.isArray(f.options) && f.options.length > 0
                    ? f.options
                    : projects.map((p) => ({
                        value: p._id || p.id,
                        label: p.name || p.title
                      }))
                  ).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  rows={2}
                  placeholder={f.placeholder || ''}
                  value={formValues[f.key] ?? ''}
                  onChange={(e) => handleChange(f.key, e.target.value)}
                />
              ) : f.type === 'date' ? (
                <div className="jg-date-wrap">
                  <div className="jg-date-display">
                    <input
                      type="date"
                      value={formValues[f.key] ?? ''}
                      onChange={(e) => handleChange(f.key, e.target.value)}
                      aria-label={f.label}
                    />
                    <span className="jg-date-indian">
                      {formValues[f.key] ? isoToDdMmYyyy(formValues[f.key]) : 'dd/mm/yyyy'}
                    </span>
                  </div>
                  <div className="jg-date-shortcuts">
                    <button type="button" onClick={() => handleChange(f.key, getShortcutIso(0))}>Today</button>
                    <button type="button" onClick={() => handleChange(f.key, getShortcutIso(1))}>Tomorrow</button>
                    <button type="button" onClick={() => handleChange(f.key, getShortcutIso(0, true))}>Next Monday</button>
                  </div>
                </div>
              ) : (
                <input
                  type={f.type || 'text'}
                  autoFocus={idx === 0 && !String(formValues[f.key] ?? '').trim()}
                  placeholder={f.placeholder || ''}
                  value={formValues[f.key] ?? ''}
                  onChange={(e) => handleChange(f.key, e.target.value)}
                />
              )}
            </label>
          ))}
        </div>
      )}

      {Object.keys(changesObj).length > 0 && (
        <div className="j-diff-box">
          {Object.entries(changesObj).map(([field, pair]) => (
            <div key={field} className="j-diff-row">
              <span className="j-diff-key">{field}</span>
              <span className="j-diff-old">
                {String(
                  Array.isArray(pair) ? (pair[0] ?? '—') : (beforeObj?.[field] ?? '—')
                )}
              </span>
              <span className="j-diff-arrow">→</span>
              <span className="j-diff-new">
                {String(Array.isArray(pair) ? (pair[1] ?? '—') : pair)}
              </span>
            </div>
          ))}
        </div>
      )}

      {!Object.keys(changesObj).length && (beforeObj || afterObj) && (
        <div className="j-diff-box">
          {beforeObj && (
            <div>
              <span className="j-diff-key">BEFORE</span>
              <pre className="j-diff-pre">{JSON.stringify(beforeObj, null, 2)}</pre>
            </div>
          )}
          {afterObj && (
            <div>
              <span className="j-diff-key is-after">AFTER</span>
              <pre className="j-diff-pre is-after">{JSON.stringify(afterObj, null, 2)}</pre>
            </div>
          )}
        </div>
      )}

      {isDelete && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="j-danger-note" style={{ marginTop: 0 }}>
            <AlertTriangle size={14} />
            <span>
              Type <strong>{requiredConfirmWord}</strong> and press the red Delete button below. Spoken &ldquo;yes&rdquo; is disabled for safety.
            </span>
          </div>
          <label className="j-field">
            <span>Type &ldquo;{requiredConfirmWord}&rdquo; to unlock Delete *</span>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={requiredConfirmWord}
              autoComplete="off"
              aria-label={`Type ${requiredConfirmWord} to confirm delete`}
            />
          </label>
        </div>
      )}

      <div className="j-preview-actions">
        <button
          type="button"
          className="j-btn-ghost"
          disabled={busy}
          onClick={() => onCancel(operation)}
        >
          <X size={13} /> Cancel
        </button>
        {expired && onRefreshReview ? (
          <button
            type="button"
            className="j-btn-primary"
            disabled={busy}
            onClick={() => onRefreshReview(operation)}
          >
            <RefreshCw size={13} />
            <span>{busy ? 'Refreshing...' : 'Refresh review'}</span>
          </button>
        ) : (
          <button
            type="button"
            className={isDelete ? 'j-btn-danger' : 'j-btn-primary'}
            disabled={!canConfirm}
            onClick={() => onConfirm(operation, formValues, requiredConfirmWord ? confirmText.trim().toUpperCase() : undefined)}
          >
            {isDelete ? <Trash2 size={13} /> : <Check size={13} />}
            <span>{busy ? 'Applying...' : primaryLabel}</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}

export default JarvisCrudPreviewCard;
