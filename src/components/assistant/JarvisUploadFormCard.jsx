import React, { useState } from 'react';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { jarvisService } from '../../services/jarvisService';
import { extractErrorMessage } from '../../utils/errorHandler';

/**
 * Drawing Upload Slot-Filling Card — per JARVIS_FRONTEND_COMPLETE_GUIDE.md Section 5.1.
 * Uploads multipart/form-data to POST /api/v1/projects/:projectId/drawings.
 */
export function JarvisUploadFormCard({ payload, onUploaded }) {
  const prefill = payload?.prefill || {};
  const [projectId, setProjectId] = useState(prefill.projectId || '');
  const [title, setTitle] = useState(prefill.title || '');
  const [drawingNo, setDrawingNo] = useState(prefill.drawingNo || '');
  const [kind, setKind] = useState(prefill.kind || 'SHEET');
  const [sheetSize, setSheetSize] = useState(prefill.sheetSize || 'A3');
  const [scale, setScale] = useState(prefill.scale || '');
  const [note, setNote] = useState(prefill.note || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const projects = Array.isArray(payload?.projectOptions) ? payload.projectOptions : [];
  const accept = (
    payload?.acceptedExtensions || ['.pdf', '.dwg', '.dxf', '.png', '.jpg', '.jpeg']
  ).join(',');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!projectId) return setError('Please select a project first.');
    if (!title.trim() || title.trim().length < 2) {
      return setError('Enter a drawing title (min 2 chars).');
    }
    if (!file) return setError('Please attach a drawing file.');

    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('kind', kind);
      if (drawingNo.trim()) fd.append('drawingNo', drawingNo.trim());
      if (sheetSize) fd.append('sheetSize', sheetSize);
      if (scale.trim()) fd.append('scale', scale.trim());
      if (note.trim()) fd.append('note', note.trim());
      fd.append(payload?.fileField || 'primary', file);

      const created = await jarvisService.uploadDrawing(projectId, fd);
      setDone(created);
      onUploaded?.(created);
    } catch (err) {
      setError(extractErrorMessage(err, 'Drawing upload failed.'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="j-preview-card">
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            color: '#145E36',
            fontWeight: 600,
            fontSize: 13
          }}
        >
          <CheckCircle2 size={16} />
          <span>Drawing &ldquo;{done?.title || title}&rdquo; uploaded successfully!</span>
        </div>
      </div>
    );
  }

  return (
    <form className="j-preview-card" onSubmit={handleSubmit}>
      <div className="j-preview-head">
        <strong>{payload?.title || 'Upload Drawing'}</strong>
      </div>

      <div className="j-preview-grid">
        <label className="j-field">
          <span>Project *</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
            <option value="">Select project...</option>
            {projects.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="j-field">
          <span>Drawing Title *</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Ground Floor Plan"
            required
          />
        </label>

        <label className="j-field">
          <span>Drawing No</span>
          <input
            type="text"
            value={drawingNo}
            onChange={(e) => setDrawingNo(e.target.value)}
            placeholder="e.g. A-101"
          />
        </label>

        <label className="j-field">
          <span>Kind *</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="SHEET">Sheet (PDF / DWG / Image)</option>
            <option value="MODEL_3D">3D Model</option>
          </select>
        </label>

        <label className="j-field">
          <span>Sheet Size</span>
          <select value={sheetSize} onChange={(e) => setSheetSize(e.target.value)}>
            {['A0', 'A1', 'A2', 'A3', 'A4', 'OTHER'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="j-field">
          <span>Scale</span>
          <input
            type="text"
            value={scale}
            onChange={(e) => setScale(e.target.value)}
            placeholder="1:100"
          />
        </label>
      </div>

      <label className="j-field" style={{ marginTop: 10 }}>
        <span>Note</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional revision note..."
        />
      </label>

      <label className="j-field" style={{ marginTop: 10 }}>
        <span>Primary Drawing File *</span>
        <input
          type="file"
          accept={accept}
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          required
        />
      </label>

      {error && (
        <div className="j-danger-note">
          <AlertCircle size={14} /> <span>{error}</span>
        </div>
      )}

      <div className="j-preview-actions">
        <button type="submit" className="j-btn-primary" disabled={busy}>
          <Upload size={13} /> <span>{busy ? 'Uploading...' : 'Upload Drawing'}</span>
        </button>
      </div>
    </form>
  );
}

export default JarvisUploadFormCard;
