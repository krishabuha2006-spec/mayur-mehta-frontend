import React, { useState, useEffect, useMemo } from 'react';
import {
  Check,
  X,
  RefreshCw,
  Clock,
  AlertTriangle,
  Search,
  SkipForward,
  ArrowRight,
  Edit3
} from 'lucide-react';
import { motion } from 'framer-motion';

const SOURCE_LABELS = {
  user: 'your words',
  list: 'from list',
  lookup: 'from list',
  default: 'default',
  derived: 'derived'
};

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
    const day = d.getDay();
    const add = ((8 - day) % 7) || 7;
    d.setDate(d.getDate() + add);
  } else {
    d.setDate(d.getDate() + offsetDays);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function FilledChips({ items = [], onEditField }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <div className="jg-chips" aria-label="Filled fields">
      {items.map((item, idx) => {
        const key = item.key || item.fieldKey || `${item.label}_${idx}`;
        const label = item.label || key;
        const val = item.displayValue ?? item.value ?? '';
        if (!String(val).trim()) return null;
        return (
          <button
            key={key}
            type="button"
            className="jg-chip"
            title={`Edit ${label}`}
            onClick={() => onEditField?.(item)}
          >
            <span className="jg-chip-k">{label}:</span>
            <span className="jg-chip-v">{String(val)}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Guided Conversation Renderer (JARVIS_Guided_Conversation_Frontend.md Section 3 & 4).
 * Purely renders backend-driven `question`, `optional_offer`, `clarification`, and `review` replies.
 * Zero localStorage, zero filler defaults, zero client-side required/optional guessing.
 */
export function JarvisGuidedCard({
  payload,
  busy = false,
  onSelectChoice,
  onSubmitAnswer,
  onSkip,
  onEditField,
  onEditAsForm,
  onRefreshReview,
  onConfirmReview,
  onCancelDraft,
  onNoneSelected
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showAllChoices, setShowAllChoices] = useState(false);
  const [localInput, setLocalInput] = useState('');
  const [typedConfirm, setTypedConfirm] = useState('');
  const [remainingSec, setRemainingSec] = useState(null);

  const type = String(payload?.type || '').toLowerCase();

  useEffect(() => {
    setSearchQuery('');
    setDebouncedQuery('');
    setShowAllChoices(false);
    setLocalInput('');
    setTypedConfirm('');
  }, [payload?.draftId, payload?.fieldKey, type]);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(searchQuery.trim().toLowerCase()), 300);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  useEffect(() => {
    if (type !== 'review' || !payload?.expiresAt) {
      setRemainingSec(null);
      return undefined;
    }
    const tick = () => {
      const ms = typeof payload.expiresAt === 'number'
        ? payload.expiresAt
        : new Date(payload.expiresAt).getTime();
      if (!Number.isFinite(ms)) {
        setRemainingSec(null);
        return;
      }
      setRemainingSec(Math.max(0, Math.round((ms - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [type, payload?.expiresAt]);

  const rawChoices = useMemo(() => {
    const list = payload?.choices || payload?.options || payload?.candidates || [];
    return Array.isArray(list) ? list : [];
  }, [payload?.choices, payload?.options, payload?.candidates]);

  const filteredChoices = useMemo(() => {
    if (!debouncedQuery) return rawChoices;
    return rawChoices.filter((c) => {
      const name = String(c.name || c.label || c.title || '').toLowerCase();
      const detail = String(c.detail || c.meta || '').toLowerCase();
      return name.includes(debouncedQuery) || detail.includes(debouncedQuery);
    });
  }, [rawChoices, debouncedQuery]);

  if (!payload) return null;

  const filled = payload.filled || payload.filledFields || [];
  const draftId = payload.draftId || payload.id;

  // --- 1. QUESTION (Required or targeted field) ---
  if (type === 'question') {
    const visibleChoices = showAllChoices ? filteredChoices : filteredChoices.slice(0, 5);
    const inputType = String(payload.inputType || 'text').toLowerCase();
    const isDate = inputType === 'date' || inputType === 'datetime';
    const isYesNo = inputType === 'boolean' || inputType === 'yes_no' || inputType === 'yesno';
    const canSkip = payload.canSkip === true;

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="j-preview-card j-guided-card"
        role="region"
        aria-live="polite"
      >
        <div className="jg-head">
          <span className="jg-label">{payload.label || payload.fieldKey || 'Details needed'}</span>
          {payload.step && <span className="jg-step">{payload.step}</span>}
        </div>

        <FilledChips items={filled} onEditField={(item) => onEditField?.(draftId, item)} />

        {payload.validationError && (
          <div className="jg-warn-note">
            <AlertTriangle size={13} />
            <span>{payload.validationError}</span>
          </div>
        )}

        {payload.example && (
          <p className="jg-example">Example: {payload.example}</p>
        )}

        {rawChoices.length > 0 && (
          <div className="jg-picker">
            {(payload.searchable || rawChoices.length > 5) && (
              <div className="jg-search">
                <Search size={13} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search options..."
                  aria-label="Search options"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            {visibleChoices.length === 0 ? (
              <p className="jg-empty-note">No matching results found.</p>
            ) : (
              <div className="jg-choice-grid">
                {visibleChoices.map((c, idx) => {
                  const id = c.id ?? c.value ?? `${idx}`;
                  const name = c.name || c.label || c.title || String(id);
                  const detail = c.detail || c.meta || '';
                  return (
                    <button
                      key={String(id)}
                      type="button"
                      className="jg-pill-choice"
                      disabled={busy}
                      onClick={() =>
                        onSelectChoice?.({
                          draftId,
                          fieldKey: payload.fieldKey,
                          id,
                          name
                        })
                      }
                    >
                      <span>{name}</span>
                      {detail && <small>{detail}</small>}
                    </button>
                  );
                })}
              </div>
            )}

            {filteredChoices.length > 5 && !showAllChoices && (
              <button
                type="button"
                className="jg-more-btn"
                onClick={() => setShowAllChoices(true)}
              >
                Show more ({filteredChoices.length - 5})
              </button>
            )}
          </div>
        )}

        {isYesNo && rawChoices.length === 0 && (
          <div className="jg-choice-grid">
            <button
              type="button"
              className="jg-pill-choice"
              disabled={busy}
              onClick={() => onSubmitAnswer?.({ draftId, fieldKey: payload.fieldKey, value: 'yes' })}
            >
              Yes
            </button>
            <button
              type="button"
              className="jg-pill-choice"
              disabled={busy}
              onClick={() => onSubmitAnswer?.({ draftId, fieldKey: payload.fieldKey, value: 'no' })}
            >
              No
            </button>
          </div>
        )}

        {isDate && (
          <div className="jg-date-wrap">
            <div className="jg-date-display">
              <input
                type="date"
                value={localInput}
                onChange={(e) => setLocalInput(e.target.value)}
                aria-label={payload.label || 'Pick date'}
              />
              <span className="jg-date-indian">
                {localInput ? isoToDdMmYyyy(localInput) : 'dd/mm/yyyy'}
              </span>
            </div>
            <div className="jg-date-shortcuts">
              <button type="button" onClick={() => setLocalInput(getShortcutIso(0))}>Today</button>
              <button type="button" onClick={() => setLocalInput(getShortcutIso(1))}>Tomorrow</button>
              <button type="button" onClick={() => setLocalInput(getShortcutIso(0, true))}>Next Monday</button>
            </div>
            <button
              type="button"
              className="j-btn-primary jg-date-submit"
              disabled={busy || !localInput}
              onClick={() =>
                onSubmitAnswer?.({
                  draftId,
                  fieldKey: payload.fieldKey,
                  value: isoToDdMmYyyy(localInput)
                })
              }
            >
              <Check size={13} /> Use {localInput ? isoToDdMmYyyy(localInput) : 'date'}
            </button>
          </div>
        )}

        <div className="jg-foot">
          {canSkip && (
            <button
              type="button"
              className="j-btn-ghost"
              disabled={busy}
              onClick={() => onSkip?.(draftId)}
            >
              <SkipForward size={13} /> Skip
            </button>
          )}
          <button
            type="button"
            className="j-btn-ghost"
            disabled={busy}
            onClick={() => onCancelDraft?.(draftId)}
          >
            <X size={13} /> Cancel
          </button>
        </div>
      </motion.div>
    );
  }

  // --- 2. OPTIONAL OFFER (Offered once, always has Skip) ---
  if (type === 'optional_offer') {
    const optFields = Array.isArray(payload.fields) ? payload.fields : [];
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="j-preview-card j-guided-card"
        role="region"
        aria-live="polite"
      >
        <div className="jg-head">
          <span className="jg-label">Optional details</span>
        </div>
        <FilledChips items={filled} onEditField={(item) => onEditField?.(draftId, item)} />
        <div className="jg-choice-grid">
          {optFields.map((f) => {
            const key = f.key || f.fieldKey;
            const lbl = f.label || key;
            return (
              <button
                key={key}
                type="button"
                className="jg-pill-choice"
                disabled={busy}
                onClick={() => onEditField?.(draftId, { key, label: lbl })}
              >
                {lbl}
              </button>
            );
          })}
        </div>
        <div className="jg-foot">
          <button
            type="button"
            className="j-btn-primary"
            disabled={busy}
            onClick={() => onSkip?.(draftId)}
          >
            <SkipForward size={13} /> Skip &amp; review
          </button>
          <button
            type="button"
            className="j-btn-ghost"
            disabled={busy}
            onClick={() => onCancelDraft?.(draftId)}
          >
            <X size={13} /> Cancel
          </button>
        </div>
      </motion.div>
    );
  }

  // --- 3. CLARIFICATION (Disambiguation) ---
  if (type === 'clarification') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="j-preview-card j-guided-card"
      >
        <div className="jg-choice-list">
          {rawChoices.map((c, idx) => {
            const id = c.id ?? c.value ?? `${idx}`;
            const name = c.title || c.label || c.name || String(id);
            const detail = c.detail || c.meta || '';
            return (
              <button
                key={String(id)}
                type="button"
                className="jg-choice-row"
                disabled={busy}
                onClick={() =>
                  onSelectChoice?.({
                    draftId,
                    fieldKey: payload.fieldKey,
                    id,
                    name
                  })
                }
              >
                <div className="jg-choice-text">
                  <strong>{name}</strong>
                  {detail && <small>{detail}</small>}
                </div>
                <ArrowRight size={14} />
              </button>
            );
          })}
        </div>
        <div className="jg-foot">
          <button
            type="button"
            className="jg-none-btn"
            disabled={busy}
            onClick={() => onNoneSelected?.(draftId)}
          >
            <X size={13} /> None of these
          </button>
        </div>
      </motion.div>
    );
  }

  // --- 4. REVIEW (Final Confirmation Card) ---
  if (type === 'review') {
    const risk = String(payload.risk || 'medium').toLowerCase();
    const isDelete = risk === 'critical' || payload.confirmType === 'typed' || payload.confirmMode === 'BUTTON_ONLY';
    const requiredWord = String(payload.typedWord || (payload.confirmType === 'typed' ? 'DELETE' : '')).trim().toUpperCase();
    const wordOk = !requiredWord || typedConfirm.trim().toUpperCase() === requiredWord;
    const expired = payload.expired === true || (remainingSec !== null && remainingSec === 0);
    const mins = remainingSec !== null ? Math.floor(remainingSec / 60) : 0;
    const secs = remainingSec !== null ? String(remainingSec % 60).padStart(2, '0') : '00';
    const rows = Array.isArray(payload.fields) ? payload.fields : [];
    const changes = Array.isArray(payload.changes) ? payload.changes : [];
    const unset = Array.isArray(payload.unset || payload.unsetOptional) ? (payload.unset || payload.unsetOptional) : [];
    const impact = Array.isArray(payload.impact) ? payload.impact : [];
    const canConfirm = !expired && !busy && wordOk;
    const btnText = payload.buttonLabel || payload.actionLabel || (payload.confirmType === 'approver' ? 'Send for approval' : 'Confirm');

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
        className={`j-preview-card j-guided-card ${isDelete ? 'is-danger' : ''}`}
      >
        <div className="j-preview-head">
          <div className="j-preview-title-wrap">
            <span className={`jg-risk is-${risk}`}>{risk.toUpperCase()}</span>
            <strong>{payload.actionTitle || 'Please review'}</strong>
          </div>
          {remainingSec !== null && (
            <span className={`j-expiry ${expired || remainingSec < 60 ? 'is-low' : ''}`}>
              <Clock size={11} /> {expired ? 'Expired' : `${mins}:${secs}`}
            </span>
          )}
        </div>

        {impact.length > 0 && (
          <div className="j-danger-note">
            <AlertTriangle size={14} />
            <div>
              <strong>Affected items:</strong>{' '}
              {impact.map((it) => (typeof it === 'string' ? it : `${it.label}: ${it.count}`)).join(' · ')}
            </div>
          </div>
        )}

        {rows.length > 0 && (
          <div className="jg-review-rows">
            {rows.map((r, i) => {
              const src = SOURCE_LABELS[r.source] || r.source || '';
              return (
                <button
                  key={r.key || r.label || i}
                  type="button"
                  className={`jg-review-row ${r.source === 'default' ? 'is-default' : ''}`}
                  onClick={() => onEditField?.(draftId, r)}
                  title="Tap to edit"
                >
                  <span className="jg-review-k">{r.label}</span>
                  <span className="jg-review-v">
                    {String(r.displayValue ?? r.value ?? '—')}
                    {src && <em className="jg-source-tag">{src}</em>}
                  </span>
                  <Edit3 size={12} className="jg-review-edit-ic" />
                </button>
              );
            })}
          </div>
        )}

        {changes.length > 0 && (
          <div className="j-diff-box">
            {changes.map((ch, i) => (
              <div key={ch.key || i} className="j-diff-row">
                <span className="j-diff-key">{ch.label || ch.key}</span>
                <span className="j-diff-old">{String(ch.oldValue ?? '—')}</span>
                <span className="j-diff-arrow">→</span>
                <span className="j-diff-new">{String(ch.newValue ?? '—')}</span>
              </div>
            ))}
          </div>
        )}

        {unset.length > 0 && (
          <p className="jg-unset">Not set: {unset.join(', ')}</p>
        )}

        {requiredWord && !expired && (
          <label className="j-field jg-typed-wrap">
            <span>Type <strong>{requiredWord}</strong> to unlock {btnText} *</span>
            <input
              type="text"
              value={typedConfirm}
              onChange={(e) => setTypedConfirm(e.target.value)}
              placeholder={requiredWord}
              autoComplete="off"
            />
          </label>
        )}

        <div className="j-preview-actions">
          <button
            type="button"
            className="j-btn-ghost"
            disabled={busy}
            onClick={() => onCancelDraft?.(draftId)}
          >
            <X size={13} /> Cancel
          </button>
          {onEditAsForm && (
            <button
              type="button"
              className="j-btn-ghost"
              disabled={busy}
              onClick={() => onEditAsForm?.(payload)}
            >
              Edit as form
            </button>
          )}
          {expired ? (
            <button
              type="button"
              className="j-btn-primary"
              disabled={busy}
              onClick={() => onRefreshReview?.(draftId)}
            >
              <RefreshCw size={13} />
              <span>{busy ? 'Refreshing...' : 'Refresh review'}</span>
            </button>
          ) : (
            <button
              type="button"
              className={isDelete ? 'j-btn-danger' : 'j-btn-primary'}
              disabled={!canConfirm}
              onClick={() => onConfirmReview?.(payload, requiredWord ? typedConfirm.trim().toUpperCase() : undefined)}
            >
              <Check size={13} />
              <span>{busy ? 'Applying...' : btnText}</span>
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  return null;
}

export default JarvisGuidedCard;
