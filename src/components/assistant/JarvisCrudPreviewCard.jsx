import React, { useState, useEffect } from 'react';
import { Check, Trash2, X, Clock, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * Editable CRUD Preview, Diff, Expiry & Confirm Card
 * Aligned with JARVIS_MASTER_FRONTEND_PRD (1).md Section 8.3 & AGENTS.md Rules #4, #5.
 */
export function JarvisCrudPreviewCard({
  operation,
  projects = [],
  busy = false,
  onConfirm,
  onCancel
}) {
  const [formValues, setFormValues] = useState({});
  const [remainingSec, setRemainingSec] = useState(300);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (!operation) return;
    const init = {};
    (operation.editableFields || []).forEach((f) => {
      init[f.key] = f.value ?? f.default ?? '';
    });
    setFormValues(init);
    setConfirmText('');
  }, [operation]);

  useEffect(() => {
    if (!operation?.expiresAt) {
      setRemainingSec(300);
      return undefined;
    }
    const tick = () => {
      const expiryMs =
        typeof operation.expiresAt === 'number'
          ? operation.expiresAt
          : new Date(operation.expiresAt).getTime();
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
  const expired = remainingSec === 0;
  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, '0');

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
        <span className={`j-expiry ${remainingSec < 60 ? 'is-low' : ''}`}>
          <Clock size={11} /> {expired ? 'Expired' : `${mins}:${secs}`}
        </span>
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
        <button
          type="button"
          className={isDelete ? 'j-btn-danger' : 'j-btn-primary'}
          disabled={!canConfirm}
          onClick={() => onConfirm(operation, formValues)}
        >
          {isDelete ? <Trash2 size={13} /> : <Check size={13} />}
          <span>
            {busy
              ? 'Applying...'
              : isDelete
                ? `Delete ${operation.entity || ''}`.trim()
                : `Confirm ${operation.entity || operation.actionType || ''}`.trim()}
          </span>
        </button>
      </div>
    </motion.div>
  );
}

export default JarvisCrudPreviewCard;
