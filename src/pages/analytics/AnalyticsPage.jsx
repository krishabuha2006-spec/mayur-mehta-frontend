import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  LayoutDashboard,
  TrendingUp,
  Mail,
  Target,
  Settings,
  RefreshCw,
  Plus,
  Copy,
  Archive,
  RotateCcw,
  Download,
  Eye,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Play,
  Share2
} from 'lucide-react';
import { analyticsService } from '../../services/analyticsService';
import { projectService } from '../../services/projectService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

function JsonPreview({ data, label = 'Response' }) {
  if (data === null || data === undefined) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: '#6B6258', marginBottom: 6 }}>{label}</div>
      <pre
        style={{
          margin: 0,
          padding: 12,
          borderRadius: 10,
          background: '#FAF8F5',
          border: '1px solid #E5DCD0',
          fontSize: 12,
          lineHeight: 1.5,
          maxHeight: 280,
          overflow: 'auto',
          color: '#292521'
        }}
      >
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}

export function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState('dashboards');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Dashboards state
  const [homeDashboard, setHomeDashboard] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [dashboards, setDashboards] = useState([]);
  const [selectedDashId, setSelectedDashId] = useState('');
  const [dashDetail, setDashDetail] = useState(null);
  const [dashView, setDashView] = useState(null);
  const [newDashName, setNewDashName] = useState('');
  const [templateKey, setTemplateKey] = useState('');
  const [dashLayoutJson, setDashLayoutJson] = useState('{}');
  const [sharingForm, setSharingForm] = useState({ visibility: 'private', sharedRoles: '' });
  const [exportFormat, setExportFormat] = useState('pdf');

  // Catalog & Query state
  const [catalog, setCatalog] = useState(null);
  const [metricKeyInput, setMetricKeyInput] = useState('');
  const [metricDef, setMetricDef] = useState(null);
  const [queryJson, setQueryJson] = useState('{\n  "metricKey": "",\n  "granularity": "month"\n}');
  const [queryResult, setQueryResult] = useState(null);
  const [batchJson, setBatchJson] = useState('{\n  "queries": []\n}');
  const [batchResult, setBatchResult] = useState(null);

  // Profitability state
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [profitResult, setProfitResult] = useState(null);
  const [coverageResult, setCoverageResult] = useState(null);

  // Digests state
  const [digests, setDigests] = useState([]);
  const [showAllDigests, setShowAllDigests] = useState(false);
  const [digestForm, setDigestForm] = useState({ dashboardId: '', frequency: 'weekly', dayOfWeek: 1 });

  // Targets state
  const [targets, setTargets] = useState([]);
  const [targetDetail, setTargetDetail] = useState(null);
  const [targetProgress, setTargetProgress] = useState(null);
  const [targetForm, setTargetForm] = useState({ name: '', metricKey: '', targetValue: '', direction: 'increase' });

  // Settings state
  const [settings, setSettings] = useState(null);
  const [settingsJson, setSettingsJson] = useState('{}');

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadDashboards = useCallback(async () => {
    setLoading(true);
    try {
      const [home, tmpls, list] = await Promise.allSettled([
        analyticsService.getHomeDashboard(),
        analyticsService.getDashboardTemplates(),
        analyticsService.listDashboards({ includeArchived: true })
      ]);
      if (home.status === 'fulfilled') setHomeDashboard(home.value);
      if (tmpls.status === 'fulfilled') setTemplates(Array.isArray(tmpls.value) ? tmpls.value : []);
      if (list.status === 'fulfilled') setDashboards(Array.isArray(list.value) ? list.value : []);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await analyticsService.getCatalog();
      setCatalog(data);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load analytics catalog.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadProfitability = useCallback(async () => {
    setLoading(true);
    try {
      const [cov, projRes] = await Promise.allSettled([
        analyticsService.getProfitabilityCoverage(),
        projectService.getProjects({ limit: 100 })
      ]);
      if (cov.status === 'fulfilled') setCoverageResult(cov.value);
      if (projRes.status === 'fulfilled') {
        const list = Array.isArray(projRes.value)
          ? projRes.value
          : (projRes.value?.items || projRes.value?.projects || projRes.value?.data || []);
        setProjects(list);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDigests = useCallback(async () => {
    setLoading(true);
    try {
      const list = await analyticsService.listDigests(showAllDigests ? { all: true } : {});
      setDigests(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load digest subscriptions.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showAllDigests, showToast]);

  const loadTargets = useCallback(async () => {
    setLoading(true);
    try {
      const list = await analyticsService.listTargets();
      setTargets(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load metric targets.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await analyticsService.getSettings();
      setSettings(data);
      setSettingsJson(JSON.stringify(data || {}, null, 2));
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load analytics settings.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (activeTab === 'dashboards') loadDashboards();
    else if (activeTab === 'catalog') loadCatalog();
    else if (activeTab === 'profitability') loadProfitability();
    else if (activeTab === 'digests') loadDigests();
    else if (activeTab === 'targets') loadTargets();
    else if (activeTab === 'settings') loadSettings();
  }, [activeTab, loadDashboards, loadCatalog, loadProfitability, loadDigests, loadTargets, loadSettings]);

  const safeParseJson = (raw, label) => {
    try {
      return JSON.parse(raw || '{}');
    } catch {
      showToast(`Invalid JSON in ${label}.`, 'error');
      return null;
    }
  };

  // Dashboard actions
  const handleCreateDashboard = async (e) => {
    e.preventDefault();
    if (!newDashName.trim()) return;
    try {
      await analyticsService.createDashboard({ name: newDashName.trim(), title: newDashName.trim() });
      setNewDashName('');
      showToast('Custom dashboard created.');
      loadDashboards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not create dashboard.'), 'error');
    }
  };

  const handleCreateFromTemplate = async (e) => {
    e.preventDefault();
    if (!templateKey.trim()) return;
    try {
      await analyticsService.createDashboardFromTemplate({ templateKey: templateKey.trim() });
      setTemplateKey('');
      showToast('Dashboard created from template.');
      loadDashboards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not create dashboard from template.'), 'error');
    }
  };

  const handleOpenDashboard = async (id) => {
    setSelectedDashId(id);
    try {
      const [detail, view] = await Promise.allSettled([
        analyticsService.getDashboard(id),
        analyticsService.viewDashboard(id)
      ]);
      if (detail.status === 'fulfilled') {
        setDashDetail(detail.value);
        setDashLayoutJson(JSON.stringify(detail.value || {}, null, 2));
      }
      if (view.status === 'fulfilled') setDashView(view.value);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load dashboard.'), 'error');
    }
  };

  const handleSaveDashboardLayout = async () => {
    if (!selectedDashId) return;
    const body = safeParseJson(dashLayoutJson, 'Dashboard Layout');
    if (!body) return;
    try {
      const updated = await analyticsService.updateDashboard(selectedDashId, body);
      setDashDetail(updated);
      showToast('Dashboard layout updated.');
      loadDashboards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update dashboard layout.'), 'error');
    }
  };

  const handleUpdateSharing = async () => {
    if (!selectedDashId) return;
    const sharedRoles = sharingForm.sharedRoles
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
    try {
      await analyticsService.updateDashboardSharing(selectedDashId, {
        visibility: sharingForm.visibility,
        sharedRoles
      });
      showToast('Dashboard sharing updated.');
      loadDashboards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update sharing settings.'), 'error');
    }
  };

  const handleDashAction = async (id, action) => {
    try {
      if (action === 'duplicate') await analyticsService.duplicateDashboard(id);
      else if (action === 'archive') await analyticsService.archiveDashboard(id);
      else if (action === 'restore') await analyticsService.restoreDashboard(id);
      else if (action === 'export') {
        const res = await analyticsService.exportDashboard(id, { format: exportFormat });
        setDashView(res);
      }
      showToast(`Dashboard ${action} completed.`);
      loadDashboards();
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to ${action} dashboard.`), 'error');
    }
  };

  // Catalog / Query actions
  const handleLookupMetric = async (e) => {
    e.preventDefault();
    if (!metricKeyInput.trim()) return;
    try {
      const def = await analyticsService.getMetricDefinition(metricKeyInput.trim());
      setMetricDef(def);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Metric lookup failed.'), 'error');
    }
  };

  const handleRunQuery = async () => {
    const body = safeParseJson(queryJson, 'Query Payload');
    if (!body) return;
    try {
      const res = await analyticsService.runQuery(body);
      setQueryResult(res);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Query execution failed.'), 'error');
    }
  };

  const handleExportQuery = async () => {
    const body = safeParseJson(queryJson, 'Query Payload');
    if (!body) return;
    try {
      const res = await analyticsService.exportQuery(body);
      setQueryResult(res);
      showToast('XLSX export queued.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Query export failed.'), 'error');
    }
  };

  const handleRunBatch = async () => {
    const body = safeParseJson(batchJson, 'Batch Payload');
    if (!body) return;
    try {
      const res = await analyticsService.runBatchQuery(body);
      setBatchResult(res);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Batch query failed.'), 'error');
    }
  };

  // Profitability actions
  const handleLoadProjectProfit = async () => {
    if (!projectId) return;
    try {
      const res = await analyticsService.getProjectProfitability(projectId);
      setProfitResult(res);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Project profitability failed.'), 'error');
    }
  };

  const handleLoadClientProfit = async () => {
    if (!clientId.trim()) return;
    try {
      const res = await analyticsService.getClientProfitability(clientId.trim());
      setProfitResult(res);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Client profitability failed.'), 'error');
    }
  };

  // Digest actions
  const handleUpsertDigest = async (e) => {
    e.preventDefault();
    if (!digestForm.dashboardId.trim()) return;
    try {
      await analyticsService.upsertDashboardDigest(digestForm.dashboardId.trim(), {
        frequency: digestForm.frequency,
        dayOfWeek: Number(digestForm.dayOfWeek) || 1
      });
      showToast('Digest subscription saved.');
      loadDigests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not save digest.'), 'error');
    }
  };

  const handleDeleteDigest = async (dashboardId) => {
    try {
      await analyticsService.deleteDashboardDigest(dashboardId);
      showToast('Unsubscribed from digest.');
      loadDigests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not unsubscribe.'), 'error');
    }
  };

  const handleToggleDigest = async (digest) => {
    const id = getId(digest);
    const nextStatus = digest.status === 'paused' ? 'active' : 'paused';
    try {
      await analyticsService.updateDigest(id, { paused: nextStatus === 'paused', status: nextStatus });
      showToast(`Digest ${nextStatus === 'paused' ? 'paused' : 'resumed'}.`);
      loadDigests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update digest.'), 'error');
    }
  };

  // Target actions
  const handleCreateTarget = async (e) => {
    e.preventDefault();
    if (!targetForm.name.trim() || !targetForm.metricKey.trim()) return;
    try {
      await analyticsService.createTarget({
        name: targetForm.name.trim(),
        metricKey: targetForm.metricKey.trim(),
        targetValue: Number(targetForm.targetValue) || 0,
        direction: targetForm.direction
      });
      setTargetForm({ name: '', metricKey: '', targetValue: '', direction: 'increase' });
      showToast('Metric target created.');
      loadTargets();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not create target.'), 'error');
    }
  };

  const handleInspectTarget = async (id) => {
    try {
      const [detail, prog] = await Promise.allSettled([
        analyticsService.getTarget(id),
        analyticsService.getTargetProgress(id)
      ]);
      if (detail.status === 'fulfilled') setTargetDetail(detail.value);
      if (prog.status === 'fulfilled') setTargetProgress(prog.value);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load target details.'), 'error');
    }
  };

  const handleUpdateTarget = async (t) => {
    const id = getId(t);
    const nextVal = window.prompt(`New target value for "${t.name}":`, String(t.targetValue ?? 0));
    if (nextVal === null) return;
    try {
      await analyticsService.updateTarget(id, { targetValue: Number(nextVal) });
      showToast('Target updated.');
      loadTargets();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update target.'), 'error');
    }
  };

  const handleArchiveTarget = async (id) => {
    try {
      await analyticsService.archiveTarget(id);
      showToast('Target archived.');
      loadTargets();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not archive target.'), 'error');
    }
  };

  // Settings action
  const handleSaveSettings = async () => {
    const body = safeParseJson(settingsJson, 'Analytics Settings');
    if (!body) return;
    try {
      const updated = await analyticsService.updateSettings(body);
      setSettings(updated);
      setSettingsJson(JSON.stringify(updated || {}, null, 2));
      showToast('Analytics settings updated & cache version bumped.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update settings.'), 'error');
    }
  };

  const tabs = [
    { key: 'dashboards', label: 'Dashboards', icon: LayoutDashboard },
    { key: 'catalog', label: 'Catalog & Query', icon: BarChart3 },
    { key: 'profitability', label: 'Profitability', icon: TrendingUp },
    { key: 'digests', label: 'Digests', icon: Mail },
    { key: 'targets', label: 'Targets', icon: Target },
    { key: 'settings', label: 'Settings', icon: Settings }
  ];

  return (
    <div className="sm-page">
      <div className="sm-header">
        <div>
          <h1 className="sm-title">Analytics (M4.4)</h1>
          <p className="sm-subtitle">
            Custom dashboards, metric catalog & queries, profitability coverage, digests, targets, and settings (33 APIs).
          </p>
        </div>
        <div className="sm-header-actions">
          <button
            type="button"
            className="sm-btn sm-btn-secondary"
            disabled={loading}
            onClick={() => {
              if (activeTab === 'dashboards') loadDashboards();
              else if (activeTab === 'catalog') loadCatalog();
              else if (activeTab === 'profitability') loadProfitability();
              else if (activeTab === 'digests') loadDigests();
              else if (activeTab === 'targets') loadTargets();
              else if (activeTab === 'settings') loadSettings();
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className={`sm-toast ${notice.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
          {notice.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="sm-tabs">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              <Icon size={15} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboards' && (
        <div className="sm-grid">
          <div className="sm-card">
            <h3>Create Dashboard / From Template</h3>
            <form onSubmit={handleCreateDashboard} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                className="sm-input"
                placeholder="New dashboard name..."
                value={newDashName}
                onChange={(e) => setNewDashName(e.target.value)}
              />
              <button type="submit" className="sm-btn sm-btn-primary">
                <Plus size={14} /> Create
              </button>
            </form>
            <form onSubmit={handleCreateFromTemplate} style={{ display: 'flex', gap: 8 }}>
              <select
                className="sm-input"
                value={templateKey}
                onChange={(e) => setTemplateKey(e.target.value)}
              >
                <option value="">Select template ({templates.length})...</option>
                {templates.map((tp, idx) => (
                  <option key={tp.key || tp.id || idx} value={tp.key || tp.id || ''}>
                    {tp.name || tp.title || tp.key}
                  </option>
                ))}
              </select>
              <button type="submit" className="sm-btn sm-btn-secondary">
                Use Template
              </button>
            </form>
            <JsonPreview data={homeDashboard} label="Home Dashboard" />
          </div>

          <div className="sm-card">
            <h3>Visible Dashboards ({dashboards.length})</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: '#6B6258' }}>Export format:</span>
              <select className="sm-input" style={{ width: 100 }} value={exportFormat} onChange={(e) => setExportFormat(e.target.value)}>
                <option value="pdf">PDF</option>
                <option value="xlsx">XLSX</option>
              </select>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {dashboards.map((d) => {
                const id = getId(d);
                return (
                  <div
                    key={id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: 10,
                      borderRadius: 10,
                      border: selectedDashId === id ? '1px solid #8B725E' : '1px solid #E5DCD0',
                      background: '#FFFFFF'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{d.name || d.title || id}</div>
                      <div style={{ fontSize: 11.5, color: '#777067' }}>
                        {d.visibility || 'private'} {d.archivedAt ? '· Archived' : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleOpenDashboard(id)} title="View">
                        <Eye size={13} />
                      </button>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleDashAction(id, 'duplicate')} title="Duplicate">
                        <Copy size={13} />
                      </button>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleDashAction(id, 'export')} title="Export">
                        <Download size={13} />
                      </button>
                      {d.archivedAt ? (
                        <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleDashAction(id, 'restore')} title="Restore">
                          <RotateCcw size={13} />
                        </button>
                      ) : (
                        <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleDashAction(id, 'archive')} title="Archive">
                          <Archive size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {!dashboards.length && <div style={{ fontSize: 13, color: '#777067' }}>No dashboards yet.</div>}
            </div>
          </div>

          {selectedDashId && (
            <div className="sm-card" style={{ gridColumn: '1 / -1' }}>
              <h3>Selected Dashboard Layout & Sharing ({selectedDashId})</h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <select
                  className="sm-input"
                  style={{ width: 140 }}
                  value={sharingForm.visibility}
                  onChange={(e) => setSharingForm((p) => ({ ...p, visibility: e.target.value }))}
                >
                  <option value="private">Private</option>
                  <option value="roles">Shared Roles</option>
                  <option value="company">Company</option>
                </select>
                <input
                  className="sm-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="sharedRoles (comma-separated, e.g. OWNER,ADMIN)"
                  value={sharingForm.sharedRoles}
                  onChange={(e) => setSharingForm((p) => ({ ...p, sharedRoles: e.target.value }))}
                />
                <button type="button" className="sm-btn sm-btn-secondary" onClick={handleUpdateSharing}>
                  <Share2 size={13} /> Update Sharing
                </button>
              </div>
              <textarea
                className="sm-input"
                rows={8}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
                value={dashLayoutJson}
                onChange={(e) => setDashLayoutJson(e.target.value)}
              />
              <div style={{ marginTop: 8 }}>
                <button type="button" className="sm-btn sm-btn-primary" onClick={handleSaveDashboardLayout}>
                  Save Layout (PUT)
                </button>
              </div>
              <JsonPreview data={dashView} label="Resolved Dashboard View" />
            </div>
          )}
        </div>
      )}

      {activeTab === 'catalog' && (
        <div className="sm-grid">
          <div className="sm-card">
            <h3>Metric Catalog & Lookup</h3>
            <form onSubmit={handleLookupMetric} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                className="sm-input"
                placeholder="metricKey (e.g. revenue.total)"
                value={metricKeyInput}
                onChange={(e) => setMetricKeyInput(e.target.value)}
              />
              <button type="submit" className="sm-btn sm-btn-primary">Lookup</button>
            </form>
            <JsonPreview data={metricDef} label="Metric Definition" />
            <JsonPreview data={catalog} label="Full Catalog" />
          </div>

          <div className="sm-card">
            <h3>Run Query / Batch / XLSX Export</h3>
            <textarea
              className="sm-input"
              rows={6}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
              value={queryJson}
              onChange={(e) => setQueryJson(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 14 }}>
              <button type="button" className="sm-btn sm-btn-primary" onClick={handleRunQuery}>
                <Play size={13} /> Run Query
              </button>
              <button type="button" className="sm-btn sm-btn-secondary" onClick={handleExportQuery}>
                <Download size={13} /> Export XLSX
              </button>
            </div>
            <JsonPreview data={queryResult} label="Query Result" />

            <h4 style={{ margin: '16px 0 6px', fontSize: 13 }}>Batch Query</h4>
            <textarea
              className="sm-input"
              rows={4}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
              value={batchJson}
              onChange={(e) => setBatchJson(e.target.value)}
            />
            <button type="button" className="sm-btn sm-btn-secondary" style={{ marginTop: 8 }} onClick={handleRunBatch}>
              Run Batch Query
            </button>
            <JsonPreview data={batchResult} label="Batch Result" />
          </div>
        </div>
      )}

      {activeTab === 'profitability' && (
        <div className="sm-grid">
          <div className="sm-card">
            <h3>Project & Client Profitability</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <select className="sm-input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={getId(p)} value={getId(p)}>{p.name || p.title || getId(p)}</option>
                ))}
              </select>
              <button type="button" className="sm-btn sm-btn-primary" onClick={handleLoadProjectProfit}>
                Load Project
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="sm-input"
                placeholder="Client ID"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
              />
              <button type="button" className="sm-btn sm-btn-secondary" onClick={handleLoadClientProfit}>
                Load Client
              </button>
            </div>
            <JsonPreview data={profitResult} label="Profitability Breakdown" />
          </div>
          <div className="sm-card">
            <h3>Cost Coverage Report</h3>
            <JsonPreview data={coverageResult} label="Coverage & Warning Flag" />
          </div>
        </div>
      )}

      {activeTab === 'digests' && (
        <div className="sm-grid">
          <div className="sm-card">
            <h3>Subscribe / Update Digest</h3>
            <form onSubmit={handleUpsertDigest} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="sm-input"
                placeholder="Dashboard ID"
                value={digestForm.dashboardId}
                onChange={(e) => setDigestForm((p) => ({ ...p, dashboardId: e.target.value }))}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  className="sm-input"
                  value={digestForm.frequency}
                  onChange={(e) => setDigestForm((p) => ({ ...p, frequency: e.target.value }))}
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <input
                  className="sm-input"
                  type="number"
                  min={1}
                  max={28}
                  value={digestForm.dayOfWeek}
                  onChange={(e) => setDigestForm((p) => ({ ...p, dayOfWeek: e.target.value }))}
                  placeholder="Day"
                />
              </div>
              <button type="submit" className="sm-btn sm-btn-primary">Save Digest</button>
            </form>
          </div>
          <div className="sm-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Digest Subscriptions ({digests.length})</h3>
              <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={showAllDigests} onChange={(e) => setShowAllDigests(e.target.checked)} />
                Show all (Admin)
              </label>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {digests.map((dg) => (
                <div key={getId(dg)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, border: '1px solid #E5DCD0', borderRadius: 10 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{dg.dashboardName || dg.dashboardId}</div>
                    <div style={{ fontSize: 11.5, color: '#777067' }}>{dg.frequency} · {dg.status || (dg.paused ? 'paused' : 'active')}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleToggleDigest(dg)}>
                      {dg.status === 'paused' || dg.paused ? 'Resume' : 'Pause'}
                    </button>
                    <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleDeleteDigest(dg.dashboardId || getId(dg))}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
              {!digests.length && <div style={{ fontSize: 13, color: '#777067' }}>No digest subscriptions found.</div>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'targets' && (
        <div className="sm-grid">
          <div className="sm-card">
            <h3>Create Metric Target</h3>
            <form onSubmit={handleCreateTarget} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input className="sm-input" placeholder="Target name" value={targetForm.name} onChange={(e) => setTargetForm((p) => ({ ...p, name: e.target.value }))} />
              <input className="sm-input" placeholder="metricKey" value={targetForm.metricKey} onChange={(e) => setTargetForm((p) => ({ ...p, metricKey: e.target.value }))} />
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="sm-input" type="number" placeholder="Target value" value={targetForm.targetValue} onChange={(e) => setTargetForm((p) => ({ ...p, targetValue: e.target.value }))} />
                <select className="sm-input" value={targetForm.direction} onChange={(e) => setTargetForm((p) => ({ ...p, direction: e.target.value }))}>
                  <option value="increase">Increase</option>
                  <option value="decrease">Decrease</option>
                </select>
              </div>
              <button type="submit" className="sm-btn sm-btn-primary"><Plus size={14} /> Create Target</button>
            </form>
            <JsonPreview data={targetDetail} label="Selected Target" />
            <JsonPreview data={targetProgress} label="Live Progress & Pacing" />
          </div>
          <div className="sm-card">
            <h3>Targets ({targets.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {targets.map((t) => {
                const id = getId(t);
                return (
                  <div key={id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, border: '1px solid #E5DCD0', borderRadius: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{t.name}</div>
                      <div style={{ fontSize: 11.5, color: '#777067' }}>{t.metricKey} · Goal: {t.targetValue}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleInspectTarget(id)} title="Progress">
                        <Eye size={13} />
                      </button>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleUpdateTarget(t)}>Edit</button>
                      <button type="button" className="sm-btn sm-btn-secondary" onClick={() => handleArchiveTarget(id)} title="Archive">
                        <Archive size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {!targets.length && <div style={{ fontSize: 13, color: '#777067' }}>No metric targets yet.</div>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="sm-card">
          <h3>Company Analytics Settings (OWNER/ADMIN)</h3>
          <textarea
            className="sm-input"
            rows={12}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }}
            value={settingsJson}
            onChange={(e) => setSettingsJson(e.target.value)}
          />
          <div style={{ marginTop: 10 }}>
            <button type="button" className="sm-btn sm-btn-primary" onClick={handleSaveSettings}>
              Save Settings (PATCH)
            </button>
          </div>
          <JsonPreview data={settings} label="Current Settings" />
        </div>
      )}
    </div>
  );
}

export default AnalyticsPage;
