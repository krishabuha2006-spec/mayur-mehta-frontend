import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  Eye,
  Send,
  RotateCcw
} from 'lucide-react';
import { rfqService } from '../../services/rfqService';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatCurrency } from '../../utils/formatCurrency';

const getId = (obj) => obj?._id || obj?.id || '';

function formatPaise(val) {
  if (val === undefined || val === null) return 'Masked / Hidden';
  return formatCurrency(Math.round(Number(val) / 100));
}

export function ClientQuotationsPanel({ projectId = null, projectsList = [], showToast }) {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(false);

  // Create Client Quotation Modal (POST /client-quotations)
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    projectId: projectId || '',
    title: '',
    notes: '',
    lines: [{ name: '', unit: 'Sq.ft', quantity: 1, internalCostRupees: '', markupPercent: 15 }]
  });

  // Detail Modal (GET /client-quotations/{id})
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState(null);

  useEffect(() => {
    if (projectId) setForm((p) => ({ ...p, projectId }));
  }, [projectId]);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rfqService.getClientQuotations({
        limit: 100,
        ...(projectId ? { projectId } : {})
      });
      setQuotations(res?.items || []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load client quotations'), 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId, showToast]);

  useEffect(() => {
    loadQuotations();
  }, [loadQuotations]);

  const openDetail = async (qOrId) => {
    const id = typeof qOrId === 'string' ? qOrId : getId(qOrId);
    if (!id) return;
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const fresh = await rfqService.getClientQuotationById(id);
      setSelectedQuote(fresh || qOrId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to fetch quotation details'), 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const targetPid = projectId || form.projectId;
    if (!targetPid || !form.title.trim()) {
      showToast('Project and Title are required.', 'error');
      return;
    }
    setCreating(true);
    try {
      const cleanLines = form.lines
        .filter((l) => l.name.trim())
        .map((l) => {
          const costPaise = Math.round(Number(l.internalCostRupees || 0) * 100);
          const markupBps = Math.round(Number(l.markupPercent || 0) * 100);
          return {
            name: l.name.trim(),
            description: l.name.trim(),
            unit: l.unit || 'Nos',
            quantity: Number(l.quantity) || 1,
            internalUnitCostPaise: costPaise,
            markupPercent: Number(l.markupPercent || 0),
            markupBps
          };
        });
      await rfqService.createClientQuotation({
        projectId: targetPid,
        title: form.title.trim(),
        notes: form.notes.trim() || undefined,
        lines: cleanLines,
        items: cleanLines
      });
      showToast('Client quotation created with exact paise markup calculation.');
      setCreateOpen(false);
      setForm({
        projectId: projectId || '',
        title: '',
        notes: '',
        lines: [{ name: '', unit: 'Sq.ft', quantity: 1, internalCostRupees: '', markupPercent: 15 }]
      });
      loadQuotations();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create client quotation'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitApproval = async (q) => {
    try {
      await rfqService.submitClientQuotationApproval(getId(q), {});
      showToast('Sanitized quotation snapshot submitted to M2.7 Client Approvals.');
      if (detailOpen) openDetail(getId(q));
      loadQuotations();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit for client approval'), 'error');
    }
  };

  const handleRevise = async (q) => {
    const notes = window.prompt('Revision notes / updated commercial scope:') || 'Updated client quotation revision';
    try {
      const rev = await rfqService.reviseClientQuotation(getId(q), { notes });
      showToast('New quotation revision created; prior revision superseded.');
      await loadQuotations();
      if (getId(rev)) openDetail(getId(rev));
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create quotation revision'), 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="rfq-toolbar">
        <div className="rfq-toolbar-top">
          <div>
            <strong style={{ fontSize: '14px', color: '#1E1A17' }}>Client Quotations (Markup &amp; Approval Ready)</strong>
            <div style={{ fontSize: '12px', color: '#7B6F62' }}>
              Internal vendor cost figures remain permission-masked for unauthorized staff and client snapshots.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadQuotations}>Refresh</Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>New Client Quotation</Button>
          </div>
        </div>
      </div>

      <div className="rfq-table-card">
        {loading ? (
          <div className="rfq-empty-state">Loading client quotations...</div>
        ) : quotations.length === 0 ? (
          <div className="rfq-empty-state">
            <div style={{ fontWeight: 700, color: '#1E1A17' }}>No client quotations created yet</div>
            <div style={{ fontSize: '12.5px' }}>Click &ldquo;+ New Client Quotation&rdquo; to build a marked-up client proposal.</div>
          </div>
        ) : (
          <div className="rfq-table-scroll">
            <table className="rfq-table">
              <thead>
                <tr>
                  <th>Quote No.</th>
                  <th>Rev</th>
                  <th>Title</th>
                  <th>Client Total</th>
                  <th>Internal Cost</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((q) => {
                  const id = getId(q);
                  return (
                    <tr key={id}>
                      <td><span className="rfq-code-tag">{q.quotationNumber || q.code || `CQ-${id.slice(-4)}`}</span></td>
                      <td><strong>R{q.revisionNumber ?? q.revision ?? 1}</strong></td>
                      <td style={{ fontWeight: 600 }}>{q.title || 'Client Quotation'}</td>
                      <td><strong>{formatPaise(q.clientTotalPaise ?? q.totalClientAmountPaise)}</strong></td>
                      <td style={{ color: '#7B6F62' }}>{formatPaise(q.internalTotalCostPaise)}</td>
                      <td><Badge variant={String(q.status).includes('APPROVED') ? 'success' : 'neutral'}>{q.status || 'DRAFT'}</Badge></td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="rfq-row-actions">
                          <Button size="sm" variant="secondary" icon={Eye} onClick={() => openDetail(q)}>View</Button>
                          <Button size="sm" variant="primary" icon={Send} onClick={() => handleSubmitApproval(q)}>Approval</Button>
                          <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => handleRevise(q)}>Revise</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Client Quotation Modal */}
      <Modal isOpen={createOpen} onClose={() => !creating && setCreateOpen(false)} title="Create Client Quotation" size="lg">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="rfq-form-grid">
            {!projectId && (
              <div className="rfq-input-group rfq-form-full">
                <label>Project *</label>
                <select
                  className="rfq-select"
                  value={form.projectId}
                  onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
                  required
                >
                  <option value="">Select project...</option>
                  {projectsList.map((p) => <option key={getId(p)} value={getId(p)}>{p.name || p.code}</option>)}
                </select>
              </div>
            )}
            <div className="rfq-input-group rfq-form-full">
              <label>Quotation Title *</label>
              <input
                className="rfq-input"
                placeholder="e.g. Phase 1 Interior Fitout Commercial Proposal"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="rfq-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '12.5px' }}>Quotation Lines &amp; Markups (Exact Integer Paise Math)</strong>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={Plus}
                onClick={() => setForm((p) => ({ ...p, lines: [...p.lines, { name: '', unit: 'Sq.ft', quantity: 1, internalCostRupees: '', markupPercent: 15 }] }))}
              >
                Add Line
              </Button>
            </div>
            {form.lines.map((ln, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.6fr 80px 75px 115px 95px', gap: '8px' }}>
                <input
                  className="rfq-input"
                  placeholder="Scope / Item *"
                  value={ln.name}
                  onChange={(e) => setForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                  }))}
                />
                <input
                  className="rfq-input"
                  placeholder="Unit"
                  value={ln.unit}
                  onChange={(e) => setForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x))
                  }))}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="rfq-input"
                  placeholder="Qty"
                  value={ln.quantity}
                  onChange={(e) => setForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x))
                  }))}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="rfq-input"
                  placeholder="Cost (₹)"
                  value={ln.internalCostRupees}
                  onChange={(e) => setForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, internalCostRupees: e.target.value } : x))
                  }))}
                />
                <input
                  type="number"
                  step="any"
                  className="rfq-input"
                  placeholder="Markup %"
                  value={ln.markupPercent}
                  onChange={(e) => setForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, markupPercent: e.target.value } : x))
                  }))}
                />
              </div>
            ))}
          </div>

          <div className="rfq-input-group">
            <label>Notes</label>
            <textarea
              className="rfq-textarea"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Creating...' : 'Save Client Quotation'}</Button>
          </div>
        </form>
      </Modal>

      {/* Client Quotation Detail Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={selectedQuote ? `${selectedQuote.quotationNumber || selectedQuote.code || 'Quotation'} · R${selectedQuote.revisionNumber ?? 1}` : 'Quotation Detail'}
        size="lg"
      >
        {detailLoading && !selectedQuote ? (
          <div className="rfq-empty-state">Loading client quotation...</div>
        ) : !selectedQuote ? (
          <div className="rfq-empty-state">Quotation details unavailable.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="rfq-box">
              <div className="rfq-meta-grid">
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>STATUS</div>
                  <div style={{ marginTop: '4px' }}><Badge variant="neutral">{selectedQuote.status || 'DRAFT'}</Badge></div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>CLIENT SELL TOTAL</div>
                  <div style={{ fontWeight: 700, marginTop: '4px' }}>{formatPaise(selectedQuote.clientTotalPaise ?? selectedQuote.totalClientAmountPaise)}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>INTERNAL COST</div>
                  <div style={{ fontWeight: 700, color: '#7B6F62', marginTop: '4px' }}>{formatPaise(selectedQuote.internalTotalCostPaise)}</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button size="sm" variant="primary" icon={Send} onClick={() => handleSubmitApproval(selectedQuote)}>Submit for Client Approval</Button>
                <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => handleRevise(selectedQuote)}>Create Revision</Button>
              </div>
            </div>

            {Array.isArray(selectedQuote.lines) && selectedQuote.lines.length > 0 && (
              <div className="rfq-table-card">
                <div className="rfq-table-scroll">
                  <table className="rfq-table">
                    <thead>
                      <tr>
                        <th>Line Item</th>
                        <th>Qty</th>
                        <th>Client Unit Price</th>
                        <th>Client Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedQuote.lines.map((ln, idx) => (
                        <tr key={getId(ln) || idx}>
                          <td style={{ fontWeight: 600 }}>{ln.name || ln.description}</td>
                          <td>{ln.quantity ?? 1} {ln.unit || ''}</td>
                          <td>{formatPaise(ln.clientUnitPricePaise)}</td>
                          <td><strong>{formatPaise(ln.clientAmountPaise)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default ClientQuotationsPanel;
