import React, { useState } from 'react';
import {
  ExternalLink,
  ArrowUpRight,
  ThumbsUp,
  ThumbsDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Volume2,
  Square
} from 'lucide-react';
import { JarvisAnalyticsCard } from './JarvisAnalyticsCard';
import { JarvisDiagramCard } from './JarvisDiagramCard';
import { JarvisUploadFormCard } from './JarvisUploadFormCard';
import { JarvisClarificationCard } from './JarvisClarificationCard';
import { downloadExcelWorkbook } from '../../utils/csvExport';

const PAGE_SIZE = 25;
const DOWN_REASONS = ['Wrong tool', 'Wrong data', 'Wrong language', 'Other'];

/**
 * Unified Message Dispatcher — aligned with JARVIS_FRONTEND_IMPROVEMENT_GUIDE.md
 *   - F-09: Paginated list table (25 rows/page, sticky header, Excel export — handles 100+ rows)
 *   - F-08: Thumbs-down inline reason chips + optional note + thank-you notice
 * Strictly safe React JSX (zero dangerouslySetInnerHTML / eval).
 */
export function JarvisMessageRenderer({
  message,
  renderRichText,
  onNavigate,
  onRunCommand,
  onSelectCandidate,
  onDrawingUploaded,
  onFeedback,
  feedbackValue,
  showFeedback,
  onSpeak,
  isSpeaking = false,
  onStopSpeaking
}) {
  const m = message;
  const [page, setPage] = useState(1);
  const [downOpen, setDownOpen] = useState(false);
  const [downReason, setDownReason] = useState('Wrong tool');
  const [downNote, setDownNote] = useState('');
  const [feedbackThanks, setFeedbackThanks] = useState(false);

  const items = Array.isArray(m.items) ? m.items : [];
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExportList = () => {
    if (!items.length) return;
    downloadExcelWorkbook({
      sheetName: String(m.heading || 'Results').slice(0, 28),
      headers: ['#', 'Title', 'Details', 'Status'],
      rows: items.map((it, idx) => [idx + 1, it.title || '', it.meta || '', it.badge || '']),
      filename: `${String(m.heading || 'JARVIS_List').replace(/[^a-z0-9]+/gi, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`
    });
  };

  const handleSubmitDown = (e) => {
    e.preventDefault();
    onFeedback?.(m, 'down', { reason: downReason, note: downNote.trim() });
    setDownOpen(false);
    setFeedbackThanks(true);
    setDownNote('');
  };

  return (
    <div className={`va-msg is-${m.from} ${m.tone ? `tone-${m.tone}` : ''}`}>
      {m.from === 'assistant' ? (
        m.isTyping ? (
          <p className="va-msg-text">
            {m.text}
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 2,
                height: '1em',
                marginLeft: 2,
                verticalAlign: '-0.12em',
                background: '#8B725E',
                borderRadius: 1,
                opacity: 0.85
              }}
            />
          </p>
        ) : (
          renderRichText(m.text)
        )
      ) : (
        <p className="va-msg-text">{m.text}</p>
      )}

      {m.kind === 'upload_form' && m.uploadPayload && (
        <JarvisUploadFormCard payload={m.uploadPayload} onUploaded={onDrawingUploaded} />
      )}

      {m.kind === 'clarification' && Array.isArray(m.candidates) && (
        <JarvisClarificationCard candidates={m.candidates} onSelectCandidate={onSelectCandidate} />
      )}

      {m.kind === 'options' && Array.isArray(m.options) && m.options.length > 0 && (
        <div className="ac-pill-grid" style={{ marginTop: 8, justifyContent: 'flex-start' }}>
          {m.options.map((opt, idx) => {
            const label = typeof opt === 'string' ? opt : opt?.label || opt?.title || String(opt);
            const meta = typeof opt === 'object' ? opt?.meta : '';
            const cmd = typeof opt === 'string' ? opt : opt?.command || opt?.value || opt?.message || label;
            return (
              <button
                key={`${label}-${idx}`}
                type="button"
                className="ac-pill-btn"
                onClick={() => onRunCommand(cmd)}
                title={meta || label}
              >
                <span>{meta ? `${label} · ${meta}` : label}</span>
              </button>
            );
          })}
        </div>
      )}

      {m.kind === 'diagram' && m.mermaidCode && (
        <JarvisDiagramCard
          title={m.title}
          diagramKind={m.diagramKind}
          description={m.description}
          mermaidCode={m.mermaidCode}
          relatedLinks={m.relatedLinks}
          onNavigateDone={() => onNavigate?.(null)}
        />
      )}

      {m.kind === 'analytics' && (
        <JarvisAnalyticsCard
          title={m.title}
          summaryText={m.summaryText}
          highlights={m.highlights}
          kpis={m.kpis}
          charts={m.charts}
          chartType={m.chartType}
          chartData={m.chartData}
          link={m.link}
          exportFilename={m.exportFilename}
          onNavigateDone={() => onNavigate?.(null)}
        />
      )}

      {m.kind === 'plan' && Array.isArray(m.steps) && (
        <ol className="va-plan-list">
          {m.steps.map((st, idx) => (
            <li key={idx}>{st}</li>
          ))}
        </ol>
      )}

      {m.kind === 'stats' && Array.isArray(m.stats) && (
        <div className="va-stats-row">
          {m.stats.map((s) => (
            <div key={s.label} className="va-stat-box">
              <span className="va-stat-label">{s.label}</span>
              <strong className="va-stat-val">{s.value}</strong>
            </div>
          ))}
        </div>
      )}

      {m.kind === 'list' && items.length > 0 && (
        <div className="va-table-card">
          <div className="va-table-head" style={{ position: 'sticky', top: 0, zIndex: 2 }}>
            <div className="va-table-title">
              <strong>{m.heading || 'Results'}</strong>
              <span>{m.countLabel || `${items.length} items`}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="va-table-action" onClick={handleExportList} title="Export Excel">
                <Download size={11} /> Excel
              </button>
              {m.link && (
                <button type="button" className="va-table-action" onClick={() => onNavigate(m.link.to)}>
                  {m.link.label} <ExternalLink size={11} />
                </button>
              )}
            </div>
          </div>

          <div className="va-table-rows" style={{ maxHeight: 360, overflowY: 'auto' }}>
            {pageItems.map((item, idx) => {
              const globalIdx = (safePage - 1) * PAGE_SIZE + idx + 1;
              return (
                <button
                  key={item.id || `${item.title}-${globalIdx}`}
                  type="button"
                  className="va-table-row"
                  onClick={() => onNavigate(item.to)}
                >
                  <span className="va-row-idx">{String(globalIdx).padStart(2, '0')}</span>
                  <div className="va-row-main">
                    <span className="va-row-title">{item.title}</span>
                    {item.meta && <span className="va-row-meta">{item.meta}</span>}
                  </div>
                  {item.badge && (
                    <span className={`va-row-badge is-${item.badgeTone || 'neutral'}`}>
                      {item.badge}
                    </span>
                  )}
                  <ArrowUpRight size={13} className="va-row-arrow" />
                </button>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderTop: '1px solid var(--border, #e8e3db)', fontSize: 11.5 }}>
              <span style={{ color: 'var(--text-muted, #7B6F62)' }}>
                Page {safePage} of {totalPages} · {items.length} total
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="j-chip-link"
                  style={{ padding: '3px 8px' }}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={12} /> Prev
                </button>
                <button
                  type="button"
                  className="j-chip-link"
                  style={{ padding: '3px 8px' }}
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                >
                  Next <ChevronRight size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {m.link && m.kind !== 'list' && m.kind !== 'analytics' && (
        <button type="button" className="va-link-btn" onClick={() => onNavigate(m.link.to)}>
          {m.link.label} <ExternalLink size={12} />
        </button>
      )}

      {m.from === 'assistant' && showFeedback && (
        <div style={{ marginTop: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              aria-label="Play voice reply"
              title="Play reply voice"
              onClick={() => onSpeak?.(m)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                border: isSpeaking ? '1px solid #8B725E' : '1px solid #E8E3DB',
                borderRadius: 6,
                background: isSpeaking ? '#F2ECE4' : '#FAF8F5',
                cursor: 'pointer',
                color: isSpeaking ? '#5C4A3A' : '#7B6F62',
                padding: '2px 8px',
                fontSize: 11,
                fontWeight: 600
              }}
            >
              <Volume2 size={12} />
              <span>Play</span>
            </button>
            <button
              type="button"
              aria-label="Stop voice reply"
              title="Stop speaking"
              onClick={() => onStopSpeaking?.()}
              disabled={!isSpeaking}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                border: isSpeaking ? '1px solid #9A4137' : '1px solid #E8E3DB',
                borderRadius: 6,
                background: isSpeaking ? '#FBF1EF' : '#FAF8F5',
                cursor: isSpeaking ? 'pointer' : 'not-allowed',
                color: isSpeaking ? '#9A4137' : '#A99F94',
                opacity: isSpeaking ? 1 : 0.65,
                padding: '2px 8px',
                fontSize: 11,
                fontWeight: 600
              }}
            >
              <Square size={10} fill="currentColor" />
              <span>Stop</span>
            </button>
            <button
              type="button"
              aria-label="Helpful"
              onClick={() => {
                onFeedback?.(m, 'up');
                setDownOpen(false);
                setFeedbackThanks(true);
              }}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                opacity: feedbackValue === 'up' ? 1 : 0.45,
                color: feedbackValue === 'up' ? '#2F7D4E' : '#7B6F62',
                padding: 2
              }}
            >
              <ThumbsUp size={12} />
            </button>
            <button
              type="button"
              aria-label="Not helpful"
              onClick={() => setDownOpen((v) => !v)}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                opacity: feedbackValue === 'down' || downOpen ? 1 : 0.45,
                color: feedbackValue === 'down' || downOpen ? '#B3403A' : '#7B6F62',
                padding: 2
              }}
            >
              <ThumbsDown size={12} />
            </button>
            {feedbackThanks && (
              <span style={{ fontSize: 11, color: '#2F7D4E' }}>
                Thanks for your feedback!
              </span>
            )}
          </div>

          {downOpen && (
            <form
              onSubmit={handleSubmitDown}
              style={{
                marginTop: 8,
                padding: 10,
                borderRadius: 10,
                background: 'var(--surface-alt, #f4f0e8)',
                border: '1px solid var(--border, #e8e3db)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {DOWN_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`j-chip-link ${downReason === r ? 'is-primary' : ''}`}
                    style={{ fontSize: 11, padding: '3px 9px' }}
                    onClick={() => setDownReason(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={downNote}
                onChange={(e) => setDownNote(e.target.value)}
                placeholder="Optional note (what went wrong?)..."
                maxLength={500}
                style={{
                  borderRadius: 7,
                  border: '1px solid var(--border, #dcd5cb)',
                  padding: '5px 8px',
                  fontSize: 11.5,
                  background: 'var(--surface, #fff)'
                }}
              />
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button type="button" className="j-btn-ghost" style={{ height: 28, fontSize: 11 }} onClick={() => setDownOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="j-btn-primary" style={{ height: 28, fontSize: 11 }}>
                  Send Feedback
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default JarvisMessageRenderer;
