import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CalendarDays,
  Users,
  FileText,
  CheckSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  RotateCcw,
  Download,
  Share2,
  Send,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowUp,
  ArrowDown,
  Link2
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { meetingService } from '../../services/meetingService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function MeetingsPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [activeTab, setActiveTab] = useState('meetings');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Core data
  const [meetings, setMeetings] = useState([]);
  const [trashedMeetings, setTrashedMeetings] = useState([]);
  const [showTrash, setShowTrash] = useState(false);
  const [summary, setSummary] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [myCalendar, setMyCalendar] = useState([]);
  const [projectActions, setProjectActions] = useState([]);
  const [myActions, setMyActions] = useState([]);

  // Selected meeting detail
  const [selectedMeetingId, setSelectedMeetingId] = useState('');
  const [meetingDetail, setMeetingDetail] = useState(null);
  const [meetingEvents, setMeetingEvents] = useState([]);
  const [meetingRefs, setMeetingRefs] = useState(null);
  const [meetingChain, setMeetingChain] = useState(null);
  const [carryForward, setCarryForward] = useState([]);
  const [publishedMinutes, setPublishedMinutes] = useState(null);
  const [minutesVersions, setMinutesVersions] = useState([]);
  const [selectedVersionAcks, setSelectedVersionAcks] = useState(null);
  const [shareText, setShareText] = useState('');

  // Forms
  const [newMeeting, setNewMeeting] = useState({ title: '', scheduledAt: '', location: '' });
  const [editTitle, setEditTitle] = useState('');
  const [newParticipant, setNewParticipant] = useState({ name: '', email: '', role: 'PARTICIPANT' });
  const [newAgenda, setNewAgenda] = useState('');
  const [minutesDraft, setMinutesDraft] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [newDecision, setNewDecision] = useState('');
  const [newAction, setNewAction] = useState({ title: '', ownerName: '', dueDate: '' });
  const [driveFileId, setDriveFileId] = useState('');
  const [uploadFiles, setUploadFiles] = useState([]);
  const [objectionText, setObjectionText] = useState('');
  const fileRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(() => {
    let active = true;
    projectService.getProjects({ limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res?.items || res?.projects || res?.data || []);
        setProjects(list);
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, mineCal, mineAct] = await Promise.all([
        selectedProjectId
          ? meetingService.getProjectMeetings(selectedProjectId)
          : meetingService.getMeetings(),
        meetingService.getMyMeetingCalendar().catch(() => []),
        meetingService.getMyMeetingActions().catch(() => [])
      ]);
      setMeetings(list);
      setMyCalendar(mineCal);
      setMyActions(mineAct);

      if (selectedProjectId) {
        const [trash, sum, cal, acts] = await Promise.all([
          meetingService.getProjectTrashedMeetings(selectedProjectId).catch(() => []),
          meetingService.getProjectMeetingSummary(selectedProjectId).catch(() => null),
          meetingService.getProjectMeetingCalendar(selectedProjectId).catch(() => []),
          meetingService.getProjectMeetingActions(selectedProjectId).catch(() => [])
        ]);
        setTrashedMeetings(trash);
        setSummary(sum);
        setCalendarEvents(cal);
        setProjectActions(acts);
      } else {
        setTrashedMeetings([]);
        setSummary(null);
        setCalendarEvents([]);
        setProjectActions([]);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load meetings'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, showToast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const loadMeetingDetail = useCallback(async (mid) => {
    if (!mid) {
      setMeetingDetail(null);
      setMeetingEvents([]);
      setMeetingRefs(null);
      setMeetingChain(null);
      setCarryForward([]);
      setPublishedMinutes(null);
      setMinutesVersions([]);
      setSelectedVersionAcks(null);
      setShareText('');
      return;
    }
    try {
      const [detail, events, refs, chain, cf, mins, vers] = await Promise.all([
        meetingService.getMeetingById(mid),
        meetingService.getMeetingEvents(mid).catch(() => []),
        meetingService.getMeetingReferences(mid).catch(() => null),
        meetingService.getMeetingChain(mid).catch(() => null),
        meetingService.getCarryForwardActions(mid).catch(() => []),
        meetingService.getPublishedMinutes(mid).catch(() => null),
        meetingService.getMinutesVersions(mid).catch(() => [])
      ]);
      const m = detail?.meeting || detail;
      setMeetingDetail(m);
      setEditTitle(m?.title || m?.subject || '');
      setMinutesDraft(m?.minutesDraft?.text || m?.minutesDraft?.summary || mins?.text || mins?.summary || '');
      setMeetingEvents(events);
      setMeetingRefs(refs);
      setMeetingChain(chain);
      setCarryForward(cf);
      setPublishedMinutes(mins);
      setMinutesVersions(vers);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load meeting detail'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedMeetingId) loadMeetingDetail(selectedMeetingId);
  }, [selectedMeetingId, loadMeetingDetail]);

  // Handlers — Meetings Lifecycle
  const handleCreateMeeting = async (e, asPastLog = false) => {
    e.preventDefault();
    if (!selectedProjectId) {
      showToast('Select a project first.', 'error');
      return;
    }
    try {
      const payload = {
        title: newMeeting.title.trim() || 'Project Meeting',
        ...(newMeeting.scheduledAt ? { scheduledAt: new Date(newMeeting.scheduledAt).toISOString() } : {}),
        ...(newMeeting.location.trim() ? { location: newMeeting.location.trim() } : {})
      };
      const created = asPastLog
        ? await meetingService.logProjectMeeting(selectedProjectId, payload)
        : await meetingService.createProjectMeeting(selectedProjectId, payload);
      setNewMeeting({ title: '', scheduledAt: '', location: '' });
      showToast(asPastLog ? 'Past meeting logged as HELD.' : 'Meeting scheduled.');
      await loadWorkspaceData();
      const cid = getId(created?.meeting || created);
      if (cid) setSelectedMeetingId(cid);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create meeting'), 'error');
    }
  };

  const handleMeetingAction = async (mid, action) => {
    try {
      if (action === 'update') await meetingService.updateMeeting(mid, { title: editTitle.trim() });
      if (action === 'cancel') await meetingService.cancelMeeting(mid, { reason: 'Cancelled from Meetings page' });
      if (action === 'delete') await meetingService.deleteMeeting(mid);
      if (action === 'restore') await meetingService.restoreMeeting(mid);
      if (action === 'held') await meetingService.markMeetingHeld(mid, {});
      if (action === 'ics') { await meetingService.downloadMeetingIcs(mid); return; }
      if (action === 'share') {
        const res = await meetingService.getMeetingShareText(mid);
        setShareText(typeof res === 'string' ? res : (res?.text || JSON.stringify(res, null, 2)));
        return;
      }
      if (action === 'next') {
        await meetingService.scheduleNextMeeting(mid, { title: `${editTitle || 'Follow-up'} (Next)` });
      }
      showToast(`Meeting ${action} completed.`);
      if (action === 'delete' && selectedMeetingId === mid) setSelectedMeetingId('');
      await Promise.all([loadWorkspaceData(), action !== 'delete' && mid === selectedMeetingId ? loadMeetingDetail(mid) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to ${action} meeting`), 'error');
    }
  };

  // Handlers — Participants & Agenda
  const handleAddParticipant = async (e) => {
    e.preventDefault();
    if (!selectedMeetingId || !newParticipant.email.trim()) return;
    try {
      await meetingService.addParticipant(selectedMeetingId, {
        name: newParticipant.name.trim() || newParticipant.email.trim(),
        email: newParticipant.email.trim(),
        role: newParticipant.role
      });
      setNewParticipant({ name: '', email: '', role: 'PARTICIPANT' });
      showToast('Participant added.');
      await loadMeetingDetail(selectedMeetingId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add participant'), 'error');
    }
  };

  const handleAgendaAdd = async (e) => {
    e.preventDefault();
    if (!selectedMeetingId || !newAgenda.trim()) return;
    try {
      await meetingService.addAgendaItem(selectedMeetingId, { title: newAgenda.trim() });
      setNewAgenda('');
      showToast('Agenda item added.');
      await loadMeetingDetail(selectedMeetingId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add agenda item'), 'error');
    }
  };

  const handleAgendaMove = async (index, dir) => {
    const items = [...(meetingDetail?.agenda || meetingDetail?.agendaItems || [])];
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    const orderedIds = items.map(getId).filter(Boolean);
    try {
      await meetingService.reorderAgendaItems(selectedMeetingId, orderedIds);
      showToast('Agenda reordered.');
      await loadMeetingDetail(selectedMeetingId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reorder agenda'), 'error');
    }
  };

  // Handlers — Minutes & Decisions
  const handleMinutesAction = async (action, versionNo) => {
    if (!selectedMeetingId) return;
    try {
      if (action === 'draft') {
        await meetingService.updateMinutesDraft(selectedMeetingId, {
          text: minutesDraft,
          summary: minutesDraft,
          rev: meetingDetail?.minutesRev ?? meetingDetail?.rev ?? 0
        });
      }
      if (action === 'publish') await meetingService.publishMinutes(selectedMeetingId, { summary: minutesDraft });
      if (action === 'revise') await meetingService.reviseMinutes(selectedMeetingId, { summary: minutesDraft, changeNote: changeNote.trim() || 'Updated minutes' });
      if (action === 'export') { await meetingService.exportMinutesText(selectedMeetingId); return; }
      if (action === 'ack') await meetingService.acknowledgeMinutesVersion(selectedMeetingId, versionNo, {});
      if (action === 'objection') {
        await meetingService.recordMinutesObjection(selectedMeetingId, versionNo, { reason: objectionText.trim() || 'Objection raised' });
        setObjectionText('');
      }
      if (action === 'acks') {
        const res = await meetingService.getMinutesVersionAcks(selectedMeetingId, versionNo);
        setSelectedVersionAcks(res);
        return;
      }
      if (action === 'versionDetail') {
        const res = await meetingService.getMinutesVersionDetail(selectedMeetingId, versionNo);
        setMinutesDraft(res?.summary || res?.text || JSON.stringify(res, null, 2));
        return;
      }
      if (action === 'clientPublish') await meetingService.publishClientCopy(selectedMeetingId, {});
      if (action === 'clientUnpublish') await meetingService.unpublishClientCopy(selectedMeetingId);
      showToast(`Minutes ${action} completed.`);
      await loadMeetingDetail(selectedMeetingId);
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to ${action} minutes`), 'error');
    }
  };

  // Handlers — Actions
  const handleActionLifecycle = async (actionId, op) => {
    try {
      if (op === 'done') await meetingService.markActionDone(actionId, {});
      if (op === 'reopen') await meetingService.reopenAction(actionId, {});
      if (op === 'cancel') await meetingService.cancelAction(actionId, {});
      if (op === 'delete') await meetingService.deleteActionPoint(actionId);
      if (op === 'task') await meetingService.createTaskFromAction(actionId, {});
      if (op === 'unlink') await meetingService.unlinkTaskFromAction(actionId);
      if (op === 'update') await meetingService.updateActionPoint(actionId, { notes: 'Amended from Meetings page' });
      showToast(`Action ${op} completed.`);
      await Promise.all([loadWorkspaceData(), selectedMeetingId ? loadMeetingDetail(selectedMeetingId) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, `Action ${op} failed`), 'error');
    }
  };

  const visibleMeetings = showTrash ? trashedMeetings : meetings;
  const participants = meetingDetail?.participants || [];
  const agendaItems = meetingDetail?.agenda || meetingDetail?.agendaItems || [];
  const decisions = meetingDetail?.decisions || [];
  const attachments = meetingDetail?.attachments || [];

  return (
    <div className="sm-page">
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>Meetings (AOM / MOM)</h1>
          <p>Schedule meetings, manage agenda, minutes versions, decisions, actions &amp; client copies.</p>
        </div>
        <div className="sm-header-actions">
          <select
            className="sm-select"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setSelectedMeetingId('');
            }}
          >
            <option value="">All Accessible Projects</option>
            {projects.map((p) => (
              <option key={getId(p)} value={getId(p)}>
                {p.name || p.title || p.code || getId(p)}
              </option>
            ))}
          </select>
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
          <div className="sm-kpi-label">Meetings</div>
          <div className="sm-kpi-value">{summary?.totalMeetings ?? summary?.total ?? meetings.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">My Open Actions</div>
          <div className="sm-kpi-value">{myActions.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Project Actions</div>
          <div className="sm-kpi-value">{projectActions.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Calendar Events</div>
          <div className="sm-kpi-value">{selectedProjectId ? calendarEvents.length : myCalendar.length}</div>
        </div>
      </section>

      <nav className="sm-tabs">
        {[
          { key: 'meetings', label: 'Meetings & Lifecycle', icon: CalendarDays },
          { key: 'participants', label: 'Participants & Agenda', icon: Users },
          { key: 'minutes', label: 'Minutes & Decisions', icon: FileText },
          { key: 'actions', label: 'Action Points', icon: CheckSquare },
          { key: 'attachments', label: 'Attachments & Calendar', icon: Paperclip }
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

      {/* TAB 1: MEETINGS & LIFECYCLE */}
      {activeTab === 'meetings' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>{showTrash ? 'Trashed Meetings' : 'Meetings'} ({visibleMeetings.length})</h2>
              {selectedProjectId && (
                <button
                  type="button"
                  className={`sm-btn is-sm ${showTrash ? 'is-primary' : ''}`}
                  onClick={() => setShowTrash((v) => !v)}
                >
                  <Trash2 size={13} /> {showTrash ? 'Show Active' : `Trash (${trashedMeetings.length})`}
                </button>
              )}
            </div>

            {!showTrash && selectedProjectId && (
              <form onSubmit={(e) => handleCreateMeeting(e, false)} className="sm-form-grid">
                <input
                  className="sm-input"
                  placeholder="Meeting title"
                  value={newMeeting.title}
                  onChange={(e) => setNewMeeting((s) => ({ ...s, title: e.target.value }))}
                />
                <input
                  className="sm-input"
                  type="datetime-local"
                  value={newMeeting.scheduledAt}
                  onChange={(e) => setNewMeeting((s) => ({ ...s, scheduledAt: e.target.value }))}
                />
                <button type="submit" className="sm-btn is-primary">
                  <Plus size={14} /> Schedule
                </button>
                <button type="button" className="sm-btn" onClick={(e) => handleCreateMeeting(e, true)}>
                  Log Past (HELD)
                </button>
              </form>
            )}

            <div className="sm-list">
              {visibleMeetings.length === 0 ? (
                <div className="sm-empty">{loading ? 'Loading meetings…' : 'No meetings found.'}</div>
              ) : (
                visibleMeetings.map((m) => {
                  const mid = getId(m);
                  return (
                    <div
                      key={mid}
                      className={`sm-row-card ${mid === selectedMeetingId ? 'is-selected' : ''}`}
                      style={{ cursor: showTrash ? 'default' : 'pointer' }}
                      onClick={() => !showTrash && setSelectedMeetingId(mid)}
                    >
                      <div className="sm-row-top">
                        <span className="sm-row-title">{m.title || m.subject || 'Meeting'}</span>
                        <span className={`sm-badge ${m.status === 'CANCELLED' ? 'is-red' : 'is-green'}`}>
                          {m.status || 'SCHEDULED'}
                        </span>
                      </div>
                      <div className="sm-row-meta">
                        {m.scheduledAt && <span>{new Date(m.scheduledAt).toLocaleString()}</span>}
                        {m.location && <span>{m.location}</span>}
                      </div>
                      <div className="sm-actions" onClick={(e) => e.stopPropagation()}>
                        {showTrash ? (
                          <button type="button" className="sm-btn is-success is-sm" onClick={() => handleMeetingAction(mid, 'restore')}>
                            <RotateCcw size={13} /> Restore
                          </button>
                        ) : (
                          <>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMeetingAction(mid, 'held')}>
                              Mark HELD
                            </button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMeetingAction(mid, 'ics')}>
                              <Download size={12} /> .ics
                            </button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMeetingAction(mid, 'share')}>
                              <Share2 size={12} /> Share
                            </button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMeetingAction(mid, 'cancel')}>
                              Cancel
                            </button>
                            <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleMeetingAction(mid, 'delete')}>
                              <Trash2 size={12} /> Trash
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Meeting Detail</h2>
              {meetingDetail && (
                <button type="button" className="sm-btn is-sm" onClick={() => handleMeetingAction(selectedMeetingId, 'next')}>
                  <Plus size={12} /> Follow-Up
                </button>
              )}
            </div>
            {!meetingDetail ? (
              <div className="sm-empty">Select a meeting to view details, chain, references &amp; audit events.</div>
            ) : (
              <>
                <div className="sm-form-grid">
                  <input className="sm-input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                  <button type="button" className="sm-btn is-primary" onClick={() => handleMeetingAction(selectedMeetingId, 'update')}>
                    Update Meeting
                  </button>
                </div>
                {shareText && (
                  <textarea className="sm-textarea" readOnly value={shareText} />
                )}
                <div className="sm-row-meta">
                  <span>GFC Refs: {meetingRefs?.drawings?.length ?? 0}</span>
                  <span>Site Visits: {meetingRefs?.siteVisits?.length ?? 0}</span>
                  <span>Chain Links: {(meetingChain?.previous ? 1 : 0) + (meetingChain?.next ? 1 : 0)}</span>
                </div>
                <div>
                  <h3 style={{ fontSize: 13, margin: '8px 0' }}>Audit Events ({meetingEvents.length})</h3>
                  {meetingEvents.slice(0, 6).map((ev, i) => (
                    <div key={getId(ev) || i} className="sm-row-meta">
                      <strong>{ev.type || ev.action || 'EVENT'}</strong>
                      <span>{ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ''}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: PARTICIPANTS & AGENDA */}
      {activeTab === 'participants' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Participants ({participants.length})</h2>
              {selectedMeetingId && (
                <div className="sm-actions">
                  <button type="button" className="sm-btn is-success is-sm" onClick={() => meetingService.updateRsvp(selectedMeetingId, { status: 'ACCEPTED' }).then(() => { showToast('RSVP Accepted'); loadMeetingDetail(selectedMeetingId); })}>
                    RSVP Accept
                  </button>
                  <button type="button" className="sm-btn is-sm" onClick={() => meetingService.updateAttendance(selectedMeetingId, { updates: [] }).then(() => { showToast('Attendance updated'); loadMeetingDetail(selectedMeetingId); })}>
                    Attendance
                  </button>
                </div>
              )}
            </div>
            {selectedMeetingId && (
              <form onSubmit={handleAddParticipant} className="sm-form-grid">
                <input className="sm-input" placeholder="Name" value={newParticipant.name} onChange={(e) => setNewParticipant((s) => ({ ...s, name: e.target.value }))} />
                <input className="sm-input" placeholder="Email" value={newParticipant.email} onChange={(e) => setNewParticipant((s) => ({ ...s, email: e.target.value }))} />
                <button type="submit" className="sm-btn is-primary">Add</button>
              </form>
            )}
            <div className="sm-list">
              {participants.length === 0 ? (
                <div className="sm-empty">Select a meeting to manage participants.</div>
              ) : participants.map((p) => (
                <div key={getId(p)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span className="sm-row-title">{p.name || p.email}</span>
                    <button
                      type="button"
                      className="sm-btn is-danger is-sm"
                      onClick={() => meetingService.removeParticipant(selectedMeetingId, getId(p)).then(() => { showToast('Participant removed'); loadMeetingDetail(selectedMeetingId); })}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Agenda ({agendaItems.length})</h2>
              {selectedMeetingId && (
                <button
                  type="button"
                  className="sm-btn is-sm"
                  onClick={() => meetingService.sendAgenda(selectedMeetingId, {}).then(() => showToast('Agenda sent to participants'))}
                >
                  <Send size={12} /> Send Agenda
                </button>
              )}
            </div>
            {selectedMeetingId && (
              <form onSubmit={handleAgendaAdd} className="sm-form-grid">
                <input className="sm-input" placeholder="Agenda item title" value={newAgenda} onChange={(e) => setNewAgenda(e.target.value)} />
                <button type="submit" className="sm-btn is-primary">Add Item</button>
              </form>
            )}
            <div className="sm-list">
              {agendaItems.length === 0 ? (
                <div className="sm-empty">No agenda items yet.</div>
              ) : agendaItems.map((it, idx) => (
                <div key={getId(it)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span className="sm-row-title">{it.title}</span>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => handleAgendaMove(idx, -1)}><ArrowUp size={12} /></button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleAgendaMove(idx, 1)}><ArrowDown size={12} /></button>
                      <button type="button" className="sm-btn is-sm" onClick={() => meetingService.updateAgendaItem(selectedMeetingId, getId(it), { title: `${it.title}` }).then(() => { showToast('Updated'); loadMeetingDetail(selectedMeetingId); })}>Edit</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => meetingService.deleteAgendaItem(selectedMeetingId, getId(it)).then(() => { showToast('Deleted'); loadMeetingDetail(selectedMeetingId); })}><Trash2 size={12} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: MINUTES & DECISIONS */}
      {activeTab === 'minutes' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Minutes (MOM)</h2>
              {selectedMeetingId && (
                <button type="button" className="sm-btn is-sm" onClick={() => handleMinutesAction('export')}>
                  <Download size={12} /> Export .txt
                </button>
              )}
            </div>
            {!selectedMeetingId ? (
              <div className="sm-empty">Select a meeting first.</div>
            ) : (
              <>
                <textarea className="sm-textarea" value={minutesDraft} onChange={(e) => setMinutesDraft(e.target.value)} placeholder="Write meeting minutes draft..." />
                <input className="sm-input" value={changeNote} onChange={(e) => setChangeNote(e.target.value)} placeholder="Revision change note (optional)" />
                <div className="sm-actions">
                  <button type="button" className="sm-btn" onClick={() => handleMinutesAction('draft')}>Save Draft</button>
                  <button type="button" className="sm-btn is-primary" onClick={() => handleMinutesAction('publish')}>Publish v1</button>
                  <button type="button" className="sm-btn" onClick={() => handleMinutesAction('revise')}>Revise</button>
                  <button type="button" className="sm-btn is-success" onClick={() => handleMinutesAction('clientPublish')}>Publish Client Copy</button>
                  <button type="button" className="sm-btn" onClick={() => handleMinutesAction('clientUnpublish')}>Unpublish Client Copy</button>
                </div>
                {publishedMinutes && (
                  <div className="sm-row-card">
                    <strong>Published Minutes:</strong>
                    <span className="sm-badge is-green">v{publishedMinutes.versionNo || 1}</span>
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: 13, margin: '8px 0' }}>Versions ({minutesVersions.length})</h3>
                  {minutesVersions.map((ver) => {
                    const vn = ver.versionNo || ver.version || 1;
                    return (
                      <div key={vn} className="sm-row-card" style={{ marginBottom: 6 }}>
                        <div className="sm-row-top">
                          <strong>Version {vn}</strong>
                          <div className="sm-actions">
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMinutesAction('versionDetail', vn)}>View</button>
                            <button type="button" className="sm-btn is-success is-sm" onClick={() => handleMinutesAction('ack', vn)}>Ack</button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleMinutesAction('acks', vn)}>Acks</button>
                            <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleMinutesAction('objection', vn)}>Objection</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <input className="sm-input" placeholder="Objection reason (if raising objection)" value={objectionText} onChange={(e) => setObjectionText(e.target.value)} style={{ marginTop: 6 }} />
                  {selectedVersionAcks && (
                    <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>
                      {JSON.stringify(selectedVersionAcks, null, 2)}
                    </pre>
                  )}
                </div>
              </>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Decisions ({decisions.length})</h2>
            </div>
            {selectedMeetingId && (
              <form
                className="sm-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newDecision.trim()) return;
                  meetingService.addDecision(selectedMeetingId, { text: newDecision.trim(), title: newDecision.trim() })
                    .then(() => { setNewDecision(''); showToast('Decision recorded.'); loadMeetingDetail(selectedMeetingId); })
                    .catch((err) => showToast(extractErrorMessage(err), 'error'));
                }}
              >
                <input className="sm-input" placeholder="Record numbered decision" value={newDecision} onChange={(e) => setNewDecision(e.target.value)} />
                <button type="submit" className="sm-btn is-primary">Add</button>
              </form>
            )}
            <div className="sm-list">
              {decisions.length === 0 ? (
                <div className="sm-empty">No decisions recorded yet.</div>
              ) : decisions.map((d) => (
                <div key={getId(d)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{d.title || d.text}</span>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => meetingService.updateDecision(selectedMeetingId, getId(d), { text: d.text || d.title }).then(() => loadMeetingDetail(selectedMeetingId))}>Update</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => meetingService.deleteDecision(selectedMeetingId, getId(d)).then(() => loadMeetingDetail(selectedMeetingId))}><Trash2 size={12} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: ACTION POINTS */}
      {activeTab === 'actions' && (
        <section className="sm-card">
          <div className="sm-card-head">
            <h2>Action Points</h2>
            <div className="sm-actions">
              {selectedProjectId && (
                <button type="button" className="sm-btn is-sm" onClick={() => meetingService.exportProjectMeetingActions(selectedProjectId)}>
                  <Download size={12} /> Export CSV
                </button>
              )}
              {selectedMeetingId && (
                <>
                  <button type="button" className="sm-btn is-primary is-sm" onClick={() => meetingService.bulkCreateTasksFromActions(selectedMeetingId, {}).then(() => { showToast('Tasks created from open actions.'); loadWorkspaceData(); })}>
                    Bulk Create Tasks
                  </button>
                  <button type="button" className="sm-btn is-sm" onClick={() => meetingService.reviewCarryForwardActions(selectedMeetingId, {}).then(() => { showToast('Carry-forward reviewed.'); loadMeetingDetail(selectedMeetingId); })}>
                    Review Carry-Forward ({carryForward.length})
                  </button>
                </>
              )}
            </div>
          </div>

          {selectedMeetingId && (
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAction.title.trim()) return;
                meetingService.createActionPoint(selectedMeetingId, {
                  title: newAction.title.trim(),
                  ...(newAction.dueDate ? { dueDate: newAction.dueDate } : {})
                })
                  .then(() => { setNewAction({ title: '', ownerName: '', dueDate: '' }); showToast('Action created.'); loadWorkspaceData(); loadMeetingDetail(selectedMeetingId); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Action point title" value={newAction.title} onChange={(e) => setNewAction((s) => ({ ...s, title: e.target.value }))} />
              <input className="sm-input" type="date" value={newAction.dueDate} onChange={(e) => setNewAction((s) => ({ ...s, dueDate: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Add Action</button>
            </form>
          )}

          <div className="sm-list">
            {(selectedProjectId ? projectActions : myActions).length === 0 ? (
              <div className="sm-empty">No open action points found.</div>
            ) : (selectedProjectId ? projectActions : myActions).map((a) => {
              const aid = getId(a);
              return (
                <div key={aid} className="sm-row-card">
                  <div className="sm-row-top">
                    <span className="sm-row-title">{a.title || a.text}</span>
                    <span className="sm-badge">{a.status || 'OPEN'}</span>
                  </div>
                  <div className="sm-actions">
                    <button type="button" className="sm-btn is-success is-sm" onClick={() => handleActionLifecycle(aid, 'done')}>Done</button>
                    <button type="button" className="sm-btn is-sm" onClick={() => handleActionLifecycle(aid, 'reopen')}>Reopen</button>
                    <button type="button" className="sm-btn is-sm" onClick={() => handleActionLifecycle(aid, 'task')}>Create Task</button>
                    <button type="button" className="sm-btn is-sm" onClick={() => handleActionLifecycle(aid, 'unlink')}>Unlink Task</button>
                    <button type="button" className="sm-btn is-sm" onClick={() => handleActionLifecycle(aid, 'update')}>Amend</button>
                    <button type="button" className="sm-btn is-sm" onClick={() => handleActionLifecycle(aid, 'cancel')}>Cancel</button>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleActionLifecycle(aid, 'delete')}><Trash2 size={12} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 5: ATTACHMENTS & CALENDAR */}
      {activeTab === 'attachments' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Attachments ({attachments.length})</h2>
            </div>
            {selectedMeetingId ? (
              <>
                <div className="sm-actions">
                  <input ref={fileRef} type="file" multiple onChange={(e) => setUploadFiles(Array.from(e.target.files || []))} />
                  <button
                    type="button"
                    className="sm-btn is-primary is-sm"
                    onClick={() => {
                      if (!uploadFiles.length) return;
                      meetingService.uploadAttachments(selectedMeetingId, uploadFiles)
                        .then(() => { setUploadFiles([]); if (fileRef.current) fileRef.current.value = ''; showToast('Attachments uploaded.'); loadMeetingDetail(selectedMeetingId); })
                        .catch((err) => showToast(extractErrorMessage(err), 'error'));
                    }}
                  >
                    Upload
                  </button>
                </div>
                <div className="sm-form-grid">
                  <input className="sm-input" placeholder="Existing Drive File ID" value={driveFileId} onChange={(e) => setDriveFileId(e.target.value)} />
                  <button
                    type="button"
                    className="sm-btn"
                    onClick={() => {
                      if (!driveFileId.trim()) return;
                      meetingService.linkDriveAttachment(selectedMeetingId, { fileId: driveFileId.trim() })
                        .then(() => { setDriveFileId(''); showToast('Drive file linked.'); loadMeetingDetail(selectedMeetingId); })
                        .catch((err) => showToast(extractErrorMessage(err), 'error'));
                    }}
                  >
                    <Link2 size={13} /> Link Drive File
                  </button>
                </div>
                <div className="sm-list">
                  {attachments.map((att) => (
                    <div key={getId(att)} className="sm-row-card">
                      <div className="sm-row-top">
                        <span>{att.name || att.originalName || getId(att)}</span>
                        <button
                          type="button"
                          className="sm-btn is-danger is-sm"
                          onClick={() => meetingService.unlinkAttachment(selectedMeetingId, att.fileId || getId(att)).then(() => { showToast('Unlinked'); loadMeetingDetail(selectedMeetingId); })}
                        >
                          Unlink
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="sm-empty">Select a meeting first to manage attachments.</div>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Meeting Calendar</h2>
            </div>
            <div className="sm-row-card">
              <strong>My Upcoming Events:</strong>
              <span>{myCalendar.length}</span>
            </div>
            {selectedProjectId && (
              <div className="sm-row-card">
                <strong>Project Calendar Events:</strong>
                <span>{calendarEvents.length}</span>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default MeetingsPage;
