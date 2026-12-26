import React from 'react';
import { ArrowUpRight } from 'lucide-react';

/**
 * Smart Clarification & Cross-Entity Suggestion Card
 * per JARVIS_FRONTEND_COMPLETE_GUIDE.md Section 5.2.
 */
export function JarvisClarificationCard({ candidates = [], onSelectCandidate }) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  return (
    <div className="j-preview-card">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {candidates.map((c, idx) => (
          <button
            key={`${c.entity || 'item'}-${c.id || idx}`}
            type="button"
            className="j-chip-link"
            style={{
              justifyContent: 'space-between',
              padding: '10px 12px',
              borderRadius: 10,
              width: '100%'
            }}
            onClick={() => onSelectCandidate?.(c)}
          >
            <div style={{ textAlign: 'left' }}>
              <strong style={{ display: 'block', fontSize: 12.5 }}>
                {c.label || c.title || String(c)}
              </strong>
              {c.meta && (
                <small style={{ color: 'var(--text-muted, #7B6F62)' }}>{c.meta}</small>
              )}
            </div>
            <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}

export default JarvisClarificationCard;
