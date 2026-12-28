import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MapPin,
  Calendar,
  Camera,
  ClipboardList,
  Clock,
  Plus,
  RefreshCw,
  LogIn,
  LogOut,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Download,
  Share2,
  Lock,
  Send,
  FileText,
  Users,
  X,
  Eye
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { siteManagementService } from '../../services/siteManagementService';
import { extractErrorMessage } from '../../utils/errorHandler';
import './SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function SiteManagementPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [activeTab, setActiveTab] = useState('visits');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null); // { type: 'success'|'error', text }

  // Core data
  const [visits, setVisits] = useState([]);
  const [trashedVisits, setTrashedVisits] = useState([]);
  const [showTrash, setShowTrash] = useState(false);
  const [openCheckIn, setOpenCheckIn] = useState(null);
  const [onSitePeople, setOnSitePeople] = useState([]);
  const [summary, setSummary] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [observations, setObservations] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [attendance, setAttendance] = useState(null);
  const [myAttendance, setMyAttendance] = useState(null);

  // Selected visit detail
  const [selectedVisitId, setSelectedVisitId] = useState('');
  const [visitDetail, setVisitDetail] = useState(null);
  const [visitCheckIns, setVisitCheckIns] = useState([]);
  const [visitEvents, setVisitEvents] = useState([]);
  const [visitReferences, setVisitReferences] = useState(null);
  const [visitReport, setVisitReport] = useState(null);

  // Forms
  const [newVisit, setNewVisit] = useState({ title: '', scheduledAt: '', notes: '' });
  const [editVisitTitle, setEditVisitTitle] = useState('');
  const [newObs, setNewObs] = useState({ title: '', severity: 'MEDIUM', notes: '' });
  const [reportText, setReportText] = useState('');
  const [addendumText, setAddendumText] = useState('');
  const [clientSummaryText, setClientSummaryText] = useState('');
  const [siteLocation, setSiteLocation] = useState({ lat: '', lng: '', radiusMeters: 150, address: '' });
  const [uploadFiles, setUploadFiles] = useState([]);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [previewModal, setPreviewModal] = useState({ open: false, url: '', title: '' });
  const fileInputRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  // Load projects & personal check-in/attendance
  useEffect(() => {
    let active = true;
    projectService.getProjects({ limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res?.items || res?.projects || res?.data || []);
        setProjects(list);
      })
      .catch(() => { });
    siteManagementService.getOpenCheckIn()
      .then((data) => { if (active) setOpenCheckIn(data?.checkIn || data?.checkin || data || null); })
      .catch(() => { });
    siteManagementService.getMySiteAttendance()
      .then((data) => { if (active) setMyAttendance(data); })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [allVisits, myAtt, openCi] = await Promise.all([
        selectedProjectId
          ? siteManagementService.getProjectSiteVisits(selectedProjectId)
          : siteManagementService.getSiteVisits(),
        siteManagementService.getMySiteAttendance().catch(() => null),
        siteManagementService.getOpenCheckIn().catch(() => null)
      ]);
      setVisits(allVisits);
      setMyAttendance(myAtt);
      setOpenCheckIn(openCi?.checkIn || openCi?.checkin || (getId(openCi) ? openCi : null));

      if (selectedProjectId) {
        const [trash, obs, ph, onS, sum, cal, att] = await Promise.all([
          siteManagementService.getProjectTrashedSiteVisits(selectedProjectId).catch(() => []),
          siteManagementService.getProjectSiteObservations(selectedProjectId).catch(() => []),
          siteManagementService.getProjectSitePhotos(selectedProjectId).catch(() => []),
          siteManagementService.getProjectOnSite(selectedProjectId).catch(() => []),
          siteManagementService.getProjectSiteVisitSummary(selectedProjectId).catch(() => null),
          siteManagementService.getProjectSiteVisitCalendar(selectedProjectId).catch(() => []),
          siteManagementService.getProjectSiteAttendance(selectedProjectId).catch(() => null)
        ]);
        setTrashedVisits(trash);
        setObservations(obs);
        setPhotos(ph);
        setOnSitePeople(onS);
        setSummary(sum);
        setCalendarEvents(cal);
        setAttendance(att);
      } else {
        setTrashedVisits([]);
        setObservations([]);
        setPhotos([]);
        setOnSitePeople([]);
        setSummary(null);
        setCalendarEvents([]);
        setAttendance(null);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load site management data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, showToast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const loadVisitDetail = useCallback(async (visitId) => {
    if (!visitId) {
      setVisitDetail(null);
      setVisitCheckIns([]);
      setVisitEvents([]);
      setVisitReferences(null);
      setVisitReport(null);
      return;
    }
    try {
      const [detail, checkins, events, refs, report] = await Promise.all([
        siteManagementService.getSiteVisitById(visitId),
        siteManagementService.getSiteVisitCheckIns(visitId).catch(() => []),
        siteManagementService.getSiteVisitEvents(visitId).catch(() => []),
        siteManagementService.getSiteVisitReferences(visitId).catch(() => null),
        siteManagementService.getVisitReport(visitId).catch(() => null)
      ]);
      const v = detail?.visit || detail?.siteVisit || detail;
      setVisitDetail(v);
      setEditVisitTitle(v?.title || v?.purpose || '');
      setClientSummaryText(v?.clientSummary?.text || v?.clientSummary || '');
      setVisitCheckIns(checkins);
      setVisitEvents(events);
      setVisitReferences(refs);
      setVisitReport(report);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load site visit detail'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedVisitId) loadVisitDetail(selectedVisitId);
  }, [selectedVisitId, loadVisitDetail]);

  // Handlers — Visits
  const handleCreateVisit = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) {
      showToast('Select a project first to plan a site visit.', 'error');
      return;
    }
    try {
      const created = await siteManagementService.createProjectSiteVisit(selectedProjectId, {
        title: newVisit.title.trim() || 'Site Visit',
        ...(newVisit.scheduledAt ? { scheduledAt: new Date(newVisit.scheduledAt).toISOString() } : {}),
        ...(newVisit.notes.trim() ? { notes: newVisit.notes.trim() } : {})
      });
      setNewVisit({ title: '', scheduledAt: '', notes: '' });
      showToast('Site visit planned.');
      await loadWorkspaceData();
      if (getId(created?.visit || created)) setSelectedVisitId(getId(created?.visit || created));
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create site visit'), 'error');
    }
  };

  const handleQuickCheckIn = async () => {
    if (!selectedProjectId) {
      showToast('Select a project first for Quick Check-In.', 'error');
      return;
    }
    try {
      const res = await siteManagementService.quickCheckIn(selectedProjectId, { notes: 'Quick ad-hoc check-in' });
      showToast('Quick check-in completed.');
      await loadWorkspaceData();
      const vid = getId(res?.visit || res?.siteVisit || res);
      if (vid) setSelectedVisitId(vid);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Quick check-in failed'), 'error');
    }
  };

  const handleUpdateVisit = async () => {
    if (!selectedVisitId || !editVisitTitle.trim()) return;
    try {
      await siteManagementService.updateSiteVisit(selectedVisitId, { title: editVisitTitle.trim() });
      showToast('Site visit updated.');
      await Promise.all([loadWorkspaceData(), loadVisitDetail(selectedVisitId)]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update site visit'), 'error');
    }
  };

  const handleDeleteVisit = async (id) => {
    try {
      await siteManagementService.deleteSiteVisit(id);
      showToast('Site visit moved to trash.');
      if (selectedVisitId === id) setSelectedVisitId('');
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete site visit'), 'error');
    }
  };

  const handleCancelVisit = async (id) => {
    try {
      await siteManagementService.cancelSiteVisit(id, { reason: 'Cancelled from Site Management' });
      showToast('Site visit cancelled.');
      await Promise.all([loadWorkspaceData(), selectedVisitId === id ? loadVisitDetail(id) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to cancel site visit'), 'error');
    }
  };

  const handleRestoreVisit = async (id) => {
    try {
      await siteManagementService.restoreSiteVisit(id);
      showToast('Site visit restored.');
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore site visit'), 'error');
    }
  };

  const handleCheckIn = async (id) => {
    try {
      await siteManagementService.checkInSiteVisit(id, {});
      showToast('Checked in to site visit.');
      await Promise.all([loadWorkspaceData(), loadVisitDetail(id)]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Check-in failed'), 'error');
    }
  };

  const handleCheckOut = async (id) => {
    try {
      await siteManagementService.checkOutSiteVisit(id, {});
      showToast('Checked out from site visit.');
      await Promise.all([loadWorkspaceData(), id === selectedVisitId ? loadVisitDetail(id) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Check-out failed'), 'error');
    }
  };

  const handleCloseCheckIn = async (visitId, checkinId) => {
    try {
      await siteManagementService.closeSiteVisitCheckIn(visitId, checkinId, { reason: 'Closed by manager' });
      showToast('Open check-in closed.');
      await loadVisitDetail(visitId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to close check-in'), 'error');
    }
  };

  // Handlers — Observations
  const handleAddObservation = async (e) => {
    e.preventDefault();
    if (!selectedVisitId) {
      showToast('Select a site visit first to add an observation.', 'error');
      return;
    }
    try {
      await siteManagementService.addObservation(selectedVisitId, {
        title: newObs.title.trim() || 'Site Observation',
        severity: newObs.severity,
        notes: newObs.notes.trim()
      });
      setNewObs({ title: '', severity: 'MEDIUM', notes: '' });
      showToast('Observation added.');
      await Promise.all([loadWorkspaceData(), loadVisitDetail(selectedVisitId)]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add observation'), 'error');
    }
  };

  const handleObsAction = async (visitId, obsId, action) => {
    try {
      if (action === 'resolve') await siteManagementService.resolveObservation(visitId, obsId, {});
      if (action === 'reopen') await siteManagementService.reopenObservation(visitId, obsId, {});
      if (action === 'delete') await siteManagementService.deleteObservation(visitId, obsId);
      if (action === 'task') await siteManagementService.createTaskFromObservation(visitId, obsId, {});
      if (action === 'update') {
        await siteManagementService.updateObservation(visitId, obsId, { notes: 'Updated from Site Management' });
      }
      showToast(`Observation ${action === 'task' ? 'converted to task' : `${action}d`}.`);
      await Promise.all([loadWorkspaceData(), visitId === selectedVisitId ? loadVisitDetail(visitId) : Promise.resolve()]);
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to ${action} observation`), 'error');
    }
  };

  // Handlers — Photos
  const handleUploadPhotos = async () => {
    if (!selectedVisitId || uploadFiles.length === 0) {
      showToast('Select a visit and choose photo(s) to upload.', 'error');
      return;
    }
    try {
      await siteManagementService.uploadVisitPhotos(selectedVisitId, uploadFiles);
      setUploadFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast('Photos uploaded.');
      await Promise.all([loadWorkspaceData(), loadVisitDetail(selectedVisitId)]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to upload photos'), 'error');
    }
  };

  const handleBulkSharePhotos = async () => {
    if (!selectedVisitId || selectedPhotoIds.length === 0) {
      showToast('Select a visit and at least one photo to share.', 'error');
      return;
    }
    try {
      await siteManagementService.shareVisitPhotos(selectedVisitId, selectedPhotoIds);
      setSelectedPhotoIds([]);
      showToast('Selected photos shared with client.');
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to share photos'), 'error');
    }
  };

  const handlePhotoAction = async (photoId, action, photoName) => {
    try {
      if (action === 'share') await siteManagementService.shareSitePhoto(photoId);
      if (action === 'unshare') await siteManagementService.unshareSitePhoto(photoId);
      if (action === 'delete') await siteManagementService.deleteSitePhoto(photoId);
      if (action === 'download') {
        await siteManagementService.downloadSitePhoto(photoId, photoName || `site-photo-${photoId}.jpg`);
        return;
      }
      if (action === 'edit') {
        await siteManagementService.updateSitePhoto(photoId, { caption: photoName || 'Site photo' });
      }
      if (action === 'preview' || action === 'thumb') {
        const blob = action === 'thumb'
          ? await siteManagementService.getSitePhotoThumb(photoId)
          : await siteManagementService.previewSitePhoto(photoId);
        const url = URL.createObjectURL(blob);
        setPreviewModal({ open: true, url, title: photoName || 'Site Photo' });
        return;
      }
      showToast(`Photo ${action} completed.`);
      await loadWorkspaceData();
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to ${action} photo`), 'error');
    }
  };

  // Handlers — Report & Client Summary
  const handleSubmitReport = async () => {
    if (!selectedVisitId) return;
    try {
      await siteManagementService.submitVisitReport(selectedVisitId, { summary: reportText.trim() });
      setReportText('');
      showToast('Visit report submitted & locked.');
      await loadVisitDetail(selectedVisitId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit report'), 'error');
    }
  };

  const handleAddAddendum = async () => {
    if (!selectedVisitId || !addendumText.trim()) return;
    try {
      await siteManagementService.addVisitReportAddendum(selectedVisitId, { text: addendumText.trim() });
      setAddendumText('');
      showToast('Report addendum added.');
      await loadVisitDetail(selectedVisitId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add addendum'), 'error');
    }
  };

  const handleSaveClientSummary = async () => {
    if (!selectedVisitId) return;
    try {
      await siteManagementService.setClientSummary(selectedVisitId, { summary: clientSummaryText.trim() });
      showToast('Client summary saved.');
      await loadVisitDetail(selectedVisitId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save client summary'), 'error');
    }
  };

  const handlePublishSummary = async (publish) => {
    if (!selectedVisitId) return;
    try {
      if (publish) await siteManagementService.publishClientSummary(selectedVisitId);
      else await siteManagementService.unpublishClientSummary(selectedVisitId);
      showToast(publish ? 'Client summary published.' : 'Client summary unpublished.');
      await loadVisitDetail(selectedVisitId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update summary publish state'), 'error');
    }
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) {
      showToast('Select a project first.', 'error');
      return;
    }
    try {
      await siteManagementService.setSiteLocation(selectedProjectId, {
        lat: siteLocation.lat === '' ? null : Number(siteLocation.lat),
        lng: siteLocation.lng === '' ? null : Number(siteLocation.lng),
        radiusMeters: Number(siteLocation.radiusMeters) || 150,
        address: siteLocation.address.trim()
      });
      showToast('Project site location updated.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save site location'), 'error');
    }
  };

  const visibleVisits = showTrash ? trashedVisits : visits;

  return (
    <div className="sm-page">
      {/* Header */}
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>Site Management</h1>
          <p>Visits, live check-ins, observations, site photos, reports &amp; attendance.</p>
        </div>
        <div className="sm-header-actions">
          <select
            className="sm-select"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setSelectedVisitId('');
            }}
            aria-label="Filter by project"
          >
            <option value="">All Accessible Projects</option>
            {projects.map((p) => (
              <option key={getId(p)} value={getId(p)}>
                {p.name || p.title || p.code || getId(p)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="sm-btn is-primary"
            onClick={handleQuickCheckIn}
            disabled={!selectedProjectId || loading}
          >
            <LogIn size={15} />
            <span>Quick Check-In</span>
          </button>
          <button type="button" className="sm-btn" onClick={loadWorkspaceData} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Toast Notice */}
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

      {/* Open Check-In Banner */}
      {openCheckIn && getId(openCheckIn) && (
        <div className="sm-banner">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} />
            Active check-in detected on site
            {openCheckIn.visitTitle ? ` — ${openCheckIn.visitTitle}` : ''}.
          </span>
          <button
            type="button"
            className="sm-btn is-primary is-sm"
            onClick={() => handleCheckOut(openCheckIn.visitId || openCheckIn.siteVisitId || selectedVisitId)}
          >
            <LogOut size={14} />
            <span>Check Out</span>
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <section className="sm-kpi-grid" aria-label="Site management summary">
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Site Visits</div>
          <div className="sm-kpi-value">{summary?.totalVisits ?? summary?.total ?? visits.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">On Site Now</div>
          <div className="sm-kpi-value">{onSitePeople.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Observations</div>
          <div className="sm-kpi-value">{observations.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Site Photos</div>
          <div className="sm-kpi-value">{photos.length}</div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <nav className="sm-tabs" aria-label="Site management sections">
        {[
          { key: 'visits', label: 'Visits & Check-Ins', icon: Calendar },
          { key: 'observations', label: 'Observations', icon: ClipboardList },
          { key: 'photos', label: 'Site Photos', icon: Camera },
          { key: 'reports', label: 'Reports & Client Summary', icon: FileText },
          { key: 'attendance', label: 'Attendance & Location', icon: MapPin }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: VISITS & CHECK-INS */}
      {activeTab === 'visits' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>{showTrash ? 'Trashed Site Visits' : 'Site Visits'} ({visibleVisits.length})</h2>
              <div className="sm-actions">
                {selectedProjectId && (
                  <button
                    type="button"
                    className={`sm-btn is-sm ${showTrash ? 'is-primary' : ''}`}
                    onClick={() => setShowTrash((v) => !v)}
                  >
                    <Trash2 size={13} />
                    <span>{showTrash ? 'Show Active' : `Trash (${trashedVisits.length})`}</span>
                  </button>
                )}
              </div>
            </div>

            {!showTrash && selectedProjectId && (
              <form onSubmit={handleCreateVisit} className="sm-form-grid">
                <input
                  className="sm-input"
                  placeholder="Visit title / purpose"
                  value={newVisit.title}
                  onChange={(e) => setNewVisit((s) => ({ ...s, title: e.target.value }))}
                />
                <input
                  className="sm-input"
                  type="datetime-local"
                  value={newVisit.scheduledAt}
                  onChange={(e) => setNewVisit((s) => ({ ...s, scheduledAt: e.target.value }))}
                />
                <button type="submit" className="sm-btn is-primary">
                  <Plus size={14} />
                  <span>Plan Visit</span>
                </button>
              </form>
            )}

            <div className="sm-list">
              {visibleVisits.length === 0 ? (
                <div className="sm-empty">
                  {loading ? 'Loading site visits…' : 'No site visits found. Select a project to plan one.'}
                </div>
              ) : (
                visibleVisits.map((v) => {
                  const vid = getId(v);
                  const isSelected = vid === selectedVisitId;
                  return (
                    <div
                      key={vid}
                      className={`sm-row-card ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => !showTrash && setSelectedVisitId(vid)}
                      style={{ cursor: showTrash ? 'default' : 'pointer' }}
                    >
                      <div className="sm-row-top">
                        <span className="sm-row-title">{v.title || v.purpose || 'Site Visit'}</span>
                        <span className={`sm-badge ${v.status === 'CANCELLED' ? 'is-red' : 'is-green'}`}>
                          {v.status || 'PLANNED'}
                        </span>
                      </div>
                      <div className="sm-row-meta">
                        {v.scheduledAt && <span>{new Date(v.scheduledAt).toLocaleString()}</span>}
                        {v.type && <span>Type: {v.type}</span>}
                      </div>
                      <div className="sm-actions" onClick={(e) => e.stopPropagation()}>
                        {showTrash ? (
                          <button type="button" className="sm-btn is-success is-sm" onClick={() => handleRestoreVisit(vid)}>
                            <RotateCcw size={13} /> Restore
                          </button>
                        ) : (
                          <>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleCheckIn(vid)}>
                              <LogIn size={13} /> Check In
                            </button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleCheckOut(vid)}>
                              <LogOut size={13} /> Check Out
                            </button>
                            <button type="button" className="sm-btn is-sm" onClick={() => handleCancelVisit(vid)}>
                              Cancel
                            </button>
                            <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleDeleteVisit(vid)}>
                              <Trash2 size={13} /> Trash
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

          {/* Selected Visit Detail */}
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Visit Detail</h2>
              {visitDetail && (
                <button
                  type="button"
                  className="sm-btn is-sm"
                  onClick={() => siteManagementService.downloadVisitPhotosZip(selectedVisitId)}
                >
                  <Download size={13} /> Photos ZIP
                </button>
              )}
            </div>
            {!visitDetail ? (
              <div className="sm-empty">Select a site visit from the list to inspect details, check-ins, references &amp; audit events.</div>
            ) : (
              <>
                <div className="sm-form-grid">
                  <input
                    className="sm-input"
                    value={editVisitTitle}
                    onChange={(e) => setEditVisitTitle(e.target.value)}
                    placeholder="Visit title"
                  />
                  <button type="button" className="sm-btn is-primary" onClick={handleUpdateVisit}>
                    Save Update
                  </button>
                </div>

                <div>
                  <h3 style={{ fontSize: 13, margin: '8px 0' }}>Check-Ins ({visitCheckIns.length})</h3>
                  {visitCheckIns.length === 0 ? (
                    <div className="sm-empty">No check-ins recorded yet.</div>
                  ) : (
                    <div className="sm-list">
                      {visitCheckIns.map((ci) => (
                        <div key={getId(ci)} className="sm-row-card">
                          <div className="sm-row-top">
                            <span className="sm-row-title">{ci.userName || ci.user?.name || 'Team Member'}</span>
                            {!ci.checkedOutAt && (
                              <button
                                type="button"
                                className="sm-btn is-sm"
                                onClick={() => handleCloseCheckIn(selectedVisitId, getId(ci))}
                              >
                                Close Check-In
                              </button>
                            )}
                          </div>
                          <div className="sm-row-meta">
                            <span>In: {ci.checkedInAt ? new Date(ci.checkedInAt).toLocaleString() : '—'}</span>
                            <span>Out: {ci.checkedOutAt ? new Date(ci.checkedOutAt).toLocaleString() : 'Active'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 style={{ fontSize: 13, margin: '8px 0' }}>GFC &amp; Work Order References</h3>
                  <div className="sm-row-meta">
                    <span>Drawings: {visitReferences?.drawings?.length ?? 0}</span>
                    <span>Work Orders: {visitReferences?.workOrders?.length ?? 0}</span>
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: 13, margin: '8px 0' }}>Audit Events ({visitEvents.length})</h3>
                  {visitEvents.slice(0, 6).map((ev, idx) => (
                    <div key={getId(ev) || idx} className="sm-row-meta" style={{ padding: '4px 0' }}>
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

      {/* TAB 2: OBSERVATIONS */}
      {activeTab === 'observations' && (
        <section className="sm-card">
          <div className="sm-card-head">
            <h2>Site Observations ({observations.length})</h2>
          </div>
          {selectedVisitId && (
            <form onSubmit={handleAddObservation} className="sm-form-grid">
              <input
                className="sm-input"
                placeholder="Observation title"
                value={newObs.title}
                onChange={(e) => setNewObs((s) => ({ ...s, title: e.target.value }))}
              />
              <select
                className="sm-select"
                value={newObs.severity}
                onChange={(e) => setNewObs((s) => ({ ...s, severity: e.target.value }))}
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <input
                className="sm-input"
                placeholder="Notes"
                value={newObs.notes}
                onChange={(e) => setNewObs((s) => ({ ...s, notes: e.target.value }))}
              />
              <button type="submit" className="sm-btn is-primary">
                <Plus size={14} /> Add Observation
              </button>
            </form>
          )}
          <div className="sm-list">
            {observations.length === 0 ? (
              <div className="sm-empty">Select a project (and visit to add new) to view observations.</div>
            ) : (
              observations.map((obs) => {
                const oid = getId(obs);
                const vid = obs.visitId || obs.siteVisitId || selectedVisitId;
                return (
                  <div key={oid} className="sm-row-card">
                    <div className="sm-row-top">
                      <span className="sm-row-title">{obs.title || obs.notes || 'Observation'}</span>
                      <span className={`sm-badge ${obs.status === 'RESOLVED' ? 'is-green' : 'is-amber'}`}>
                        {obs.status || obs.severity || 'OPEN'}
                      </span>
                    </div>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => handleObsAction(vid, oid, 'resolve')}>
                        Resolve
                      </button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleObsAction(vid, oid, 'reopen')}>
                        Reopen
                      </button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleObsAction(vid, oid, 'task')}>
                        Create Task
                      </button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleObsAction(vid, oid, 'update')}>
                        Update
                      </button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleObsAction(vid, oid, 'delete')}>
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* TAB 3: SITE PHOTOS */}
      {activeTab === 'photos' && (
        <section className="sm-card">
          <div className="sm-card-head">
            <h2>Project Site Photos ({photos.length})</h2>
            <div className="sm-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
              />
              <button type="button" className="sm-btn is-primary is-sm" onClick={handleUploadPhotos}>
                Upload to Visit
              </button>
              <button type="button" className="sm-btn is-sm" onClick={handleBulkSharePhotos}>
                <Share2 size={13} /> Bulk Share ({selectedPhotoIds.length})
              </button>
            </div>
          </div>

          {photos.length === 0 ? (
            <div className="sm-empty">No site photos found for the selected project.</div>
          ) : (
            <div className="sm-photo-grid">
              {photos.map((ph) => {
                const pid = getId(ph);
                const checked = selectedPhotoIds.includes(pid);
                return (
                  <div key={pid} className="sm-photo-card">
                    <div className="sm-photo-thumb">
                      <Camera size={22} />
                    </div>
                    <div className="sm-photo-body">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedPhotoIds((prev) =>
                              prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
                            )
                          }
                        />
                        <span>{ph.caption || ph.originalName || 'Site Photo'}</span>
                      </label>
                      <div className="sm-actions">
                        <button type="button" className="sm-btn is-sm" onClick={() => handlePhotoAction(pid, 'preview', ph.originalName)}>
                          <Eye size={12} />
                        </button>
                        <button type="button" className="sm-btn is-sm" onClick={() => handlePhotoAction(pid, 'thumb', ph.originalName)}>
                          Thumb
                        </button>
                        <button type="button" className="sm-btn is-sm" onClick={() => handlePhotoAction(pid, 'download', ph.originalName)}>
                          <Download size={12} />
                        </button>
                        <button
                          type="button"
                          className="sm-btn is-sm"
                          onClick={() => handlePhotoAction(pid, ph.sharedWithClient ? 'unshare' : 'share')}
                        >
                          {ph.sharedWithClient ? 'Unshare' : 'Share'}
                        </button>
                        <button type="button" className="sm-btn is-danger is-sm" onClick={() => handlePhotoAction(pid, 'delete')}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: REPORTS & CLIENT SUMMARY */}
      {activeTab === 'reports' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Visit Report</h2>
              {selectedVisitId && (
                <button
                  type="button"
                  className="sm-btn is-sm"
                  onClick={() => siteManagementService.exportVisitReport(selectedVisitId)}
                >
                  <Download size={13} /> Export CSV
                </button>
              )}
            </div>
            {!selectedVisitId ? (
              <div className="sm-empty">Select a site visit from the Visits tab first.</div>
            ) : (
              <>
                <div className="sm-field">
                  <label>Report Summary</label>
                  <textarea
                    className="sm-textarea"
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder="Write final site visit report summary..."
                  />
                </div>
                <button type="button" className="sm-btn is-primary" onClick={handleSubmitReport}>
                  <Lock size={14} /> Submit &amp; Lock Report
                </button>
                <div className="sm-field">
                  <label>Add Addendum</label>
                  <textarea
                    className="sm-textarea"
                    value={addendumText}
                    onChange={(e) => setAddendumText(e.target.value)}
                    placeholder="Add post-submission addendum note..."
                  />
                </div>
                <button type="button" className="sm-btn" onClick={handleAddAddendum}>
                  <Send size={14} /> Add Addendum
                </button>
                {visitReport && (
                  <div className="sm-row-card">
                    <strong>Current Report Status:</strong>
                    <span className="sm-badge is-green">{visitReport.status || 'AVAILABLE'}</span>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Client Visit Summary</h2>
            </div>
            {!selectedVisitId ? (
              <div className="sm-empty">Select a site visit to manage its client-facing summary.</div>
            ) : (
              <>
                <textarea
                  className="sm-textarea"
                  value={clientSummaryText}
                  onChange={(e) => setClientSummaryText(e.target.value)}
                  placeholder="Write client-visible summary for this site visit..."
                />
                <div className="sm-actions">
                  <button type="button" className="sm-btn is-primary" onClick={handleSaveClientSummary}>
                    Save Summary
                  </button>
                  <button type="button" className="sm-btn is-success" onClick={() => handlePublishSummary(true)}>
                    Publish
                  </button>
                  <button type="button" className="sm-btn" onClick={() => handlePublishSummary(false)}>
                    Unpublish
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: ATTENDANCE & LOCATION */}
      {activeTab === 'attendance' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Project Site Location</h2>
            </div>
            <form onSubmit={handleSaveLocation} className="sm-form-grid">
              <div className="sm-field">
                <label>Latitude</label>
                <input
                  className="sm-input"
                  value={siteLocation.lat}
                  onChange={(e) => setSiteLocation((s) => ({ ...s, lat: e.target.value }))}
                  placeholder="e.g. 23.0225"
                />
              </div>
              <div className="sm-field">
                <label>Longitude</label>
                <input
                  className="sm-input"
                  value={siteLocation.lng}
                  onChange={(e) => setSiteLocation((s) => ({ ...s, lng: e.target.value }))}
                  placeholder="e.g. 72.5714"
                />
              </div>
              <div className="sm-field">
                <label>Radius (m)</label>
                <input
                  className="sm-input"
                  type="number"
                  value={siteLocation.radiusMeters}
                  onChange={(e) => setSiteLocation((s) => ({ ...s, radiusMeters: e.target.value }))}
                />
              </div>
              <div className="sm-field">
                <label>Address</label>
                <input
                  className="sm-input"
                  value={siteLocation.address}
                  onChange={(e) => setSiteLocation((s) => ({ ...s, address: e.target.value }))}
                  placeholder="Site address"
                />
              </div>
              <button type="submit" className="sm-btn is-primary" disabled={!selectedProjectId}>
                Save Location
              </button>
            </form>

            <div className="sm-card-head" style={{ marginTop: 10 }}>
              <h3>Currently On Site ({onSitePeople.length})</h3>
              <span><Users size={14} /></span>
            </div>
            {onSitePeople.length === 0 ? (
              <div className="sm-empty">No one is currently checked in on this project site.</div>
            ) : (
              onSitePeople.map((p, idx) => (
                <div key={getId(p) || idx} className="sm-row-meta">
                  <strong>{p.userName || p.name || 'Team Member'}</strong>
                </div>
              ))
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Attendance &amp; Calendar</h2>
              {selectedProjectId && (
                <button
                  type="button"
                  className="sm-btn is-sm"
                  onClick={() => siteManagementService.exportProjectSiteAttendance(selectedProjectId)}
                >
                  <Download size={13} /> Export CSV
                </button>
              )}
            </div>
            <div className="sm-row-card">
              <strong>My Attendance Hours:</strong>
              <span className="sm-row-meta">
                Total: {myAttendance?.totalHours ?? myAttendance?.hours ?? 0} hrs
              </span>
            </div>
            {attendance && (
              <div className="sm-row-card">
                <strong>Project Attendance Hours:</strong>
                <span className="sm-row-meta">
                  Total: {attendance?.totalHours ?? attendance?.hours ?? 0} hrs
                </span>
              </div>
            )}
            <div className="sm-row-card">
              <strong>Calendar Events:</strong>
              <span className="sm-row-meta">{calendarEvents.length} scheduled event(s)</span>
            </div>
          </section>
        </div>
      )}

      {/* Photo Preview Modal */}
      {previewModal.open && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(30, 26, 23, 0.72)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
          onClick={() => {
            if (previewModal.url) URL.revokeObjectURL(previewModal.url);
            setPreviewModal({ open: false, url: '', title: '' });
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 14,
              padding: 16,
              maxWidth: '90vw',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm-card-head">
              <h3>{previewModal.title}</h3>
              <button
                type="button"
                className="sm-btn is-sm"
                onClick={() => {
                  if (previewModal.url) URL.revokeObjectURL(previewModal.url);
                  setPreviewModal({ open: false, url: '', title: '' });
                }}
              >
                <X size={14} /> Close
              </button>
            </div>
            <img
              src={previewModal.url}
              alt={previewModal.title}
              style={{ maxWidth: '80vw', maxHeight: '72vh', objectFit: 'contain', borderRadius: 8 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default SiteManagementPage;
