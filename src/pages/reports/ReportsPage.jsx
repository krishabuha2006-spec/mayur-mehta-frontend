import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Download,
  ArrowUpRight,
  HardDrive,
  Clock,
  FolderKanban,
  Users,
  FileCheck2,
  RefreshCw,
  FileText,
  Eye,
  CheckSquare,
  Layers,
  Image as ImageIcon,
  Archive,
  Trash2
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { DatePicker } from '../../components/common/DatePicker/DatePicker';
import { Toast } from '../../components/common/Toast/Toast';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import { driveService } from '../../services/driveService';
import { timeService } from '../../services/timeService';
import { reportService } from '../../services/reportService';
import { FullReportsExportsPanel } from './FullReportsExportsPanel';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatBytes } from '../../utils/formatBytes';
import { extractErrorMessage } from '../../utils/errorHandler';
import { downloadExcelWorkbook } from '../../utils/csvExport';
import './ReportsPage.css';

const ARCH_COLORS = ['#7B6F62', '#B08D57', '#18794E', '#8C3710', '#4A443E', '#9A8E7F'];

function extractArray(payload, keys = ['rows', 'items', 'projects', 'users', 'approvals', 'entries', 'data']) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  for (const k of keys) {
    if (Array.isArray(payload[k])) return payload[k];
  }
  return [];
}

const REPORT_TABS = [
  { id: 'task', label: 'Task', icon: CheckSquare },
  { id: 'time-logs', label: 'Time Logs', icon: Clock },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'consolidate-task', label: 'Consolidate Task', icon: Users },
  { id: 'consolidate-time', label: 'Consolidate Time', icon: Layers }
];

