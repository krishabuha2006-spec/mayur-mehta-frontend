import React from 'react';
import { ArrowUpRight, X } from 'lucide-react';

/**
 * Smart Clarification & Cross-Entity Disambiguation Card
 * per JARVIS_Guided_Conversation_Frontend.md Section 3.4 & SF-F21.
 * Never pre-selects an option; includes explicit "None of these".
 */
export function JarvisClarificationCard({
  candidates = [],
  onSelectCandidate,
  onNoneSelected
}) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  return (
    <div className="j-preview-card j-guided-card">
      <div className="jg-choice-list">
        {candidates.map((c, idx) => (
          <button
            key={`${c.entity || 'item'}-${c.id || idx}`}
            type="button"
            className="jg-choice-row"
            onClick={() => onSelectCandidate?.(c)}
          >
            <div className="jg-choice-text">
              <strong>{c.label || c.title || c.name || String(c)}</strong>
              {(c.meta || c.detail) && (
                <small>{c.meta || c.detail}</small>
              )}
            </div>
            <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
      {onNoneSelected && (
        <button
          type="button"
          className="jg-none-btn"
          onClick={() => onNoneSelected()}
        >
          <X size={13} />
          <span>None of these</span>
        </button>
      )}
    </div>
  );
}

export default JarvisClarificationCard;
