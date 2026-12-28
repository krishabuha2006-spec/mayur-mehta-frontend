import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  UserPlus,
  LayoutGrid,
  CalendarClock,
  Globe,
  RefreshCw,
  Plus,
  Download,
  Upload,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  X,
  KeyRound,
  ShieldAlert
} from 'lucide-react';
import { leadService } from '../../services/leadService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function LeadsPage() {
  const [activeTab, setActiveTab] = useState('leads');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Core data
  const [stages, setStages] = useState([]);
  const [leads, setLeads] = useState([]);
  const [trashedLeads, setTrashedLeads] = useState([]);
  const [showTrash, setShowTrash] = useState(false);
  const [board, setBoard] = useState(null);
  const [summary, setSummary] = useState(null);
  const [funnel, setFunnel] = useState(null);
  const [todayPanel, setTodayPanel] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [todayFollowUps, setTodayFollowUps] = useState([]);
  const [intakeConfig, setIntakeConfig] = useState(null);

  // Selection & detail
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [leadDetail, setLeadDetail] = useState(null);
  const [activities, setActivities] = useState([]);
  const [selectedBulkIds, setSelectedBulkIds] = useState([]);

  // Forms
  const [newLead, setNewLead] = useState({ name: '', email: '', phone: '', source: 'WEBSITE', notes: '' });
  const [editName, setEditName] = useState('');
  const [targetStage, setTargetStage] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [activityNote, setActivityNote] = useState('');
  const [followUpForm, setFollowUpForm] = useState({ dueAt: '', note: '' });
  const [dupResult, setDupResult] = useState(null);
  const [intakeKeyOutput, setIntakeKeyOutput] = useState('');
  const [intakeEnabled, setIntakeEnabled] = useState(true);
  const [publicTest, setPublicTest] = useState({ keyId: '', name: '', email: '', phone: '' });
  const importRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [stg, lds, tr, sum, fnl, tdy, fu, tfu, brd, ink] = await Promise.all([
        leadService.getStages().catch(() => []),
        leadService.getLeads().catch(() => []),
        leadService.getTrash().catch(() => []),
        leadService.getSummary().catch(() => null),
        leadService.getFunnel().catch(() => null),
        leadService.getTodayPanel().catch(() => null),
        leadService.getFollowUps().catch(() => []),
        leadService.getTodayFollowUps().catch(() => []),
        leadService.getBoard().catch(() => null),
        leadService.getIntakeConfig().catch(() => null)
      ]);
      setStages(stg);
      setLeads(lds);
      setTrashedLeads(tr);
      setSummary(sum);
      setFunnel(fnl);
      setTodayPanel(tdy);
      setFollowUps(fu);
      setTodayFollowUps(tfu);
      setBoard(brd);
      setIntakeConfig(ink);
      if (ink && typeof ink.enabled === 'boolean') setIntakeEnabled(ink.enabled);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load leads workspace'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const loadLeadDetail = useCallback(async (id) => {
    if (!id) {
      setLeadDetail(null);
      setActivities([]);
      return;
    }
    try {
      const [det, acts] = await Promise.all([
        leadService.getLeadById(id),
        leadService.getLeadActivities(id).catch(() => [])
      ]);
      const l = det?.lead || det;
      setLeadDetail(l);
      setEditName(l?.name || l?.fullName || '');
      setTargetStage(l?.stage || l?.stageKey || '');
      setActivities(acts);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load lead detail'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedLeadId) loadLeadDetail(selectedLeadId);
  }, [selectedLeadId, loadLeadDetail]);

  // Handlers
  const handleCreateLead = async (e) => {
    e.preventDefault();
    if (!newLead.name.trim()) return;
    try {
      const created = await leadService.createLead({
        name: newLead.name.trim(),
        ...(newLead.email.trim() ? { email: newLead.email.trim() } : {}),
        ...(newLead.phone.trim() ? { phone: newLead.phone.trim() } : {}),
        source: newLead.source,
        ...(newLead.notes.trim() ? { notes: newLead.notes.trim() } : {})
      });
      setNewLead({ name: '', email: '', phone: '', source: 'WEBSITE', notes: '' });
      showToast('Lead created.');
      await loadWorkspaceData();
      const cid = getId(created?.lead || created);
      if (cid) setSelectedLeadId(cid);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create lead'), 'error');
    }
  };

  const handleCheckDuplicates = async () => {
    try {
      const res = await leadService.checkDuplicates({
        email: newLead.email.trim() || undefined,
        phone: newLead.phone.trim() || undefined
      });
      setDupResult(res);
      showToast('Duplicate check completed.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Duplicate check failed'), 'error');
    }
  };

  const handleLeadAction = async (id, action) => {
    try {
      if (action === 'update') await leadService.updateLead(id, { name: editName.trim() });
      if (action === 'delete') await leadService.deleteLead(id);
      if (action === 'restore') await leadService.restoreLead(id);
      if (action === 'anonymise') await leadService.anonymiseLead(id);
      if (action === 'assign' && ownerId.trim()) await leadService.assignLead(id, { ownerId: ownerId.trim() });
      if (action === 'stage' && targetStage) await leadService.moveLeadStage(id, { stage: targetStage });
      if (action === 'lost') await leadService.markLeadLost(id, { reason: 'Marked lost from Leads workspace' });
      if (action === 'reopen') await leadService.reopenLead(id, {});
      if (action === 'convert') await leadService.convertLead(id, { createProject: false });
      showToast(`Lead ${action} completed.`);
      if (action === 'delete' && selectedLeadId === id) setSelectedLeadId('');
      await Promise.all([loadWorkspaceData(), action !== 'delete' && id === selectedLeadId ? loadLeadDetail(id) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, `Lead ${action} failed`), 'error');
    }
  };

  const handleFollowUpAction = async (fid, action) => {
    try {
      if (action === 'done') await leadService.completeFollowUp(fid, {});
      if (action === 'skip') await leadService.skipFollowUp(fid, {});
      if (action === 'cancel') await leadService.cancelFollowUp(fid, {});
      if (action === 'update') await leadService.updateFollowUp(fid, { note: 'Updated follow-up' });
      showToast(`Follow-up ${action} completed.`);
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, `Follow-up ${action} failed`), 'error');
    }
  };

  const handleImportCsv = async (e, dryRun = true) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await leadService.importLeadsCsv(file, { dryRun });
      showToast(dryRun ? 'CSV dry-run completed.' : 'Leads imported.');
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'CSV import failed'), 'error');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const visibleLeads = showTrash ? trashedLeads : leads;

  return (
    <div className="sm-page">
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>Leads &amp; CRM Pipeline</h1>
          <p>Pipeline board, lead lifecycle, activities, follow-ups, CSV import/export &amp; website intake.</p>
        </div>
        <div className="sm-header-actions">
          <input ref={importRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={(e) => handleImportCsv(e, true)} />
          <button type="button" className="sm-btn" onClick={() => importRef.current?.click()}>
            <Upload size={14} /> Import CSV
          </button>
          <button type="button" className="sm-btn" onClick={() => leadService.exportLeadsCsv()}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className="sm-btn" onClick={loadWorkspaceData} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      {notice && (
        <div className={`sm-banner ${notice.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            {notice.text}
          </span>
          <button type="button" className="sm-btn is-sm" onClick={() => setNotice(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      <section className="sm-kpi-grid">
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Total Leads</div>
          <div className="sm-kpi-value">{summary?.total ?? leads.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Today Follow-Ups</div>
          <div className="sm-kpi-value">{todayFollowUps.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Stages</div>
          <div className="sm-kpi-value">{stages.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Converted</div>
          <div className="sm-kpi-value">{funnel?.converted ?? summary?.converted ?? 0}</div>
        </div>
      </section>

      <nav className="sm-tabs">
        {[
          { key: 'leads', label: 'Leads & Detail', icon: UserPlus },
          { key: 'board', label: 'Pipeline Board & Today', icon: LayoutGrid },
          { key: 'followups', label: 'Follow-Ups & Activities', icon: CalendarClock },
          { key: 'intake', label: 'Website Intake', icon: Globe }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              <Icon size={14} /> <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: LEADS & DETAIL */}
      {activeTab === 'leads' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>{showTrash ? 'Trashed Leads' : 'Leads'} ({visibleLeads.length})</h2>
              <div className="sm-actions">
                {!showTrash && selectedBulkIds.length > 0 && (
                  <button
                    type="button"
                    className="sm-btn is-sm"
                    onClick={() => {
                      if (!ownerId.trim()) { showToast('Enter Owner ID in Detail panel first.', 'error'); return; }
                      leadService.assignBulk({ leadIds: selectedBulkIds, ownerId: ownerId.trim() })
                        .then(() => { setSelectedBulkIds([]); showToast('Bulk assigned.'); loadWorkspaceData(); })
                        .catch((err) => showToast(extractErrorMessage(err), 'error'));
                    }}
                  >
                    Bulk Assign ({selectedBulkIds.length})
                  </button>
                )}
                <button type="button" className={`sm-btn is-sm ${showTrash ? 'is-primary' : ''}`} onClick={() => setShowTrash((v) => !v)}>
                  <Trash2 size={13} /> {showTrash ? 'Show Active' : `Trash (${trashedLeads.length})`}
                </button>
              </div>
            </div>

            {!showTrash && (
              <form onSubmit={handleCreateLead} className="sm-form-grid">
                <input className="sm-input" placeholder="Lead name *" value={newLead.name} onChange={(e) => setNewLead((s) => ({ ...s, name: e.target.value }))} />
                <input className="sm-input" placeholder="Email" value={newLead.email} onChange={(e) => setNewLead((s) => ({ ...s, email: e.target.value }))} />
                <input className="sm-input" placeholder="Phone" value={newLead.phone} onChange={(e) => setNewLead((s) => ({ ...s, phone: e.target.value }))} />
                <button type="button" className="sm-btn" onClick={handleCheckDuplicates}>Check Dup</button>
                <button type="submit" className="sm-btn is-primary"><Plus size={14} /> Add Lead</button>
              </form>
            )}
            {dupResult && (
              <div className="sm-row-card">
                <div className="sm-row-top">
                  <strong>Duplicate Check Result</strong>
                  <button type="button" className="sm-btn is-sm" onClick={() => setDupResult(null)}>Close</button>
                </div>
                <pre style={{ fontSize: 11, margin: 0, overflowX: 'auto' }}>{JSON.stringify(dupResult, null, 2)}</pre>
              </div>
            )}

            <div className="sm-list">
              {visibleLeads.length === 0 ? (
                <div className="sm-empty">{loading ? 'Loading leads…' : 'No leads found.'}</div>
              ) : visibleLeads.map((l) => {
                const lid = getId(l);
                const checked = selectedBulkIds.includes(lid);
                return (
                  <div
                    key={lid}
                    className={`sm-row-card ${lid === selectedLeadId ? 'is-selected' : ''}`}
                    style={{ cursor: showTrash ? 'default' : 'pointer' }}
                    onClick={() => !showTrash && setSelectedLeadId(lid)}
                  >
                    <div className="sm-row-top">
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                        {!showTrash && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setSelectedBulkIds((p) => p.includes(lid) ? p.filter((x) => x !== lid) : [...p, lid])}
                          />
                        )}
                        <span className="sm-row-title">{l.name || l.fullName || 'Lead'}</span>
                      </label>
                      <span className="sm-badge">{l.stage || l.status || 'NEW'}</span>
                    </div>
                    <div className="sm-row-meta">
                      {l.email && <span>{l.email}</span>}
                      {l.phone && <span>{l.phone}</span>}
                    </div>
                    <div className="sm-actions" onClick={(e) => e.stopPropagation()}>
                      {showTrash ? (
                        <button type="button" className="sm-btn is-success is-sm" onClick={() => handleLeadAction(lid, 'restore')}>
                          <RotateCcw size={12} /> Restore
                        </button>
                      ) : (
                        <>
                          <button type="button" className="sm-btn is-success is-sm" onClick={() => handleLeadAction(lid, 'convert')}>Convert</button>
                          <button type="button" className="sm-btn is-sm" onClick={() => handleLeadAction(lid, 'lost')}>Mark Lost</button>
                          <button type="button" className="sm-btn is-sm" onClick={() => handleLeadAction(lid, 'reopen')}>Reopen</button>
                          <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleLeadAction(lid, 'delete')}><Trash2 size={12} /></button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Lead Detail</h2>
            </div>
            {!leadDetail ? (
              <div className="sm-empty">Select a lead to update stage, assign owner, convert, or log activity.</div>
            ) : (
              <>
                <div className="sm-form-grid">
                  <input className="sm-input" value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <button type="button" className="sm-btn is-primary" onClick={() => handleLeadAction(selectedLeadId, 'update')}>Save Name</button>
                </div>
                <div className="sm-form-grid">
                  <select className="sm-select" value={targetStage} onChange={(e) => setTargetStage(e.target.value)}>
                    <option value="">Select Stage</option>
                    {stages.map((s, idx) => (
                      <option key={s.key || s.id || idx} value={s.key || s.name || s}>
                        {s.label || s.name || s.key || s}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="sm-btn" onClick={() => handleLeadAction(selectedLeadId, 'stage')}>Move Stage</button>
                </div>
                <div className="sm-form-grid">
                  <input className="sm-input" placeholder="Owner User ID" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} />
                  <button type="button" className="sm-btn" onClick={() => handleLeadAction(selectedLeadId, 'assign')}>Assign Owner</button>
                </div>
                <div className="sm-actions">
                  <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleLeadAction(selectedLeadId, 'anonymise')}>
                    <ShieldAlert size={12} /> Anonymise Lead
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: PIPELINE BOARD & TODAY */}
      {activeTab === 'board' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Pipeline Board</h2>
            </div>
            {stages.length === 0 ? (
              <div className="sm-empty">No pipeline stages loaded.</div>
            ) : (
              <div className="sm-list">
                {stages.map((st, idx) => {
                  const key = st.key || st.name || st;
                  const colItems = board?.columns?.[key]?.items || board?.[key] || [];
                  return (
                    <div key={key || idx} className="sm-row-card">
                      <div className="sm-row-top">
                        <strong>{st.label || st.name || key}</strong>
                        <button
                          type="button"
                          className="sm-btn is-sm"
                          onClick={() => leadService.getBoardColumn({ stage: key, page: 1 }).then(() => showToast(`Loaded column ${key}`)).catch(() => { })}
                        >
                          Load Page ({Array.isArray(colItems) ? colItems.length : 0})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Today Panel</h2>
            </div>
            <div className="sm-row-card">
              <strong>Overdue Follow-Ups:</strong> {todayPanel?.overdue?.length ?? 0}
            </div>
            <div className="sm-row-card">
              <strong>Today Follow-Ups:</strong> {todayPanel?.today?.length ?? todayFollowUps.length}
            </div>
            <div className="sm-row-card">
              <strong>Unassigned Leads:</strong> {todayPanel?.unassigned?.length ?? 0}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: FOLLOW-UPS & ACTIVITIES */}
      {activeTab === 'followups' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Follow-Ups ({followUps.length})</h2>
            </div>
            {selectedLeadId && (
              <form
                className="sm-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  leadService.scheduleFollowUp(selectedLeadId, {
                    dueAt: followUpForm.dueAt ? new Date(followUpForm.dueAt).toISOString() : new Date().toISOString(),
                    note: followUpForm.note.trim()
                  })
                    .then(() => { setFollowUpForm({ dueAt: '', note: '' }); showToast('Follow-up scheduled.'); loadWorkspaceData(); })
                    .catch((err) => showToast(extractErrorMessage(err), 'error'));
                }}
              >
                <input className="sm-input" type="datetime-local" value={followUpForm.dueAt} onChange={(e) => setFollowUpForm((s) => ({ ...s, dueAt: e.target.value }))} />
                <input className="sm-input" placeholder="Follow-up note" value={followUpForm.note} onChange={(e) => setFollowUpForm((s) => ({ ...s, note: e.target.value }))} />
                <button type="submit" className="sm-btn is-primary">Schedule</button>
              </form>
            )}
            <div className="sm-list">
              {followUps.length === 0 ? (
                <div className="sm-empty">No follow-ups found.</div>
              ) : followUps.map((f) => {
                const fid = getId(f);
                return (
                  <div key={fid} className="sm-row-card">
                    <div className="sm-row-top">
                      <span className="sm-row-title">{f.note || f.title || 'Follow-Up'}</span>
                      <span className="sm-badge">{f.status || 'PENDING'}</span>
                    </div>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => handleFollowUpAction(fid, 'done')}>Done</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleFollowUpAction(fid, 'skip')}>Skip</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleFollowUpAction(fid, 'update')}>Reschedule</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleFollowUpAction(fid, 'cancel')}>Cancel</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Lead Activities ({activities.length})</h2>
            </div>
            {selectedLeadId ? (
              <>
                <form
                  className="sm-form-grid"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!activityNote.trim()) return;
                    leadService.logLeadActivity(selectedLeadId, { type: 'NOTE', note: activityNote.trim() })
                      .then(() => { setActivityNote(''); showToast('Activity logged.'); loadLeadDetail(selectedLeadId); })
                      .catch((err) => showToast(extractErrorMessage(err), 'error'));
                  }}
                >
                  <input className="sm-input" placeholder="Log call / note / meeting..." value={activityNote} onChange={(e) => setActivityNote(e.target.value)} />
                  <button type="submit" className="sm-btn is-primary">Log</button>
                </form>
                <div className="sm-list">
                  {activities.map((act) => (
                    <div key={getId(act)} className="sm-row-card">
                      <div className="sm-row-top">
                        <span>{act.note || act.summary || act.type}</span>
                        <button
                          type="button"
                          className="sm-btn is-danger is-sm"
                          onClick={() => leadService.voidLeadActivity(selectedLeadId, getId(act), { reason: 'Voided' }).then(() => loadLeadDetail(selectedLeadId))}
                        >
                          Void
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="sm-empty">Select a lead first to view or log activities.</div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: WEBSITE INTAKE */}
      {activeTab === 'intake' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Website Intake Config</h2>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={intakeEnabled} onChange={(e) => setIntakeEnabled(e.target.checked)} />
              Enable Public Website Enquiry Intake
            </label>
            <div className="sm-actions">
              <button
                type="button"
                className="sm-btn is-primary"
                onClick={() => leadService.updateIntakeConfig({ enabled: intakeEnabled }).then(() => { showToast('Intake config saved.'); loadWorkspaceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                Save Config
              </button>
              <button
                type="button"
                className="sm-btn"
                onClick={() => leadService.generateIntakeKey().then((res) => { setIntakeKeyOutput(res?.key || res?.keyId || JSON.stringify(res)); showToast('New intake key generated.'); loadWorkspaceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                <KeyRound size={14} /> Generate / Rotate Key
              </button>
              <button
                type="button"
                className="sm-btn is-danger"
                onClick={() => leadService.revokeIntakeKey().then(() => { setIntakeKeyOutput(''); showToast('Intake key revoked.'); loadWorkspaceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                Revoke Key
              </button>
            </div>
            {(intakeKeyOutput || intakeConfig?.keyId) && (
              <div className="sm-row-card">
                <strong>Key / ID:</strong> {intakeKeyOutput || intakeConfig?.keyId}
              </div>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Test Public Enquiry</h2>
            </div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                if (!publicTest.keyId.trim() || !publicTest.name.trim()) return;
                leadService.submitPublicEnquiry(publicTest.keyId.trim(), {
                  name: publicTest.name.trim(),
                  email: publicTest.email.trim(),
                  phone: publicTest.phone.trim()
                })
                  .then(() => { showToast('Public enquiry submitted.'); loadWorkspaceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Intake Key ID *" value={publicTest.keyId} onChange={(e) => setPublicTest((s) => ({ ...s, keyId: e.target.value }))} />
              <input className="sm-input" placeholder="Name *" value={publicTest.name} onChange={(e) => setPublicTest((s) => ({ ...s, name: e.target.value }))} />
              <input className="sm-input" placeholder="Email" value={publicTest.email} onChange={(e) => setPublicTest((s) => ({ ...s, email: e.target.value }))} />
              <input className="sm-input" placeholder="Phone" value={publicTest.phone} onChange={(e) => setPublicTest((s) => ({ ...s, phone: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Submit Test</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default LeadsPage;
