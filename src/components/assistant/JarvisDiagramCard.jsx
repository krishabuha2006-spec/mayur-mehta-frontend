import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import mermaid from 'mermaid';
import { motion } from 'framer-motion';
import { Copy, Check, Download, Maximize2, X, Code2, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

let mermaidInitialized = false;

function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
    themeVariables: {
      primaryColor: '#EEF2FF',
      primaryTextColor: '#1E1B4B',
      primaryBorderColor: '#6366F1',
      lineColor: '#6366F1',
      secondaryColor: '#ECFDF5',
      secondaryBorderColor: '#10B981',
      tertiaryColor: '#FEF3C7',
      tertiaryBorderColor: '#F59E0B',
      edgeLabelBackground: '#FFFFFF',
      fontSize: '12.5px'
    }
  });
  mermaidInitialized = true;
}

/** Parse and mount Mermaid SVG strictly via DOMParser + importNode (zero innerHTML / dangerouslySetInnerHTML). */
function mountSafeSvg(container, svgMarkup) {
  if (!container) return false;
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(svgMarkup || ''), 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) return false;
  svgEl.querySelectorAll('script').forEach((n) => n.remove());
  svgEl.style.maxWidth = '100%';
  svgEl.style.height = 'auto';
  while (container.firstChild) container.removeChild(container.firstChild);
  container.appendChild(document.importNode(svgEl, true));
  return true;
}

/**
 * Graphical Workflow & ER Diagram Renderer — per JARVIS_MASTER_FRONTEND_PRD (1).md Section 9.2.
 * Strictly obeys AGENTS.md Rule #1 (zero dangerouslySetInnerHTML / innerHTML).
 */
export function JarvisDiagramCard({
  title,
  diagramKind = 'flowchart',
  description,
  mermaidCode,
  relatedLinks = [],
  onNavigateDone
}) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const zoomCanvasRef = useRef(null);
  const [svgMarkup, setSvgMarkup] = useState('');
  const [renderError, setRenderError] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const code = String(mermaidCode || '').trim();
    if (!code) return undefined;

    ensureMermaidInit();
    setRenderError('');
    setSvgMarkup('');

    mermaid
      .render(`j-mmd-${reactId}-${Date.now()}`, code)
      .then(({ svg }) => {
        if (!active) return;
        setSvgMarkup(svg);
      })
      .catch((err) => {
        if (active) setRenderError(err?.message || 'Could not render diagram syntax.');
      });

    return () => {
      active = false;
    };
  }, [mermaidCode, reactId]);

  useEffect(() => {
    if (!showCode && svgMarkup && canvasRef.current) {
      const ok = mountSafeSvg(canvasRef.current, svgMarkup);
      if (!ok) setRenderError('Could not parse rendered diagram.');
    }
  }, [showCode, svgMarkup]);

  useEffect(() => {
    if (zoomOpen && svgMarkup && zoomCanvasRef.current) {
      mountSafeSvg(zoomCanvasRef.current, svgMarkup);
    }
  }, [zoomOpen, svgMarkup]);

  useEffect(() => {
    if (!zoomOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen]);

  if (!mermaidCode) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(mermaidCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(title || 'jarvis-diagram').replace(/[^a-z0-9]+/gi, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="j-diagram-card"
      >
        <div className="j-diagram-head">
          <div>
            <span className="j-diagram-pill">{String(diagramKind).toUpperCase()} DIAGRAM</span>
            <h4>{title}</h4>
            {description && <p className="j-diagram-desc">{description}</p>}
          </div>
          <div className="j-diagram-tools">
            <button type="button" onClick={() => setShowCode((v) => !v)} title="Toggle Mermaid code">
              <Code2 size={13} />
            </button>
            <button type="button" onClick={handleCopy} title="Copy syntax">
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={!svgMarkup}
              title="Download SVG"
            >
              <Download size={13} />
            </button>
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              disabled={!svgMarkup}
              title="Fullscreen zoom"
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>

        {renderError ? (
          <div className="j-diagram-error">
            <p>{renderError}</p>
            <pre className="j-diagram-code">{mermaidCode}</pre>
          </div>
        ) : showCode ? (
          <pre className="j-diagram-code">{mermaidCode}</pre>
        ) : (
          <div ref={canvasRef} className="j-diagram-canvas" />
        )}

        {Array.isArray(relatedLinks) && relatedLinks.length > 0 && (
          <div className="j-diagram-links">
            {relatedLinks.map((lnk) => (
              <button
                key={lnk.to}
                type="button"
                className="j-chip-link"
                onClick={() => {
                  navigate(lnk.to);
                  onNavigateDone?.();
                }}
              >
                {lnk.label} <ExternalLink size={11} />
              </button>
            ))}
          </div>
        )}
      </motion.div>

      {zoomOpen &&
        createPortal(
          <div className="j-zoom-backdrop" role="dialog" aria-modal="true" aria-label={title || 'Diagram preview'} onClick={() => setZoomOpen(false)}>
            <div className="j-zoom-modal" onClick={(e) => e.stopPropagation()}>
              <div className="j-zoom-head">
                <strong>{title || 'Diagram'}</strong>
                <div className="j-zoom-head-actions">
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    disabled={!svgMarkup}
                    title="Download SVG"
                    aria-label="Download SVG"
                  >
                    <Download size={15} />
                  </button>
                  <button type="button" onClick={() => setZoomOpen(false)} aria-label="Close zoom">
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div ref={zoomCanvasRef} className="j-zoom-canvas" />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export default JarvisDiagramCard;