const resolveReportTab = (raw) => {
  const val = String(raw || '').toLowerCase();
  if (val === 'task' || val === 'projects') return 'task';
  if (val === 'time-logs' || val === 'hours') return 'time-logs';
  if (val === 'storage') return 'storage';
  if (val === 'consolidate-task' || val === 'team' || val === 'overview' || val === 'approvals') {
    return 'consolidate-task';
  }
  if (val === 'consolidate-time') return 'consolidate-time';
  return 'task';
};

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => resolveReportTab(searchParams.get('tab')));

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param) {
      const resolved = resolveReportTab(param);
      if (resolved !== activeTab) setActiveTab(resolved);
    }
  }, [searchParams]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  const [dateRange, setDateRange] = useState({ startDate: '', endDate: '' });
  const [hoursGroupBy, setHoursGroupBy] = useState('user');
  const [toast, setToast] = useState(null);

  // Task & Practice Overview state
  const [progressData, setProgressData] = useState([]);
  const [typologyData, setTypologyData] = useState([]);
  const [rawProjects, setRawProjects] = useState([]);
  const [rawTasks, setRawTasks] = useState([]);
  const [taskSummary, setTaskSummary] = useState(null);
  const [metrics, setMetrics] = useState({
    portfolioValue: '₹0',
    onTimeDelivery: '0%',
    activeSites: '0 Sites',
    approvalIndex: '0 Signed',
    storageUsedText: '0 B',
    hoursLoggedText: '0h'
  });

  // Backend Report Datasets
  const [projectReportRows, setProjectReportRows] = useState([]);
  const [teamPerfRows, setTeamPerfRows] = useState([]);
  const [hoursRows, setHoursRows] = useState([]);
  const [hoursCompareRows, setHoursCompareRows] = useState([]);
  const [timesheetMatrix, setTimesheetMatrix] = useState(null);
  const [approvalsReport, setApprovalsReport] = useState(null);
  const [storageUsage, setStorageUsage] = useState({
    usedBytes: 0,
    quotaBytes: 5 * 1024 * 1024 * 1024,
    quotaPercent: 0,
    breakdown: { drawings: 0, documents: 0, images: 0, archives: 0, trashBytes: 0 }
  });
  const [storageTrash, setStorageTrash] = useState({ folders: [], files: [], total: 0 });

  // Drill-down Modals
  const [projectDrilldown, setProjectDrilldown] = useState(null);
  const [userDrilldown, setUserDrilldown] = useState(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const buildDateParams = useCallback(() => {
    const params = {};
    if (dateRange.startDate) {
      params.from = dateRange.startDate;
    }
    if (dateRange.endDate) {
      params.to = dateRange.endDate;
    }
    return params;
  }, [dateRange]);

  const loadTaskReport = useCallback(async () => {
    setLoading(true);
    const params = buildDateParams();
    try {
      const [projRes, tasksRes, summaryRes, projStatusRes] = await Promise.allSettled([
        projectService.getProjects({ limit: 100 }),
        taskService.getTasks({ limit: 200 }),
        taskService.getTasksSummary(),
        reportService.getProjectsStatus(params)
      ]);

      const projects = projRes.status === 'fulfilled' ? (projRes.value?.data || (Array.isArray(projRes.value) ? projRes.value : [])) : [];
      const allTasks = tasksRes.status === 'fulfilled' ? (tasksRes.value?.data || (Array.isArray(tasksRes.value) ? tasksRes.value : [])) : [];
      const tasks = allTasks.filter((t) => !Array.isArray(t?.tags) || !t.tags.includes('REGISTER'));
      const projStatusRows = projStatusRes.status === 'fulfilled' ? extractArray(projStatusRes.value) : [];

      setRawProjects(projects);
      setRawTasks(tasks);
      setProjectReportRows(projStatusRows);
      if (summaryRes.status === 'fulfilled') setTaskSummary(summaryRes.value);

      const monthBuckets = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        monthBuckets.push({
          key,
          month: dt.toLocaleDateString('en-US', { month: 'short' }),
          planned: 0,
          completed: 0
        });
      }
      tasks.forEach((t) => {
        const refDate = t.dueDate || t.updatedAt || t.createdAt;
        if (!refDate) return;
        const d = new Date(refDate);
        if (Number.isNaN(d.getTime())) return;
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const bucket = monthBuckets.find((b) => b.key === key);
        if (bucket) {
          bucket.planned += 1;
          if (t.status === 'DONE' || t.status === 'COMPLETED' || t.status === 'Completed') bucket.completed += 1;
        }
      });

      setProgressData(monthBuckets.some((b) => b.planned > 0 || b.completed > 0) ? monthBuckets : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load task report'), 'error');
    } finally {
      setLoading(false);
    }
  }, [buildDateParams]);

  const loadTimeLogsReport = useCallback(async () => {
    setLoading(true);
    const params = buildDateParams();
    try {
      const [hrsRes, cmpRes, summaryRes] = await Promise.allSettled([
        reportService.getWorkedHours({ ...params, groupBy: hoursGroupBy }),
        reportService.getHoursCompare(),
        timeService.getTimeSummary()
      ]);
      if (hrsRes.status === 'fulfilled') setHoursRows(extractArray(hrsRes.value));
      if (cmpRes.status === 'fulfilled') setHoursCompareRows(extractArray(cmpRes.value, ['projects', 'rows', 'items', 'data']));
      if (summaryRes.status === 'fulfilled' && summaryRes.value) {
        const ts = summaryRes.value;
        const hrs = Number(ts.monthHours ?? ts.thisMonthHours ?? ((ts.monthMinutes || 0) / 60));
        setMetrics((prev) => ({ ...prev, hoursLoggedText: `${hrs.toFixed(1)}h` }));
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load time logs report'), 'error');
    } finally {
      setLoading(false);
    }
  }, [buildDateParams, hoursGroupBy]);

  const loadStorageReport = useCallback(async () => {
    setLoading(true);
    try {
      const [usageRes, trashRes] = await Promise.allSettled([
        driveService.getUsage(),
        driveService.getTrash()
      ]);
      if (usageRes.status === 'fulfilled' && usageRes.value) {
        setStorageUsage(usageRes.value);
        setMetrics((prev) => ({
          ...prev,
          storageUsedText: formatBytes(Number(usageRes.value.usedBytes || 0))
        }));
      }
      if (trashRes.status === 'fulfilled' && trashRes.value) {
        setStorageTrash(trashRes.value);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load storage report'), 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadConsolidateTaskReport = useCallback(async () => {
    setLoading(true);
    const params = buildDateParams();
    try {
      const [teamRes, projStatusRes, approvalsRes, projRes, tasksRes] = await Promise.allSettled([
        reportService.getUsersPerformance(params),
        reportService.getProjectsStatus(params),
        reportService.getApprovalsReport(params),
        projectService.getProjects({ limit: 100 }),
        taskService.getTasks({ limit: 200 })
      ]);

      if (teamRes.status === 'fulfilled') setTeamPerfRows(extractArray(teamRes.value));
      const projStatusRows = projStatusRes.status === 'fulfilled' ? extractArray(projStatusRes.value) : [];
      setProjectReportRows(projStatusRows);
      if (approvalsRes.status === 'fulfilled') setApprovalsReport(approvalsRes.value);

      const projects = projRes.status === 'fulfilled' ? (projRes.value?.data || (Array.isArray(projRes.value) ? projRes.value : [])) : [];
      const allTasks = tasksRes.status === 'fulfilled' ? (tasksRes.value?.data || (Array.isArray(tasksRes.value) ? tasksRes.value : [])) : [];
      const tasks = allTasks.filter((t) => !Array.isArray(t?.tags) || !t.tags.includes('REGISTER'));
      setRawProjects(projects);
      setRawTasks(tasks);

      let totalBudgetPaise = 0;
      let inProgressSites = 0;
      const typologyMap = {};
      projects.forEach((p) => {
        if (p.budgetPaise) totalBudgetPaise += Number(p.budgetPaise);
        if (p.status === 'IN_PROGRESS' || p.status === 'ACTIVE' || !p.status) inProgressSites++;
        const catName = p.projectCategoryId?.name || p.category?.name || p.category || p.type || 'Architectural';
        if (!typologyMap[catName]) typologyMap[catName] = { count: 0, budgetPaise: 0 };
        typologyMap[catName].count++;
        typologyMap[catName].budgetPaise += Number(p.budgetPaise) || 0;
      });

      const totalBudgetRupees = Math.round(totalBudgetPaise / 100);
      const portfolioValueFormatted =
        totalBudgetRupees >= 10000000
          ? `₹${(totalBudgetRupees / 10000000).toFixed(1)} Cr`
          : totalBudgetRupees >= 100000
            ? `₹${(totalBudgetRupees / 100000).toFixed(1)} L`
            : formatCurrency(totalBudgetRupees);

      const totalTasksFromReport = projStatusRows.reduce((sum, r) => sum + Number(r.totalTasks || 0), 0);
      const completedFromReport = projStatusRows.reduce((sum, r) => sum + Number(r.completedTasks || 0), 0);
      const totalTasks = totalTasksFromReport || tasks.length;
      const completedTasks = totalTasksFromReport > 0
        ? completedFromReport
        : tasks.filter((t) => t.status === 'DONE' || t.status === 'COMPLETED' || t.status === 'Completed').length;
      const deliveryRate = totalTasks > 0 ? `${Math.round((completedTasks / totalTasks) * 100)}%` : '0%';

      const typologyList = Object.entries(typologyMap).map(([name, stat], idx) => ({
        name,
        projects: stat.count,
        value:
          stat.budgetPaise > 0
            ? stat.budgetPaise / 100 >= 10000000
              ? `₹${(stat.budgetPaise / 100 / 10000000).toFixed(1)} Cr`
              : formatCurrency(Math.round(stat.budgetPaise / 100))
            : `${stat.count} Projects`,
        color: ARCH_COLORS[idx % ARCH_COLORS.length]
      }));

      const approvalsData = approvalsRes.status === 'fulfilled' ? approvalsRes.value : null;
      const turnaroundText =
        approvalsData?.avgTurnaroundHours !== undefined
          ? `${Number(approvalsData.avgTurnaroundHours).toFixed(1)}h avg`
          : approvalsData?.avgTurnaroundDays !== undefined
            ? `${approvalsData.avgTurnaroundDays}d avg`
            : `${approvalsData?.summary?.approved ?? approvalsData?.approvedCount ?? 0} Signed`;

      setTypologyData(typologyList);
      setMetrics((prev) => ({
        ...prev,
        portfolioValue: portfolioValueFormatted,
        onTimeDelivery: deliveryRate,
        activeSites: `${inProgressSites} Live Sites`,
        approvalIndex: turnaroundText
      }));
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load consolidated task report'), 'error');
    } finally {
      setLoading(false);
    }
  }, [buildDateParams]);

  const loadConsolidateTimeReport = useCallback(async () => {
    setLoading(true);
    const params = buildDateParams();
    try {
      const [tsRes, hrsRes, cmpRes] = await Promise.allSettled([
        reportService.getHoursTimesheet(params),
        reportService.getWorkedHours({ ...params, groupBy: 'user' }),
        reportService.getHoursCompare()
      ]);
      if (tsRes.status === 'fulfilled') setTimesheetMatrix(tsRes.value);
      if (hrsRes.status === 'fulfilled') setHoursRows(extractArray(hrsRes.value));
      if (cmpRes.status === 'fulfilled') setHoursCompareRows(extractArray(cmpRes.value, ['projects', 'rows', 'items', 'data']));
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load consolidated time report'), 'error');
    } finally {
      setLoading(false);
    }
  }, [buildDateParams]);

  const loadActiveTabReport = useCallback(async () => {
    if (activeTab === 'task') await loadTaskReport();
    else if (activeTab === 'time-logs') await loadTimeLogsReport();
    else if (activeTab === 'storage') await loadStorageReport();
    else if (activeTab === 'consolidate-task') await loadConsolidateTaskReport();
    else if (activeTab === 'consolidate-time') await loadConsolidateTimeReport();
  }, [
    activeTab,
    loadTaskReport,
    loadTimeLogsReport,
    loadStorageReport,
    loadConsolidateTaskReport,
    loadConsolidateTimeReport
  ]);

  useEffect(() => {
    loadActiveTabReport();
  }, [loadActiveTabReport]);

  const handleOpenProjectSummary = async (row) => {
    const projId = row.projectId || row._id || row.id;
    if (!projId) return;
    setProjectDrilldown({ title: row.name || row.projectName || 'Project Summary', data: null });
    setDrillLoading(true);
    try {
      const data = await reportService.getProjectSummary(projId);
      setProjectDrilldown({ title: row.name || row.projectName || 'Project Summary', data });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to fetch project summary'), 'error');
      setProjectDrilldown(null);
    } finally {
      setDrillLoading(false);
    }
  };

  const handleOpenUserTasks = async (row) => {
    const userId = row.userId || row._id || row.id;
    if (!userId) return;
    setUserDrilldown({ name: row.name || row.userName || 'Team Member', data: null });
    setDrillLoading(true);
    try {
      const data = await reportService.getUserPerformanceTasks(userId, buildDateParams());
      setUserDrilldown({ name: row.name || row.userName || 'Team Member', data });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to fetch member task breakdown'), 'error');
      setUserDrilldown(null);
    } finally {
      setDrillLoading(false);
    }
  };

  const handleExportServerCsv = async () => {
    const params = buildDateParams();
    try {
      if (activeTab === 'task') await reportService.exportProjectsStatusCsv(params);
      else if (activeTab === 'consolidate-task') await reportService.exportUsersPerformanceCsv(params);
      else if (activeTab === 'time-logs' || activeTab === 'consolidate-time') {
        await reportService.exportWorkedHoursCsv({ ...params, groupBy: hoursGroupBy });
      }
      showToast('Backend CSV report downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'CSV export failed'), 'error');
    }
  };

  const handleExportExcel = () => {
    if (activeTab === 'task' && projectReportRows.length > 0) {
      downloadExcelWorkbook({
        sheetName: 'Task & Project Status',
        headers: ['Project', 'Code', 'Status', 'Completion (%)', 'Total Tasks', 'Completed', 'Overdue'],
        rows: projectReportRows.map((r) => [
          r.name || r.projectName || '-',
          r.code || r.projectCode || '-',
          r.status || '-',
          r.completionPercent ?? r.progressPercent ?? r.progress ?? 0,
          r.totalTasks ?? 0,
          r.completedTasks ?? 0,
          r.overdueTasks ?? 0
        ]),
        filename: `Task_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      return;
    }

    if (activeTab === 'consolidate-task' && teamPerfRows.length > 0) {
      downloadExcelWorkbook({
        sheetName: 'Consolidate Task Report',
        headers: ['Member', 'Role', 'Assigned', 'Completed', 'On-Time (%)', 'Rejections'],
        rows: teamPerfRows.map((r) => [
          r.name || r.userName || '-',
          r.designation || r.role || '-',
          r.assignedCount ?? r.assigned ?? 0,
          r.completedCount ?? r.completed ?? 0,
          r.onTimeRate ?? r.onTimePercent ?? 0,
          r.rejectionCount ?? r.rejections ?? 0
        ]),
        filename: `Consolidate_Task_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      return;
    }

    if (activeTab === 'storage') {
      const bd = storageUsage.breakdown || {};
      downloadExcelWorkbook({
        sheetName: 'Storage Usage',
        headers: ['Category', 'Size', 'Bytes'],
        rows: [
          ['Total Used', formatBytes(storageUsage.usedBytes || 0), storageUsage.usedBytes || 0],
          ['Quota Limit', formatBytes(storageUsage.quotaBytes || 0), storageUsage.quotaBytes || 0],
          ['Drawings & CAD', formatBytes(bd.drawings || 0), bd.drawings || 0],
          ['Documents & PDFs', formatBytes(bd.documents || 0), bd.documents || 0],
          ['Site & Library Images', formatBytes(bd.images || 0), bd.images || 0],
          ['Archives & ZIPs', formatBytes(bd.archives || 0), bd.archives || 0],
          ['Trash Retention', formatBytes(bd.trashBytes || 0), bd.trashBytes || 0]
        ],
        filename: `Storage_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      return;
    }

    if ((activeTab === 'time-logs' || activeTab === 'consolidate-time') && hoursRows.length > 0) {
      downloadExcelWorkbook({
        sheetName: activeTab === 'consolidate-time' ? 'Consolidate Time' : 'Time Logs',
        headers: ['Name / Project', 'Logs Count', 'Hours Logged'],
        rows: hoursRows.map((hr) => [
          hr.name || hr.userName || hr.projectName || hr.label || 'Entry',
          hr.entriesCount ?? hr.taskCount ?? 0,
          Number(hr.hours ?? hr.totalHours ?? ((hr.totalMinutes || 0) / 60)).toFixed(1)
        ]),
        filename: `Time_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      return;
    }

    downloadExcelWorkbook({
      sheetName: 'Studio Reports',
      headers: ['Metric', 'Count / Share', 'Value'],
      rows: [
        ['Active Portfolio Value', rawProjects.length, metrics.portfolioValue],
        ['Task Completion Velocity', rawTasks.length, metrics.onTimeDelivery],
        ['Active Sites', metrics.activeSites, ''],
        ['Storage Used', metrics.storageUsedText, ''],
        ...typologyData.map((t) => [t.name, t.projects, t.value])
      ],
      filename: `Studio_Report_${new Date().toISOString().slice(0, 10)}.xlsx`
    });
  };

  const approvalRows = extractArray(approvalsReport, ['requests', 'approvals', 'rows', 'items', 'data']);
  const timesheetUsers = extractArray(timesheetMatrix, ['users', 'rows', 'matrix']);
  const totalTimeLogHours = hoursRows.reduce(
    (sum, hr) => sum + Number(hr.hours ?? hr.totalHours ?? ((hr.totalMinutes || 0) / 60)),
    0
  );
  const byStatus = taskSummary?.byStatus || {};

  return (
    <div className="reports-page-container">
      {toast && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 999999 }}>
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      <div className="reports-header-row">
        <div>
          <h1 className="reports-heading">Reports &amp; Practice Analytics</h1>
          <p className="reports-subheading">
            Live task velocity, time logs, cloud storage usage, and consolidated team performance
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadActiveTabReport} disabled={loading}>
            Refresh
          </Button>
          {activeTab === 'consolidate-task' && (
            <Button
              size="sm"
              variant="secondary"
              icon={FileText}
              disabled={loading}
              onClick={async () => {
                try {
                  await reportService.exportApprovalsReportCsv(buildDateParams());
                  showToast('Approvals CSV report downloaded.');
                } catch (err) {
                  showToast(extractErrorMessage(err, 'Approvals CSV export failed'), 'error');
                }
              }}
            >
              Approvals CSV
            </Button>
          )}
          {activeTab !== 'storage' && (
            <Button size="sm" variant="secondary" icon={FileText} onClick={handleExportServerCsv} disabled={loading}>
              Export CSV
            </Button>
          )}
          <Button size="sm" variant="primary" icon={Download} onClick={handleExportExcel} disabled={loading}>
            Export Excel
          </Button>
        </div>
      </div>

      {/* Navigation Tabs + Date Filter */}
      <div className="reports-filters-bar">
        <div className="reports-tabs-bar">
          {REPORT_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={`reports-tab-btn ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => handleSelectTab(t.id)}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== 'storage' && (
          <div className="reports-date-group">
            <DatePicker
              value={dateRange.startDate}
              onChange={(val) => setDateRange((d) => ({ ...d, startDate: val }))}
              placeholder="Start date"
              ariaLabel="Start date"
              maxDate={dateRange.endDate || undefined}
              rangeStart={dateRange.startDate}
              rangeEnd={dateRange.endDate}
              align="right"
            />
            <span>to</span>
            <DatePicker
              value={dateRange.endDate}
              onChange={(val) => setDateRange((d) => ({ ...d, endDate: val }))}
              placeholder="End date"
              ariaLabel="End date"
              minDate={dateRange.startDate || undefined}
              rangeStart={dateRange.startDate}
              rangeEnd={dateRange.endDate}
              align="right"
            />
            {(dateRange.startDate || dateRange.endDate) && (
              <Button size="sm" variant="ghost" onClick={() => setDateRange({ startDate: '', endDate: '' })}>
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: TASK REPORT */}
      {activeTab === 'task' && (
        <>
          <div className="reports-kpi-grid">
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Total Studio Tasks</p>
                <span className="kpi-icon-tile"><CheckSquare size={16} /></span>
              </div>
              <p className="kpi-number">{taskSummary?.totalTasks ?? rawTasks.length}</p>
              <span className="kpi-trend neutral">Across {rawProjects.length} projects</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">To Do / Queued</p>
                <span className="kpi-icon-tile is-warm"><Clock size={16} /></span>
              </div>
              <p className="kpi-number">{byStatus.TODO ?? rawTasks.filter((t) => t.status === 'TODO').length}</p>
              <span className="kpi-trend neutral">Pending start</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">In Progress / Review</p>
                <span className="kpi-icon-tile is-amber"><Layers size={16} /></span>
              </div>
              <p className="kpi-number" style={{ color: '#B4690E' }}>
                {(byStatus.IN_PROGRESS || 0) + (byStatus.IN_REVIEW || 0) ||
                  rawTasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW').length}
              </p>
              <span className="kpi-trend neutral">Active execution</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Completed</p>
                <span className="kpi-icon-tile is-green"><ArrowUpRight size={16} /></span>
              </div>
              <p className="kpi-number" style={{ color: '#1F6B41' }}>
                {byStatus.COMPLETED ?? rawTasks.filter((t) => t.status === 'DONE' || t.status === 'COMPLETED' || t.status === 'Completed').length}
              </p>
              <span className="kpi-trend positive">Delivered tasks</span>
            </div>
          </div>

          <div className="report-chart-card">
            <div className="chart-header-row">
              <div className="chart-header">
                <h3 className="chart-title">Milestones: Scheduled vs Completed</h3>
                <span className="chart-sub">Monthly delivery velocity across last 6 months</span>
              </div>
              <span className="chart-badge-tag">6-Month Trend</span>
            </div>
            <div style={{ height: '248px', width: '100%', marginTop: '14px' }}>
              {progressData.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#8C847A', textAlign: 'center' }}>
                  <BarChart3 size={28} style={{ color: '#B08D57', opacity: 0.7, marginBottom: '6px' }} />
                  <span style={{ fontSize: '13px', fontWeight: 500, color: '#4A443E' }}>No task delivery velocity data</span>
                  <span style={{ fontSize: '11.5px', marginTop: '2px' }}>Create and deliver milestone tasks to see monthly trends</span>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progressData} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDE8E0" />
                    <XAxis dataKey="month" stroke="#D5CCC0" tick={{ fill: '#6E6256', fontSize: 11.5 }} />
                    <YAxis allowDecimals={false} stroke="#D5CCC0" tick={{ fill: '#6E6256', fontSize: 11.5 }} />
                    <Tooltip
                      cursor={{ fill: 'rgba(123, 111, 98, 0.06)' }}
                      contentStyle={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #DFD7CC', fontSize: '12px', boxShadow: '0 4px 12px rgba(30, 26, 23, 0.08)' }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                      formatter={(val) => <span style={{ color: '#4A4036', fontWeight: 500 }}>{val}</span>}
                    />
                    <Bar dataKey="planned" name="Scheduled Tasks" fill="#D8CFC2" radius={[4, 4, 0, 0]} maxBarSize={56} />
                    <Bar dataKey="completed" name="Completed" fill="#6F6254" radius={[4, 4, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="reports-table-card">
            <div className="reports-table-head">
              <h3 className="chart-title">Project Task Status Breakdown</h3>
              <span className="chart-badge-tag">{projectReportRows.length} Projects</span>
            </div>
            <div className="reports-table-scroll">
              <table className="reports-data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Code</th>
                    <th>Status</th>
                    <th>Completion</th>
                    <th>Total Tasks</th>
                    <th>Completed</th>
                    <th>Overdue</th>
                    <th style={{ textAlign: 'right' }}>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: '#7B6F62' }}>Loading Project Task report...</td></tr>
                  ) : projectReportRows.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: '#7B6F62' }}>No project task report data available for this range.</td></tr>
                  ) : (
                    projectReportRows.map((row, idx) => {
                      const pct = Math.min(100, Math.max(0, Number(row.completionPercent ?? row.progressPercent ?? row.progress ?? 0)));
                      const overdue = Number(row.overdueTasks ?? 0);
                      return (
                        <tr key={row.projectId || row._id || idx} className="is-clickable" onClick={() => handleOpenProjectSummary(row)}>
                          <td><strong>{row.name || row.projectName || 'Project'}</strong></td>
                          <td><span className="card-code-pill">{row.code || row.projectCode || '-'}</span></td>
                          <td><Badge variant={String(row.status).includes('DONE') || String(row.status).includes('COMPLETED') ? 'success' : 'neutral'}>{row.status || 'ACTIVE'}</Badge></td>
                          <td>
                            <div className="reports-completion-wrap">
                              <div className="reports-completion-track">
                                <div className="reports-completion-fill" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="reports-completion-val">{pct}%</span>
                            </div>
                          </td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{row.totalTasks ?? 0}</td>
                          <td style={{ color: '#1F6B41', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{row.completedTasks ?? 0}</td>
                          <td style={{ color: overdue > 0 ? '#B42318' : '#7B6F62', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{overdue}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="reports-action-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProjectSummary(row);
                              }}
                            >
                              <Eye size={13.5} />
                              <span>Summary</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: TIME LOGS */}
      {activeTab === 'time-logs' && (
        <>
          <div className="reports-kpi-grid">
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Logged Hours (Range)</p>
                <span className="kpi-icon-tile"><Clock size={16} /></span>
              </div>
              <p className="kpi-number">{totalTimeLogHours.toFixed(1)} hrs</p>
              <span className="kpi-trend neutral">Across {hoursRows.length} entries</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Monthly Studio Hours</p>
                <span className="kpi-icon-tile is-green"><ArrowUpRight size={16} /></span>
              </div>
              <p className="kpi-number">{metrics.hoursLoggedText}</p>
              <span className="kpi-trend positive">Tracked time entries</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Projects Tracked</p>
                <span className="kpi-icon-tile is-warm"><FolderKanban size={16} /></span>
              </div>
              <p className="kpi-number">{hoursCompareRows.length}</p>
              <span className="kpi-trend neutral">Estimated vs actual</span>
            </div>
          </div>

          <div className="reports-charts-grid">
            <div className="report-chart-card">
              <div className="chart-header" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 className="chart-title">Worked Hours Breakdown</h3>
                  <span className="chart-sub">Grouped dynamically by team member or project</span>
                </div>
                <div className="reports-sub-pill-toggle">
                  <button type="button" className={`reports-sub-pill-btn ${hoursGroupBy === 'user' ? 'active' : ''}`} onClick={() => setHoursGroupBy('user')}>
                    By User
                  </button>
                  <button type="button" className={`reports-sub-pill-btn ${hoursGroupBy === 'project' ? 'active' : ''}`} onClick={() => setHoursGroupBy('project')}>
                    By Project
                  </button>
                </div>
              </div>

              <div className="typology-breakdown-list">
                {hoursRows.length === 0 ? (
                  <p
                    style={{
                      fontSize: '13px',
                      color: '#7B6F62',
                      padding: '28px 16px',
                      margin: 0,
                      textAlign: 'center',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minHeight: '140px',
                      width: '100%'
                    }}
                  >
                    No worked hours logged for the selected range.
                  </p>
                ) : (
                  hoursRows.map((hr, idx) => (
                    <div key={hr.id || hr._id || idx} className="typology-row">
                      <div className="typology-row-left">
                        <span className="typology-color-dot" style={{ backgroundColor: ARCH_COLORS[idx % ARCH_COLORS.length] }} />
                        <div>
                          <p className="typology-name">{hr.name || hr.userName || hr.projectName || hr.label || 'Entry'}</p>
                          <p className="typology-count">{hr.entriesCount ?? hr.taskCount ?? 0} logs</p>
                        </div>
                      </div>
                      <div className="typology-val">{Number(hr.hours ?? hr.totalHours ?? ((hr.totalMinutes || 0) / 60)).toFixed(1)} hrs</div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="report-chart-card">
              <div className="chart-header">
                <h3 className="chart-title">Estimated vs Actual Hours</h3>
                <span className="chart-sub">Project effort variance across active sites</span>
              </div>
              <div style={{ height: '240px', width: '100%', marginTop: '12px' }}>
                {hoursCompareRows.length === 0 ? (
                  <p style={{ fontSize: '12.5px', color: '#7B6F62', padding: '24px 0', textAlign: 'center' }}>No estimated vs actual comparison data yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hoursCompareRows.map((r) => ({
                      name: (r.projectName || r.name || 'Project').slice(0, 14),
                      estimated: Number(r.estimatedHours ?? r.estimated ?? 0),
                      actual: Number(r.actualHours ?? r.loggedHours ?? r.actual ?? 0)
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(183, 175, 166, 0.3)" />
                      <XAxis dataKey="name" stroke="#B7AFA6" tick={{ fill: '#756E67', fontSize: 11 }} />
                      <YAxis stroke="#B7AFA6" tick={{ fill: '#756E67', fontSize: 11 }} />
                      <Tooltip
                        cursor={{ fill: 'rgba(123, 111, 98, 0.06)' }}
                        contentStyle={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #DFD7CC', fontSize: '12px' }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: '12px' }}
                        formatter={(val) => <span style={{ color: '#4A4036', fontWeight: 500 }}>{val}</span>}
                      />
                      <Bar dataKey="estimated" name="Estimated Hrs" fill="#D8CFC2" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="actual" name="Logged Hrs" fill="#6F6254" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* TAB 3: STORAGE REPORT */}
      {activeTab === 'storage' && (
        <>
          <div className="reports-kpi-grid">
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Total Storage Used</p>
                <span className="kpi-icon-tile"><HardDrive size={16} /></span>
              </div>
              <p className="kpi-number">{formatBytes(storageUsage.usedBytes || 0)}</p>
              <span className="kpi-trend neutral">of {formatBytes(storageUsage.quotaBytes || 0)}</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Quota Utilization</p>
                <span className={`kpi-icon-tile ${Number(storageUsage.quotaPercent) > 85 ? 'is-amber' : 'is-green'}`}>
                  <BarChart3 size={16} />
                </span>
              </div>
              <p className="kpi-number" style={{ color: Number(storageUsage.quotaPercent) > 85 ? '#B4690E' : '#1F6B41' }}>
                {Number(storageUsage.quotaPercent || 0).toFixed(1)}%
              </p>
              <span className="kpi-trend neutral">Live firm cloud drive quota</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Trash Retention Usage</p>
                <span className="kpi-icon-tile is-warm"><Layers size={16} /></span>
              </div>
              <p className="kpi-number">{formatBytes(storageUsage.breakdown?.trashBytes || 0)}</p>
              <span className="kpi-trend neutral">{storageTrash.total || ((storageTrash.files?.length || 0) + (storageTrash.folders?.length || 0))} items in trash</span>
            </div>
          </div>

          <div className="report-chart-card">
            <div className="chart-header-row">
              <div className="chart-header">
                <h3 className="chart-title">Storage Distribution by File Type</h3>
                <span className="chart-sub">Cloud Drive breakdown across CAD/drawings, documents, images, and archives</span>
              </div>
              <span className="chart-badge-tag">
                {formatBytes(storageUsage.usedBytes || 0)} / {formatBytes(storageUsage.quotaBytes || 0)}
              </span>
            </div>
            {(() => {
              const bd = storageUsage.breakdown || {};
              const totalUsed = Math.max(0, Number(storageUsage.usedBytes || 0));
              const quotaBytes = Math.max(0, Number(storageUsage.quotaBytes || 0));
              const freeBytes = Math.max(0, quotaBytes - totalUsed);

              const baseCategories = [
                {
                  label: 'Drawings & CAD Sheets',
                  hint: 'DWG, DXF, RVT & blueprints',
                  bytes: Number(bd.drawings || 0),
                  color: '#6F6254',
                  tint: '#F2EDE5',
                  Icon: Layers
                },
                {
                  label: 'Documents & PDFs',
                  hint: 'Contracts, BOQs & specs',
                  bytes: Number(bd.documents || 0),
                  color: '#B08D57',
                  tint: '#F9F2E6',
                  Icon: FileText
                },
                {
                  label: 'Site & Material Images',
                  hint: 'Renders, site photos & refs',
                  bytes: Number(bd.images || 0),
                  color: '#1F6B41',
                  tint: '#EBF5EF',
                  Icon: ImageIcon
                },
                {
                  label: 'Archives & Packages',
                  hint: 'ZIP bundles & deliverables',
                  bytes: Number(bd.archives || 0),
                  color: '#4A443E',
                  tint: '#EFECE8',
                  Icon: Archive
                },
                {
                  label: 'Soft-Deleted Trash',
                  hint: 'Pending cleanup & recovery',
                  bytes: Number(bd.trashBytes || 0),
                  color: '#B42318',
                  tint: '#FCEEEE',
                  Icon: Trash2
                }
              ];

              const categorizedSum = baseCategories.reduce((s, c) => s + c.bytes, 0);
              const otherBytes = Math.max(0, totalUsed - categorizedSum);
              const categories =
                otherBytes > 0
                  ? [
                      ...baseCategories,
                      {
                        label: 'Other Files',
                        hint: 'Uncategorized & system assets',
                        bytes: otherBytes,
                        color: '#9A8E7F',
                        tint: '#F4F1EC',
                        Icon: HardDrive
                      }
                    ]
                  : baseCategories;

              const usedSlices = categories
                .filter((c) => c.bytes > 0)
                .map((c) => ({ name: c.label, value: c.bytes, color: c.color }));

              const donutData =
                usedSlices.length > 0
                  ? freeBytes > 0
                    ? [...usedSlices, { name: 'Available Space', value: freeBytes, color: '#EFEAE2' }]
                    : usedSlices
                  : [{ name: 'Available Space', value: 1, color: '#EFEAE2' }];

              const usedPctLabel =
                quotaBytes > 0
                  ? totalUsed > 0 && (totalUsed / quotaBytes) * 100 < 0.1
                    ? '<0.1%'
                    : `${((totalUsed / quotaBytes) * 100).toFixed(1)}%`
                  : '0%';

              return (
                <div className="storage-overview-layout">
                  <div className="storage-donut-panel">
                    <div className="storage-donut-wrap">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={donutData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={64}
                            outerRadius={82}
                            startAngle={90}
                            endAngle={-270}
                            paddingAngle={usedSlices.length > 0 && freeBytes > 0 ? 1.5 : 0}
                            stroke="none"
                            isAnimationActive={false}
                          >
                            {donutData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val, name) => [
                              usedSlices.length === 0 ? formatBytes(quotaBytes) : formatBytes(val),
                              name
                            ]}
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              border: '1px solid #E2DAD0',
                              borderRadius: '8px',
                              fontSize: '12px',
                              boxShadow: '0 8px 20px rgba(30, 26, 23, 0.08)'
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="storage-donut-center">
                        <span className="storage-donut-val">{formatBytes(totalUsed)}</span>
                        <span className="storage-donut-sub">of {formatBytes(quotaBytes)}</span>
                        <span className="storage-donut-pct">{usedPctLabel} used</span>
                      </div>
                    </div>

                    <div className="storage-donut-legend">
                      <div className="storage-donut-legend-item">
                        <span className="storage-donut-dot" style={{ backgroundColor: '#6F6254' }} />
                        <span>Used</span>
                        <strong>{formatBytes(totalUsed)}</strong>
                      </div>
                      <div className="storage-donut-legend-item">
                        <span className="storage-donut-dot" style={{ backgroundColor: '#E5DFD5' }} />
                        <span>Free</span>
                        <strong>{formatBytes(freeBytes)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="storage-breakdown-list">
                    <div className="storage-breakdown-head">
                      <span>Category</span>
                      <span>Usage</span>
                      <span style={{ textAlign: 'right' }}>Size</span>
                    </div>
                    {categories.map((cat) => {
                      const pct = totalUsed > 0 ? Math.round((cat.bytes / totalUsed) * 100) : 0;
                      const CatIcon = cat.Icon;
                      return (
                        <div key={cat.label} className="storage-breakdown-row">
                          <div className="storage-row-cat">
                            <span
                              className="storage-row-icon"
                              style={{ backgroundColor: cat.tint, color: cat.color }}
                            >
                              <CatIcon size={15} />
                            </span>
                            <div className="storage-row-text">
                              <span className="storage-row-title">{cat.label}</span>
                              <span className="storage-row-hint">{cat.hint}</span>
                            </div>
                          </div>

                          <div className="storage-row-bar-col">
                            <div className="storage-row-bar-bg">
                              <div
                                className="storage-row-bar-fill"
                                style={{
                                  width: `${cat.bytes > 0 ? Math.max(4, pct) : 0}%`,
                                  backgroundColor: cat.color
                                }}
                              />
                            </div>
                            <span className="storage-row-pct">{pct}%</span>
                          </div>

                          <div className="storage-row-size">{formatBytes(cat.bytes)}</div>
                        </div>
                      );
                    })}
                    <div className="storage-breakdown-footer">
                      <span className="storage-footer-label">
                        <span className="storage-donut-dot" style={{ backgroundColor: '#1F6B41' }} />
                        Available Cloud Space
                      </span>
                      <strong className="storage-footer-val">{formatBytes(freeBytes)}</strong>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </>
      )}

      {/* TAB 4: CONSOLIDATE TASK */}
      {activeTab === 'consolidate-task' && (
        <>
          <div className="reports-kpi-grid">
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Active Portfolio Value</p>
                <span className="kpi-icon-tile is-green"><ArrowUpRight size={16} /></span>
              </div>
              <p className="kpi-number">{metrics.portfolioValue}</p>
              <span className="kpi-trend positive">{rawProjects.length} Studio Projects</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Task Completion Velocity</p>
                <span className="kpi-icon-tile"><CheckSquare size={16} /></span>
              </div>
              <p className="kpi-number">{metrics.onTimeDelivery}</p>
              <span className="kpi-trend positive">{rawTasks.length} Tracked Deliverables</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Client Approval Turnaround</p>
                <span className="kpi-icon-tile is-amber"><FileCheck2 size={16} /></span>
              </div>
              <p className="kpi-number">{metrics.approvalIndex}</p>
              <span className="kpi-trend neutral">{approvalsReport?.summary?.pending ?? approvalsReport?.pendingCount ?? 0} Pending Sign-Off</span>
            </div>
            <div className="kpi-card">
              <div className="kpi-card-top">
                <p className="kpi-label">Active Project Sites</p>
                <span className="kpi-icon-tile is-warm"><FolderKanban size={16} /></span>
              </div>
              <p className="kpi-number">{metrics.activeSites}</p>
              <span className="kpi-trend neutral">Consolidated across firm</span>
            </div>
          </div>

          <div className="reports-table-card">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #E5DFD5' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>Consolidated Team Task Performance</h3>
            </div>
            <div className="reports-table-scroll">
              <table className="reports-data-table">
                <thead>
                  <tr>
                    <th>Team Member</th>
                    <th>Role / Designation</th>
                    <th>Assigned</th>
                    <th>Completed</th>
                    <th>On-Time Rate</th>
                    <th>Review Rejections</th>
                    <th style={{ textAlign: 'right' }}>Tasks</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#7B6F62' }}>Loading Consolidated Task report...</td></tr>
                  ) : teamPerfRows.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#7B6F62' }}>No team performance metrics recorded yet.</td></tr>
                  ) : (
                    teamPerfRows.map((row, idx) => (
                      <tr key={row.userId || row._id || idx} className="is-clickable" onClick={() => handleOpenUserTasks(row)}>
                        <td>
                          <strong>{row.name || row.userName || 'Team Member'}</strong>
                          {row.email && <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{row.email}</div>}
                        </td>
                        <td>{row.designation || row.role || 'Architect'}</td>
                        <td>{row.assignedCount ?? row.assigned ?? 0}</td>
                        <td style={{ color: '#18794E', fontWeight: 600 }}>{row.completedCount ?? row.completed ?? 0}</td>
                        <td><strong>{row.onTimeRate ?? row.onTimePercent ?? 0}%</strong></td>
                        <td style={{ color: (row.rejectionCount ?? row.rejections ?? 0) > 0 ? '#8C3710' : '#7B6F62' }}>{row.rejectionCount ?? row.rejections ?? 0}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="reports-action-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenUserTasks(row);
                            }}
                          >
                            <Eye size={13.5} />
                            <span>Drill-Down</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {approvalRows.length > 0 && (
            <div className="reports-table-card">
              <div style={{ padding: '14px 16px', borderBottom: '1px solid #E5DFD5' }}>
                <h3 className="chart-title" style={{ margin: 0 }}>Consolidated Client Approval Log</h3>
              </div>
              <div className="reports-table-scroll">
                <table className="reports-data-table">
                  <thead>
                    <tr>
                      <th>Request</th>
                      <th>Project</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Decided</th>
                      <th>Turnaround</th>
                    </tr>
                  </thead>
                  <tbody>
                    {approvalRows.map((row, idx) => (
                      <tr key={row._id || row.id || idx}>
                        <td><strong>{row.title || row.requestNumber || 'Approval Package'}</strong></td>
                        <td>{row.projectName || row.project?.name || '-'}</td>
                        <td><Badge variant={row.status === 'APPROVED' ? 'success' : row.status === 'REJECTED' ? 'danger' : 'warning'}>{row.status || 'PENDING'}</Badge></td>
                        <td>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '-'}</td>
                        <td>{row.decidedAt ? new Date(row.decidedAt).toLocaleDateString() : '—'}</td>
                        <td>{row.turnaroundHours !== undefined ? `${Number(row.turnaroundHours).toFixed(1)}h` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 5: CONSOLIDATE TIME */}
      {activeTab === 'consolidate-time' && (
        <>
          <div className="reports-table-card">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #E5DFD5' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>Consolidated Daily Timesheet Matrix (Users × Dates)</h3>
            </div>
            <div className="reports-table-scroll">
              <table className="reports-data-table">
                <thead>
                  <tr>
                    <th>Team Member</th>
                    {(timesheetMatrix?.dates || []).slice(0, 14).map((dt) => (
                      <th key={dt}>{dt.slice(5)}</th>
                    ))}
                    <th>Total Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={16} style={{ textAlign: 'center', padding: '28px', color: '#7B6F62' }}>Loading Consolidated Time matrix...</td></tr>
                  ) : timesheetUsers.length === 0 ? (
                    <tr><td colSpan={16} style={{ textAlign: 'center', padding: '28px', color: '#7B6F62' }}>No timesheet matrix entries found for this period.</td></tr>
                  ) : (
                    timesheetUsers.map((uRow, idx) => (
                      <tr key={uRow.userId || idx}>
                        <td><strong>{uRow.name || uRow.userName || 'Member'}</strong></td>
                        {(timesheetMatrix?.dates || []).slice(0, 14).map((dt) => {
                          const cell = uRow.byDate?.[dt] ?? uRow.days?.[dt] ?? 0;
                          return <td key={dt}>{Number(cell) > 0 ? `${Number(cell).toFixed(1)}h` : '—'}</td>;
                        })}
                        <td><strong>{Number(uRow.totalHours ?? ((uRow.totalMinutes || 0) / 60)).toFixed(1)}h</strong></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="reports-table-card">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #E5DFD5' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>Project Effort Consolidation (Estimated vs Logged)</h3>
            </div>
            <div className="reports-table-scroll">
              <table className="reports-data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Estimated Hours</th>
                    <th>Logged Hours</th>
                    <th>Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {hoursCompareRows.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: '#7B6F62' }}>No consolidated project time comparison recorded yet.</td></tr>
                  ) : (
                    hoursCompareRows.map((r, idx) => {
                      const est = Number(r.estimatedHours ?? r.estimated ?? 0);
                      const act = Number(r.actualHours ?? r.loggedHours ?? r.actual ?? 0);
                      const variance = act - est;
                      return (
                        <tr key={r.projectId || idx}>
                          <td><strong>{r.projectName || r.name || 'Project'}</strong></td>
                          <td>{est.toFixed(1)}h</td>
                          <td><strong>{act.toFixed(1)}h</strong></td>
                          <td style={{ color: variance > 0 ? '#8C3710' : '#18794E', fontWeight: 600 }}>
                            {variance > 0 ? `+${variance.toFixed(1)}h` : `${variance.toFixed(1)}h`}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal: Project Summary Drill-Down (GET /reports/projects/{id}/summary) */}
      <Modal
        isOpen={Boolean(projectDrilldown)}
        onClose={() => setProjectDrilldown(null)}
        title={`Project Summary — ${projectDrilldown?.title || ''}`}
        size="md"
      >
        {drillLoading ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#7B6F62' }}>Loading project summary...</div>
        ) : projectDrilldown?.data ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
            <div className="reports-kpi-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
              <div className="kpi-card" style={{ padding: '12px' }}>
                <span className="kpi-label">Total Logged Hours</span>
                <strong style={{ fontSize: '18px' }}>{Number(projectDrilldown.data.totalHours ?? projectDrilldown.data.loggedHours ?? 0).toFixed(1)}h</strong>
              </div>
              <div className="kpi-card" style={{ padding: '12px' }}>
                <span className="kpi-label">Stage Completion</span>
                <strong style={{ fontSize: '18px', color: '#18794E' }}>{projectDrilldown.data.completionPercent ?? projectDrilldown.data.progress ?? 0}%</strong>
              </div>
            </div>
            {Array.isArray(projectDrilldown.data.stages) && projectDrilldown.data.stages.length > 0 && (
              <div>
                <h4 style={{ margin: '0 0 6px', fontSize: '13px' }}>Stages ({projectDrilldown.data.stages.length})</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {projectDrilldown.data.stages.map((st, idx) => (
                    <div key={st._id || idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#FAF8F5', border: '1px solid #E5DFD5', borderRadius: '6px' }}>
                      <span>{st.name}</span>
                      <Badge variant={st.status === 'DONE' || st.status === 'COMPLETED' ? 'success' : 'neutral'}>{st.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Modal: User Performance Tasks Drill-Down (GET /reports/users/{id}/performance/tasks) */}
      <Modal
        isOpen={Boolean(userDrilldown)}
        onClose={() => setUserDrilldown(null)}
        title={`Task Breakdown — ${userDrilldown?.name || ''}`}
        size="lg"
      >
        {drillLoading ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#7B6F62' }}>Loading member task breakdown...</div>
        ) : (
          <div className="reports-table-scroll">
            <table className="reports-data-table">
              <thead>
                <tr>
                  <th>Task Title</th>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {extractArray(userDrilldown?.data, ['tasks', 'rows', 'items', 'data']).length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: '#7B6F62' }}>No tasks recorded in this breakdown.</td></tr>
                ) : (
                  extractArray(userDrilldown?.data, ['tasks', 'rows', 'items', 'data']).map((t, idx) => (
                    <tr key={t._id || t.id || idx}>
                      <td><strong>{t.title}</strong></td>
                      <td>{t.projectName || t.project?.name || '-'}</td>
                      <td><Badge variant={(t.status === 'DONE' || t.status === 'COMPLETED') ? 'success' : 'neutral'}>{t.status}</Badge></td>
                      <td>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* <FullReportsExportsPanel /> */}
    </div>
  );
}
export default ReportsPage;
