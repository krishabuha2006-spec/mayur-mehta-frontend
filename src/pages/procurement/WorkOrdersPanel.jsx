import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Play,
  CheckCircle2,
  Ban,
  TrendingUp,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react';
import { rfqService } from '../../services/rfqService';
import { directoryService } from '../../services/directoryService';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Select } from '../../components/common/Select/Select';
import { Modal } from '../../components/common/Modal/Modal';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatCurrency } from '../../utils/formatCurrency';

const WO_STATUSES = ['ALL', 'ISSUED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

const WO_BADGE_MAP = {
  ISSUED: { label: 'Issued', variant: 'neutral' },
  DRAFT: { label: 'Draft', variant: 'neutral' },
  IN_PROGRESS: { label: 'In Progress', variant: 'warning' },
  COMPLETED: { label: 'Completed', variant: 'success' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' }
};

const getId = (obj) => obj?._id || obj?.id || '';

function formatPaiseOrRupees(obj, paiseKey, rupeeKey) {
  if (obj?.[paiseKey] !== undefined && obj?.[paiseKey] !== null) {
    return formatCurrency(Math.round(Number(obj[paiseKey]) / 100));
  }
  if (obj?.[rupeeKey] !== undefined && obj?.[rupeeKey] !== null) {
    return formatCurrency(Number(obj[rupeeKey]));
  }
  return '₹0';
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function WorkOrdersPanel({ projectId = null, projectsList = [], showToast }) {
  const [workOrders, setWorkOrders] = useState([]);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [partnerFilter, setPartnerFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create Direct Work Order modal (POST /work-orders)
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    projectId: projectId || '',
    partnerId: '',
    title: '',
    notes: '',
    lines: [{ name: '', unit: 'Sq.ft', quantity: 1, rateRupees: '' }]
  });

  // Inspector Modal (GET /work-orders/{id} + /updates + lifecycle actions)
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [selectedWo, setSelectedWo] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [progressForm, setProgressForm] = useState({ progressPercent: '', notes: '', milestone: '' });
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    if (projectId) setCreateForm((p) => ({ ...p, projectId }));
  }, [projectId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        limit: 100,
        ...(projectId ? { projectId } : {}),
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(partnerFilter ? { partnerId: partnerFilter } : {})
      };
      const [woRes, ptRes] = await Promise.allSettled([
        rfqService.getWorkOrders(params),
        directoryService.getPartners({ limit: 150 })
      ]);
      if (woRes.status === 'fulfilled') setWorkOrders(woRes.value?.items || []);
      if (ptRes.status === 'fulfilled') setPartners(Array.isArray(ptRes.value) ? ptRes.value : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load work orders'), 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId, statusFilter, partnerFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openInspector = async (woOrId) => {
    const id = typeof woOrId === 'string' ? woOrId : getId(woOrId);
    if (!id) return;
    setInspectorOpen(true);
    setInspectorLoading(true);
    try {
      const [detailRes, updRes] = await Promise.allSettled([
        rfqService.getWorkOrderById(id),
        rfqService.getWorkOrderUpdates(id)
      ]);
      const detail = detailRes.status === 'fulfilled' && detailRes.value ? detailRes.value : (typeof woOrId === 'object' ? woOrId : null);
      setSelectedWo(detail);
      setUpdates(updRes.status === 'fulfilled' ? updRes.value?.items || [] : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load Work Order details'), 'error');
    } finally {
      setInspectorLoading(false);
    }
  };

  const handleCreateWo = async (e) => {
    e.preventDefault();
    const targetPid = projectId || createForm.projectId;
    if (!targetPid || !createForm.partnerId || !createForm.title.trim()) {
      showToast('Project, Vendor Partner, and Title are required.', 'error');
      return;
    }
    setCreating(true);
    try {
      const cleanLines = createForm.lines
        .filter((l) => l.name.trim())
        .map((l) => {
          const ratePaise = Math.round(Number(l.rateRupees || 0) * 100);
          return {
            name: l.name.trim(),
            description: l.name.trim(),
            unit: l.unit || 'Nos',
            quantity: Number(l.quantity) || 1,
            unitRatePaise: ratePaise,
            ratePaise,
            unitRate: Number(l.rateRupees || 0)
          };
        });
      await rfqService.createWorkOrder({
        projectId: targetPid,
        partnerId: createForm.partnerId,
        title: createForm.title.trim(),
        notes: createForm.notes.trim() || undefined,
        lines: cleanLines,
        items: cleanLines
      });
      showToast('Direct Work Order created.');
      setCreateOpen(false);
      setCreateForm({
        projectId: projectId || '',
        partnerId: '',
        title: '',
        notes: '',
        lines: [{ name: '', unit: 'Sq.ft', quantity: 1, rateRupees: '' }]
      });
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create Work Order'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleTransition = async (actionType) => {
    if (!selectedWo) return;
    const id = getId(selectedWo);
    try {
      if (actionType === 'start') {
        await rfqService.startWorkOrder(id, {});
        showToast('Work Order marked IN_PROGRESS.');
      } else if (actionType === 'complete') {
        await rfqService.completeWorkOrder(id, {});
        showToast('Work Order marked COMPLETED.');
      } else if (actionType === 'cancel') {
        const reason = window.prompt('Cancellation reason:') || 'Cancelled by studio';
        await rfqService.cancelWorkOrder(id, { reason });
        showToast('Work Order cancelled.');
      }
      openInspector(id);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update Work Order status'), 'error');
    }
  };

  const handleRecordProgress = async (e) => {
    e.preventDefault();
    if (!selectedWo || progressForm.progressPercent === '') return;
    setSavingProgress(true);
    const id = getId(selectedWo);
    try {
      const summaryText = [progressForm.milestone.trim(), progressForm.notes.trim()].filter(Boolean).join(' — ');
      await rfqService.addWorkOrderUpdate(id, {
        progressPercent: Number(progressForm.progressPercent),
        ...(summaryText ? { summary: summaryText } : {})
      });
      showToast('Verified progress update recorded.');
      setProgressForm({ progressPercent: '', notes: '', milestone: '' });
      openInspector(id);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to record progress update'), 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleVerifyUpdate = async (updateId) => {
    if (!selectedWo) return;
    const id = getId(selectedWo);
    try {
      await rfqService.verifyWorkOrderUpdate(id, updateId, {});
      showToast('Vendor progress verified & project progress recomputed.');
      openInspector(id);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to verify update'), 'error');
    }
  };

  const handleRejectUpdate = async (updateId) => {
    if (!selectedWo) return;
    const id = getId(selectedWo);
    const reason = window.prompt('Rejection reason (inflated / inaccurate quantity):');
    if (reason === null) return;
    try {
      await rfqService.rejectWorkOrderUpdate(id, updateId, { reason: reason || 'Inaccurate milestone claim' });
      showToast('Vendor progress update rejected.');
      openInspector(id);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reject update'), 'error');
    }
  };

  const filtered = workOrders.filter((w) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return [w.workOrderNumber, w.code, w.title, w.partner?.name, w.partner?.companyName, w.partnerName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="rfq-toolbar">
        <div className="rfq-toolbar-top">
          <div className="rfq-search-box">
            <Search size={14} color="#7B6F62" />
            <input
              type="text"
              placeholder="Search Work Order code, title, contractor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {partners.length > 0 && (
              <div style={{ width: '190px' }}>
                <Select
                  size="sm"
                  value={partnerFilter}
                  onChange={(e) => setPartnerFilter(e.target.value)}
                  placeholder="All Vendors"
                  options={[
                    { value: '', label: 'All Vendors' },
                    ...partners.map((pt) => ({
                      value: getId(pt),
                      label: pt.companyName || pt.name
                    }))
                  ]}
                />
              </div>
            )}
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadData}>Refresh</Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
              Direct Work Order
            </Button>
          </div>
        </div>

        <div className="rfq-filter-chips">
          {WO_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className={`rfq-chip ${statusFilter === st ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'ALL' ? 'All Work Orders' : (WO_BADGE_MAP[st]?.label || st)}
            </button>
          ))}
        </div>
      </div>

      <div className="rfq-table-card">
        {loading ? (
          <div className="rfq-empty-state">Loading Work Orders...</div>
        ) : filtered.length === 0 ? (
          <div className="rfq-empty-state">
            <div style={{ fontWeight: 700, color: '#1E1A17' }}>No Work Orders found</div>
            <div style={{ fontSize: '12.5px' }}>Award an RFQ bid or click &ldquo;+ Direct Work Order&rdquo; to issue one.</div>
          </div>
        ) : (
          <div className="rfq-table-scroll">
            <table className="rfq-table">
              <thead>
                <tr>
                  <th>WO No.</th>
                  <th>Title</th>
                  <th>Vendor / Contractor</th>
                  <th>Contract Value</th>
                  <th>Earned Value</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Manage</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((wo) => {
                  const id = getId(wo);
                  const st = String(wo.status || 'ISSUED').toUpperCase();
                  const badge = WO_BADGE_MAP[st] || { label: st, variant: 'neutral' };
                  return (
                    <tr key={id}>
                      <td><span className="rfq-code-tag">{wo.workOrderNumber || wo.code || `WO-${id.slice(-4)}`}</span></td>
                      <td style={{ fontWeight: 600 }}>{wo.title || 'Work Order'}</td>
                      <td>{wo.partner?.companyName || wo.partner?.name || wo.partnerName || '—'}</td>
                      <td>{formatPaiseOrRupees(wo, 'totalAmountPaise', 'totalAmount')}</td>
                      <td>{formatPaiseOrRupees(wo, 'earnedValuePaise', 'earnedValue')}</td>
                      <td><strong>{Number(wo.progressPercent ?? wo.progress ?? 0).toFixed(0)}%</strong></td>
                      <td><Badge variant={badge.variant}>{badge.label}</Badge></td>
                      <td style={{ textAlign: 'right' }}>
                        <Button size="sm" variant="secondary" icon={Eye} onClick={() => openInspector(wo)}>
                          Details &amp; Progress
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Direct Work Order Modal */}
      <Modal isOpen={createOpen} onClose={() => !creating && setCreateOpen(false)} title="Create Direct Work Order" size="lg">
        <form onSubmit={handleCreateWo} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="rfq-form-grid">
            {!projectId && (
              <div className="rfq-input-group">
                <label>Project *</label>
                <select
                  className="rfq-select"
                  value={createForm.projectId}
                  onChange={(e) => setCreateForm((p) => ({ ...p, projectId: e.target.value }))}
                  required
                >
                  <option value="">Select project...</option>
                  {projectsList.map((p) => <option key={getId(p)} value={getId(p)}>{p.name || p.code}</option>)}
                </select>
              </div>
            )}
            <div className="rfq-input-group">
              <label>Vendor / Contractor Partner *</label>
              <select
                className="rfq-select"
                value={createForm.partnerId}
                onChange={(e) => setCreateForm((p) => ({ ...p, partnerId: e.target.value }))}
                required
              >
                <option value="">Select ACVC Partner...</option>
                {partners.map((pt) => (
                  <option key={getId(pt)} value={getId(pt)}>{pt.companyName || pt.name}</option>
                ))}
              </select>
            </div>
            <div className="rfq-input-group rfq-form-full">
              <label>Work Order Title *</label>
              <input
                className="rfq-input"
                placeholder="Enter work order title"
                value={createForm.title}
                onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="rfq-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '12.5px' }}>Work Order Lines</strong>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={Plus}
                onClick={() => setCreateForm((p) => ({ ...p, lines: [...p.lines, { name: '', unit: 'Sq.ft', quantity: 1, rateRupees: '' }] }))}
              >
                Add Line
              </Button>
            </div>
            {createForm.lines.map((ln, idx) => (
              <div key={idx} className="wo-line-grid">
                <input
                  className="rfq-input"
                  placeholder="Line description *"
                  value={ln.name}
                  onChange={(e) => setCreateForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                  }))}
                />
                <input
                  className="rfq-input"
                  placeholder="Unit"
                  value={ln.unit}
                  onChange={(e) => setCreateForm((p) => ({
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
                  onChange={(e) => setCreateForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x))
                  }))}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="rfq-input"
                  placeholder="Rate (₹)"
                  value={ln.rateRupees}
                  onChange={(e) => setCreateForm((p) => ({
                    ...p,
                    lines: p.lines.map((x, i) => (i === idx ? { ...x, rateRupees: e.target.value } : x))
                  }))}
                />
              </div>
            ))}
          </div>

          <div className="rfq-input-group">
            <label>Notes / Terms</label>
            <textarea
              className="rfq-textarea"
              rows={2}
              value={createForm.notes}
              onChange={(e) => setCreateForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Creating...' : 'Create Work Order'}</Button>
          </div>
        </form>
      </Modal>

      {/* Work Order Inspector Modal */}
      <Modal
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title={selectedWo ? `${selectedWo.workOrderNumber || selectedWo.code || 'WO'} · ${selectedWo.title || ''}` : 'Work Order Details'}
        size="xl"
      >
        {inspectorLoading && !selectedWo ? (
          <div className="rfq-empty-state">Loading Work Order...</div>
        ) : !selectedWo ? (
          <div className="rfq-empty-state">Work Order unavailable.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="rfq-box">
              <div className="rfq-meta-grid">
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>STATUS</div>
                  <div style={{ marginTop: '4px' }}>
                    <Badge variant={WO_BADGE_MAP[String(selectedWo.status).toUpperCase()]?.variant || 'neutral'}>
                      {selectedWo.status || 'ISSUED'}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>CONTRACT VALUE</div>
                  <div style={{ fontWeight: 700, marginTop: '4px' }}>{formatPaiseOrRupees(selectedWo, 'totalAmountPaise', 'totalAmount')}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>EARNED VALUE</div>
                  <div style={{ fontWeight: 700, color: '#18794E', marginTop: '4px' }}>{formatPaiseOrRupees(selectedWo, 'earnedValuePaise', 'earnedValue')}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62' }}>PROGRESS</div>
                  <div style={{ fontWeight: 700, marginTop: '4px' }}>{Number(selectedWo.progressPercent ?? selectedWo.progress ?? 0).toFixed(1)}%</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
                {String(selectedWo.status).toUpperCase() === 'ISSUED' && (
                  <Button size="sm" variant="primary" icon={Play} onClick={() => handleTransition('start')}>Start Execution</Button>
                )}
                {['ISSUED', 'IN_PROGRESS'].includes(String(selectedWo.status).toUpperCase()) && (
                  <>
                    <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => handleTransition('complete')}>Mark Completed</Button>
                    <Button size="sm" variant="secondary" icon={Ban} onClick={() => handleTransition('cancel')}>Cancel Work Order</Button>
                  </>
                )}
              </div>
            </div>

            {Array.isArray(selectedWo.lines) && selectedWo.lines.length > 0 && (
              <div className="rfq-table-card">
                <div className="rfq-table-scroll">
                  <table className="rfq-table">
                    <thead>
                      <tr>
                        <th>Line Item</th>
                        <th>Unit</th>
                        <th>Qty</th>
                        <th>Rate</th>
                        <th>Line Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedWo.lines.map((ln, idx) => (
                        <tr key={getId(ln) || idx}>
                          <td style={{ fontWeight: 600 }}>{ln.name || ln.description}</td>
                          <td>{ln.unit || 'Nos'}</td>
                          <td>{ln.quantity ?? 1}</td>
                          <td>{formatPaiseOrRupees(ln, 'unitRatePaise', 'unitRate')}</td>
                          <td>{formatPaiseOrRupees(ln, 'amountPaise', 'amount')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Record Progress Update directly */}
            <form onSubmit={handleRecordProgress} className="rfq-box">
              <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={15} /> Record Verified Milestone Progress Update
              </strong>
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1.5fr auto', gap: '8px', alignItems: 'center' }}>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  className="rfq-input"
                  placeholder="% Done *"
                  value={progressForm.progressPercent}
                  onChange={(e) => setProgressForm((p) => ({ ...p, progressPercent: e.target.value }))}
                  required
                />
                <input
                  className="rfq-input"
                  placeholder="Milestone name"
                  value={progressForm.milestone}
                  onChange={(e) => setProgressForm((p) => ({ ...p, milestone: e.target.value }))}
                />
                <input
                  className="rfq-input"
                  placeholder="Site inspection notes..."
                  value={progressForm.notes}
                  onChange={(e) => setProgressForm((p) => ({ ...p, notes: e.target.value }))}
                />
                <Button type="submit" size="sm" variant="primary" disabled={savingProgress}>
                  {savingProgress ? 'Saving...' : 'Post Update'}
                </Button>
              </div>
            </form>

            {/* Milestone Updates History with Verify/Reject */}
            <div className="rfq-box">
              <strong style={{ fontSize: '13px' }}>Progress Updates ({updates.length})</strong>
              {updates.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#7B6F62' }}>No milestone updates submitted yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {updates.map((upd, idx) => {
                    const uid = getId(upd);
                    const ust = String(upd.verificationStatus || upd.status || 'PENDING').toUpperCase();
                    return (
                      <div key={uid || idx} style={{ background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '8px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px' }}>
                            {upd.progressPercent ?? 0}% {upd.milestone ? `· ${upd.milestone}` : ''} · <Badge variant={ust === 'VERIFIED' ? 'success' : ust === 'REJECTED' ? 'danger' : 'warning'}>{ust}</Badge>
                          </div>
                          <div style={{ fontSize: '12px', color: '#6B5F53', marginTop: '2px' }}>
                            {upd.notes || 'Milestone log'} · {formatDate(upd.createdAt)}
                          </div>
                        </div>
                        {ust === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <Button size="sm" variant="primary" icon={ThumbsUp} onClick={() => handleVerifyUpdate(uid)}>Verify</Button>
                            <Button size="sm" variant="secondary" icon={ThumbsDown} onClick={() => handleRejectUpdate(uid)}>Reject</Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default WorkOrdersPanel;
