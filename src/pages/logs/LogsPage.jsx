import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Sun,
  Users,
  Clock,
  Plus,
  MapPin,
  Download
} from 'lucide-react';
import { Button } from '../../components/common/Button/Button';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { Toast } from '../../components/common/Toast/Toast';
import { formatDate } from '../../utils/formatDate';
import { extractErrorMessage } from '../../utils/errorHandler';
import { downloadExcelWorkbook } from '../../utils/csvExport';
import { logService } from '../../services/logService';
import { projectService } from '../../services/projectService';
import { useAuth } from '../../hooks/useAuth';
import './LogsPage.css';

export function LogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [selectedProjectFilter, setSelectedProjectFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const defaultEngineer = user?.displayName || user?.name || '';
  const [newLog, setNewLog] = useState({
    projectId: '',
    project: '',
    engineer: defaultEngineer,
    weather: 'Clear',
    laborCount: 0,
    hoursWorked: 8,
    summary: '',
    tradeBreakdown: 'Site Execution'
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const fetchLogsAndProjects = async () => {
      setLoading(true);
      try {
        const [logsRes, projsRes] = await Promise.allSettled([
          logService.getLogs(),
          projectService.getProjects({ limit: 50 })
        ]);

        if (logsRes.status === 'fulfilled') {
          setLogs(Array.isArray(logsRes.value) ? logsRes.value : []);
        }

        if (projsRes.status === 'fulfilled') {
          const rawProjs = projsRes.value?.data || (Array.isArray(projsRes.value) ? projsRes.value : []);
          const formatted = rawProjs.map((p) => ({
            id: p.id || p._id,
            value: p.name || p.title || p.projectCode || p.code,
            label: p.name || p.title || p.projectCode || p.code,
            sublabel: `${p.site?.city || p.city || 'Site'} • ${p.category?.name || p.type || 'Project'}`
          }));
          setProjectsList(formatted);
          if (formatted.length > 0) {
            setNewLog((prev) => ({
              ...prev,
              project: formatted[0].value,
              projectId: formatted[0].id
            }));
          }
        }
      } catch (err) {
        showToast(extractErrorMessage(err, 'Failed to load site logs'), 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchLogsAndProjects();
  }, []);

  const filteredLogs = useMemo(() => {
    if (selectedProjectFilter === 'ALL') return logs;
    return logs.filter(
      (l) =>
        String(l.projectId || '') === String(selectedProjectFilter) ||
        String(l.project || '') === String(selectedProjectFilter)
    );
  }, [logs, selectedProjectFilter]);

  const metrics = useMemo(() => {
    const totalLabor = filteredLogs.reduce((sum, l) => sum + (Number(l.laborCount) || 0), 0);
    const totalHours = filteredLogs.reduce((sum, l) => sum + (Number(l.hoursWorked) || 0), 0);
    const latestWeather = filteredLogs.find((l) => l.weather && l.weather !== 'Operational')?.weather || 'No log yet';
    return {
      totalEntries: filteredLogs.length,
      totalLabor,
      totalHours: +totalHours.toFixed(1),
      latestWeather
    };
  }, [filteredLogs]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newLog.summary.trim() || saving) return;

    setSaving(true);
    try {
      const created = await logService.createLog({
        ...newLog,
        engineer: newLog.engineer.trim() || defaultEngineer || 'Studio Architect'
      });
      setLogs((prev) => [created, ...prev]);
      setCreateModalOpen(false);
      setNewLog({
        projectId: projectsList[0]?.id || '',
        project: projectsList[0]?.value || '',
        engineer: defaultEngineer,
        weather: 'Clear',
        laborCount: 0,
        hoursWorked: 8,
        summary: '',
        tradeBreakdown: 'Site Execution'
      });
      showToast('Site visit log saved to database.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save site entry'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportLogs = () => {
    downloadExcelWorkbook({
      sheetName: 'Daily Site Logs',
      headers: ['Date', 'Project', 'Engineer / Architect', 'Weather', 'Labor Count', 'Hours Logged', 'Trade', 'Summary'],
      rows: filteredLogs.map((l) => [
        l.date ? new Date(l.date).toISOString().slice(0, 10) : '',
        l.project || '',
        l.engineer || '',
        l.weather || '',
        Number(l.laborCount) || 0,
        Number(l.hoursWorked) || 0,
        l.tradeBreakdown || '',
        l.summary || ''
      ]),
      filename: `Site_Logs_${new Date().toISOString().slice(0, 10)}.xlsx`
    });
    showToast(`Exported ${filteredLogs.length} site log(s) to Excel.`);
  };

  return (
    <div className="logs-page-container">
      {toast && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 999999 }}>
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      <div className="logs-title-row">
        <div>
          <h1 className="logs-heading">Daily Site Logs &amp; Timesheets</h1>
          <p className="logs-subheading">Track live site progress, contractor labor count, weather, and project hours</p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {projectsList.length > 0 && (
            <Select
              size="sm"
              id="logs-project-filter"
              value={selectedProjectFilter}
              onChange={(e) => setSelectedProjectFilter(e.target.value)}
              options={[
                { value: 'ALL', label: `All Projects (${logs.length})` },
                ...projectsList.map((p) => ({ value: p.id, label: p.label }))
              ]}
              style={{ width: 'auto', minWidth: '185px' }}
            />
          )}
          <Button variant="secondary" size="sm" icon={Download} onClick={handleExportLogs} disabled={filteredLogs.length === 0}>
            Export Excel
          </Button>
          <Button variant="primary" size="sm" icon={Plus} onClick={() => setCreateModalOpen(true)}>
            New Site Entry
          </Button>
        </div>
      </div>

      {/* Live Metrics Row */}
      <div className="logs-metrics-row">
        <div className="log-metric-card">
          <div className="log-metric-icon"><Users size={22} /></div>
          <div>
            <p className="metric-label">Reported Site Labor ({metrics.totalEntries} Logs)</p>
            <p className="metric-num">{metrics.totalLabor} Workers</p>
          </div>
        </div>

        <div className="log-metric-card">
          <div className="log-metric-icon"><Clock size={22} /></div>
          <div>
            <p className="metric-label">Total Hours Recorded</p>
            <p className="metric-num">{metrics.totalHours} Hrs</p>
          </div>
        </div>

        <div className="log-metric-card">
          <div className="log-metric-icon"><Sun size={22} /></div>
          <div>
            <p className="metric-label">Latest Site Status / Weather</p>
            <p className="metric-num">{metrics.latestWeather}</p>
          </div>
        </div>
      </div>

      {/* Timeline of Logs */}
      {loading ? (
        <div className="logs-loading-state">
          <span className="btn-spinner" style={{ width: '28px', height: '28px', borderWidth: '3px' }} />
          <span>Loading site logs from studio database...</span>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="logs-empty-box">
          <div className="logs-empty-icon-outer-ring">
            <div className="logs-empty-icon-circle">
              <FileText size={26} strokeWidth={1.8} />
            </div>
          </div>
          <h3 className="logs-empty-title">No Daily Site Logs Recorded</h3>
          <p className="logs-empty-desc">
            Record daily on-site visits, labor attendance, weather conditions, and contractor hours.
          </p>
          <Button variant="primary" icon={Plus} onClick={() => setCreateModalOpen(true)}>
            Log First Daily Site Entry
          </Button>
        </div>
      ) : (
        <div className="logs-list">
          {filteredLogs.map((log) => (
            <div key={log.id} className="log-entry-card">
              <div className="log-entry-header">
                <div className="log-project-title-wrap">
                  <MapPin size={18} color="var(--color-primary)" />
                  <h3 className="log-project-title">{log.project}</h3>
                  <span className="log-engineer-tag">by {log.engineer}</span>
                </div>
                <span className="log-date-tag">{formatDate(log.date)}</span>
              </div>

              <p className="log-summary-text">{log.summary}</p>

              <div className="log-details-strip">
                <div className="detail-item">
                  <Sun size={15} /> <span>{log.weather}</span>
                </div>
                <div className="detail-item">
                  <Users size={15} /> <span>{log.laborCount} Laborers ({log.tradeBreakdown})</span>
                </div>
                <div className="detail-item">
                  <Clock size={15} /> <span>{log.hoursWorked} hrs recorded</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Log Modal */}
      <Modal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Log Daily Site Entry" size="md">
        <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="form-grid-2">
            <div style={{ gridColumn: 'span 2' }}>
              <Select
                label="Project *"
                id="log-proj"
                value={newLog.projectId}
                onChange={(e) => {
                  const idVal = e.target.value;
                  const item = projectsList.find((p) => String(p.id) === String(idVal));
                  setNewLog({ ...newLog, projectId: idVal, project: item?.label || '' });
                }}
                options={projectsList.map((p) => ({ value: p.id, label: p.label, sublabel: p.sublabel }))}
                placeholder="Select project..."
                required
              />
            </div>

            <Input
              label="Site Engineer / Architect *"
              id="log-eng"
              value={newLog.engineer}
              onChange={(e) => setNewLog({ ...newLog, engineer: e.target.value })}
              required
            />
            <Input
              label="Weather / Site Condition"
              id="log-weather"
              placeholder="Enter weather condition and temperature"
              value={newLog.weather}
              onChange={(e) => setNewLog({ ...newLog, weather: e.target.value })}
            />
            <Input
              label="Total Labor Count"
              id="log-labor"
              type="number"
              min="0"
              value={newLog.laborCount}
              onChange={(e) => setNewLog({ ...newLog, laborCount: e.target.value })}
            />
            <Input
              label="Hours Worked"
              id="log-hours"
              type="number"
              min="0.5"
              step="0.5"
              value={newLog.hoursWorked}
              onChange={(e) => setNewLog({ ...newLog, hoursWorked: e.target.value })}
            />

            <div style={{ gridColumn: 'span 2' }}>
              <label className="form-label" htmlFor="log-summary">
                Daily Inspection / Progress Summary <span className="required-indicator">*</span>
              </label>
              <textarea
                id="log-summary"
                className="form-input"
                style={{ height: '90px', padding: '10px', resize: 'vertical' }}
                placeholder="Enter daily site log description or inspection details..."
                value={newLog.summary}
                onChange={(e) => setNewLog({ ...newLog, summary: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-actions-row">
            <Button type="button" variant="secondary" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={saving || !newLog.projectId}>
              Save Entry
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
export default LogsPage;
