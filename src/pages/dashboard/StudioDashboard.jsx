import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  Folder,
  FolderPlus,
  Building2,
  CheckCircle2,
  Users,
  AlertTriangle,
  RefreshCw,
  Calendar,
  BarChart2,
  Zap,
  TrendingUp,
  History,
  CalendarDays,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  CheckSquare,
  FileBarChart2,
  FileCheck2,
  Bell,
  Plus,
  Check
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useGreeting } from '../../hooks/useGreeting';
import { SegmentedToggle } from '../../components/common/SegmentedToggle/SegmentedToggle';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { IconButton } from '../../components/common/IconButton/IconButton';
import { Skeleton } from '../../components/common/Skeleton/Skeleton';
import { ErrorState } from '../../components/common/ErrorState/ErrorState';
import { ProjectModal } from '../../components/projects/ProjectModal/ProjectModal';
import { TaskModal } from '../../components/tasks/TaskModal/TaskModal';
import { dashboardService } from '../../services/dashboardService';
import { logService } from '../../services/logService';
import { DASHBOARD_SCOPES } from '../../constants/enums';
import { MESSAGES } from '../../constants/messages';
import { ROUTES } from '../../constants/routes';
import './DashboardPage.css';

const PROJECT_OVERVIEW_COLORS = {
  Completed: '#27784C',
  'In Progress': '#B89A74',
  'Not Started': '#9F6B54',
  'On Hold': '#2E2925'
};

const TASK_STATUS_COLORS = {
  Completed: '#27784C',
  'In Progress': '#D8C0A2',
  'To Do': '#8C8277'
};

function DashboardSelect({ value, options, onChange, ariaLabel }) {
  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  return (
    <Dropdown
      align="right"
      menuClassName="dash-filter-dropdown-menu"
      trigger={({ isOpen }) => (
        <button
          type="button"
          className={`dash-select-pill-trigger ${isOpen ? 'is-open' : ''}`}
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <span>{selectedOption?.label}</span>
          <ChevronDown
            size={13}
            className={`dash-select-caret ${isOpen ? 'is-open' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}
    >
      <div className="dash-filter-options" role="listbox" aria-label={ariaLabel}>
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`dash-filter-option ${isSelected ? 'is-selected' : ''}`}
              onClick={() => onChange(opt.value)}
            >
              <span>{opt.label}</span>
              {isSelected && <Check size={13} strokeWidth={2.3} className="dash-filter-check" />}
            </button>
          );
        })}
      </div>
    </Dropdown>
  );
}

function formatActivityTitle(raw) {
  if (!raw) return 'Studio update';
  const str = String(raw).trim();
  if (!str) return 'Studio update';
  if (/^[A-Z0-9_]+$/.test(str)) {
    return str
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatRelativeTime(dateInput) {
  if (!dateInput) return 'Recently';
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return 'Recently';
  const diffMs = Date.now() - ts;
  if (diffMs < 0) return 'Scheduled';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins} mins ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getDueBadge(dueDateRaw) {
  if (!dueDateRaw) {
    return { label: 'Planned', tone: 'neutral', rank: 9999 };
  }
  const due = new Date(dueDateRaw);
  if (Number.isNaN(due.getTime())) {
    return { label: 'Planned', tone: 'neutral', rank: 9999 };
  }
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
  const diffDays = Math.round((dueDay - startToday) / 86400000);

  if (diffDays < 0) return { label: 'Overdue', tone: 'danger', rank: diffDays };
  if (diffDays === 0) return { label: 'Today', tone: 'rose', rank: 0 };
  if (diffDays === 1) return { label: 'Tomorrow', tone: 'amber', rank: 1 };
  if (diffDays <= 7) return { label: `In ${diffDays} days`, tone: 'neutral', rank: diffDays };
  return {
    label: due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    tone: 'neutral',
    rank: diffDays
  };
}

function KpiSparkline({ id, stroke, variant = 'steady' }) {
  const paths = {
    projects: {
      line: 'M 0 34 C 30 33, 52 29, 78 24 C 106 18, 128 31, 154 21 C 178 12, 198 11, 220 18',
      fill: 'M 0 34 C 30 33, 52 29, 78 24 C 106 18, 128 31, 154 21 C 178 12, 198 11, 220 18 L 220 46 L 0 46 Z'
    },
    deliverables: {
      line: 'M 0 36 C 34 35, 62 32, 92 26 C 122 20, 144 31, 168 18 C 188 7, 204 12, 220 20',
      fill: 'M 0 36 C 34 35, 62 32, 92 26 C 122 20, 144 31, 168 18 C 188 7, 204 12, 220 20 L 220 46 L 0 46 Z'
    },
    capacity: {
      line: 'M 0 35 C 32 34, 58 28, 86 27 C 114 26, 134 33, 160 22 C 184 12, 202 10, 220 16',
      fill: 'M 0 35 C 32 34, 58 28, 86 27 C 114 26, 134 33, 160 22 C 184 12, 202 10, 220 16 L 220 46 L 0 46 Z'
    },
    overdue: {
      line: 'M 0 35 C 36 35, 68 33, 102 31 C 132 29, 156 26, 184 19 C 200 15, 210 17, 220 21',
      fill: 'M 0 35 C 36 35, 68 33, 102 31 C 132 29, 156 26, 184 19 C 200 15, 210 17, 220 21 L 220 46 L 0 46 Z'
    }
  };
  const chosen = paths[variant] || paths.projects;
  const gradId = `kpiSpark-${id}`;

  return (
    <svg
      className="kpi-sparkline-svg"
      viewBox="0 0 220 46"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={chosen.fill} fill={`url(#${gradId})`} />
      <path d={chosen.line} fill="none" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

function DashboardChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="dash-chart-tooltip">
      {label && <div className="dash-tooltip-title">{label}</div>}
      <div className="dash-tooltip-list">
        {payload.map((entry, i) => (
          <div key={i} className="dash-tooltip-row">
            <span
              className="dash-tooltip-dot"
              style={{ backgroundColor: entry.color || entry.fill || entry.payload?.color || '#7B6F62' }}
            />
            <span className="dash-tooltip-name">{entry.name}:</span>
            <strong className="dash-tooltip-val">
              {entry.value}
              {suffix}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StudioDashboard() {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const greeting = useGreeting(user?.firstName || 'Principal');

  const [scope, setScope] = useState(DASHBOARD_SCOPES.USER);
  const [overviewFilter, setOverviewFilter] = useState('all'); // 'all' | 'month'
  const [overviewRange, setOverviewRange] = useState('6m'); // '6m' | '12m'
  const [perfFilter, setPerfFilter] = useState('6m'); // '6m' | '12m'
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  const [activityFeed, setActivityFeed] = useState([]);
  const [approvalPendingCount, setApprovalPendingCount] = useState(0);

  const [metrics, setMetrics] = useState({
    projects: [],
    tasks: [],
    invoices: [],
    activeProjects: 0,
    completedProjects: 0,
    notStartedProjects: 0,
    totalProjects: 0,
    pendingTasks: 0,
    completedTasks: 0,
    inReviewTasks: 0,
    overdueTasks: 0,
    totalTasks: 0,
    seatsUsed: 1,
    seatLimit: 10,
    plan: 'FREE',
    storageUsedGB: 0,
    storageQuotaGB: 5
  });

  const canViewTeamScope = hasPermission('dashboard:team_scope');
  const scopeOptions = [
    { label: MESSAGES.DASHBOARD.USER_SCOPE, value: DASHBOARD_SCOPES.USER },
    ...(canViewTeamScope ? [{ label: MESSAGES.DASHBOARD.TEAM_SCOPE, value: DASHBOARD_SCOPES.TEAM }] : [])
  ];

  const currentUserId = user?.id || user?._id || null;

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, approvalsRes, activityRes] = await Promise.allSettled([
        dashboardService.getSummaryMetrics(scope, currentUserId),
        dashboardService.getWidgetData('approval-pending', scope),
        logService.getTeamActivity({ limit: 8 }).catch(() => [])
      ]);

      if (summaryRes.status === 'fulfilled' && summaryRes.value) {
        setMetrics(summaryRes.value);
      }
      if (approvalsRes.status === 'fulfilled' && approvalsRes.value) {
        setApprovalPendingCount(Number(approvalsRes.value.totalCount) || 0);
      }
      if (activityRes.status === 'fulfilled' && Array.isArray(activityRes.value)) {
        setActivityFeed(activityRes.value);
      }
    } catch {
      setError(MESSAGES.APP.NETWORK_ERROR);
    } finally {
      setLoading(false);
    }
  }, [scope, currentUserId]);

  useEffect(() => {
    fetchDashboardData();
    const handleEntityCreated = () => {
      fetchDashboardData();
    };
    window.addEventListener('mm:entity-created', handleEntityCreated);
    return () => {
      window.removeEventListener('mm:entity-created', handleEntityCreated);
    };
  }, [fetchDashboardData]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    fetchDashboardData();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const todayFormatted = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return '';
    }
  }, []);

  // 1. Project Overview Multi-Series Line Trend & Summary Breakdown (from live metrics.projects)
  const projectOverview = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const list = (metrics.projects || []).filter((p) => {
      if (!p) return false;
      if (overviewFilter === 'month') {
        const dt = p.updatedAt || p.startDate || p.createdAt;
        if (!dt) return true;
        const ms = new Date(dt).getTime();
        return !Number.isNaN(ms) && ms >= monthStart;
      }
      return true;
    });

    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let onHold = 0;

    list.forEach((p) => {
      const st = String(p.status || 'IN_PROGRESS').toUpperCase();
      if (st === 'COMPLETED' || st === 'DONE') completed += 1;
      else if (st === 'NOT_STARTED') notStarted += 1;
      else if (st === 'ON_HOLD') onHold += 1;
      else inProgress += 1;
    });

    const total = list.length;
    const denom = Math.max(1, total);
    const activePct = total > 0 ? Math.round(((inProgress + completed) / denom) * 100) : 0;

    const monthCount = overviewRange === '12m' ? 12 : 6;
    const series = [];
    for (let i = monthCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yr = d.getFullYear();
      const showYear = i === monthCount - 1 || d.getMonth() === 0;
      series.push({
        year: yr,
        month: d.getMonth(),
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        yearLabel: showYear ? String(yr) : '',
        fullLabel: `${d.toLocaleDateString('en-US', { month: 'short' })} ${yr}`,
        completed: 0,
        inProgress: 0,
        notStarted: 0
      });
    }

    const bucketMap = new Map(series.map((b) => [`${b.year}-${b.month}`, b]));
    list.forEach((p) => {
      const st = String(p.status || 'IN_PROGRESS').toUpperCase();
      const rawDate =
        st === 'COMPLETED' || st === 'DONE'
          ? p.updatedAt || p.startDate || p.createdAt
          : p.startDate || p.createdAt || p.updatedAt;
      const dt = new Date(rawDate || Date.now());
      if (Number.isNaN(dt.getTime())) return;
      const bucket = bucketMap.get(`${dt.getFullYear()}-${dt.getMonth()}`);
      if (!bucket) return;

      if (st === 'COMPLETED' || st === 'DONE') bucket.completed += 1;
      else if (st === 'NOT_STARTED' || st === 'ON_HOLD') bucket.notStarted += 1;
      else bucket.inProgress += 1;
    });

    return {
      total,
      completed,
      inProgress,
      notStarted: notStarted + onHold,
      activePct,
      series
    };
  }, [metrics.projects, overviewFilter, overviewRange]);

  // 2. Project Performance Grouped Bar Chart (last 6 or 12 months from real projects + tasks)
  const performanceData = useMemo(() => {
    const monthCount = perfFilter === '12m' ? 12 : 6;
    const now = new Date();
    const buckets = [];

    for (let i = monthCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        completed: 0,
        inProgress: 0
      });
    }

    const bucketMap = new Map(buckets.map((b) => [`${b.year}-${b.month}`, b]));

    (metrics.projects || []).forEach((p) => {
      if (!p) return;
      const dt = new Date(p.startDate || p.createdAt || p.updatedAt || Date.now());
      if (Number.isNaN(dt.getTime())) return;
      const target = bucketMap.get(`${dt.getFullYear()}-${dt.getMonth()}`);
      if (!target) return;
      const st = String(p.status || '').toUpperCase();
      if (st === 'COMPLETED' || st === 'DONE') target.completed += 1;
      else target.inProgress += 1;
    });

    (metrics.tasks || []).forEach((t) => {
      if (!t) return;
      const dt = new Date(t.dueDate || t.createdAt || t.updatedAt || Date.now());
      if (Number.isNaN(dt.getTime())) return;
      const target = bucketMap.get(`${dt.getFullYear()}-${dt.getMonth()}`);
      if (!target) return;
      const st = String(t.status || '').toUpperCase();
      if (st === 'DONE' || st === 'COMPLETED') target.completed += 1;
      else if (st !== 'CANCELLED') target.inProgress += 1;
    });

    return buckets;
  }, [metrics.projects, metrics.tasks, perfFilter]);

  // 3. Task Status Donut Breakdown (from live metrics.tasks)
  const taskOverview = useMemo(() => {
    const list = metrics.tasks || [];
    let completed = 0;
    let inProgress = 0;
    let todo = 0;

    list.forEach((t) => {
      if (!t) return;
      const st = String(t.status || '').toUpperCase();
      if (st === 'DONE' || st === 'COMPLETED') completed += 1;
      else if (st === 'IN_PROGRESS' || st === 'IN_REVIEW') inProgress += 1;
      else if (st !== 'CANCELLED') todo += 1;
    });

    const total = completed + inProgress + todo;
    const denom = Math.max(1, total);

    const rows = [
      {
        name: 'Completed',
        value: completed,
        pct: total > 0 ? Math.round((completed / denom) * 100) : 0,
        color: TASK_STATUS_COLORS.Completed
      },
      {
        name: 'In Progress',
        value: inProgress,
        pct: total > 0 ? Math.round((inProgress / denom) * 100) : 0,
        color: TASK_STATUS_COLORS['In Progress']
      },
      ...(todo > 0 || total === 0
        ? [
          {
            name: 'To Do',
            value: todo,
            pct: total > 0 ? Math.round((todo / denom) * 100) : 0,
            color: TASK_STATUS_COLORS['To Do']
          }
        ]
        : [])
    ];

    const activeSlices = rows.filter((r) => r.value > 0);
    return { total, rows, activeSlices };
  }, [metrics.tasks]);

  // 4. Recent Activity Timeline (from live /team/activity + projects + tasks)
  const recentActivities = useMemo(() => {
    const items = [];

    (activityFeed || []).forEach((act, idx) => {
      const ts = act.createdAt || act.date;
      const rawAction = String(act.action || act.title || '').toUpperCase();
      const kind =
        rawAction.includes('COMPLETE') || rawAction.includes('DONE') || rawAction.includes('APPROV') || rawAction.includes('CREATE')
          ? 'done'
          : rawAction.includes('DELETE') || rawAction.includes('REMOVE') || rawAction.includes('REJECT') || rawAction.includes('OVERDUE')
            ? 'alert'
            : rawAction.includes('STATUS') || rawAction.includes('CHANGE') || rawAction.includes('DUPLICAT') || rawAction.includes('UPDATE')
              ? 'update'
              : 'project';
      items.push({
        id: act._id || act.id || `act-${idx}`,
        title: formatActivityTitle(act.action || act.title),
        subtitle:
          act.actionDescription ||
          act.description ||
          act.metadata?.projectName ||
          act.projectName ||
          'Workspace activity',
        time: formatRelativeTime(ts),
        sortMs: ts ? new Date(ts).getTime() : 0,
        kind,
        route:
          act.projectId || act.metadata?.projectId
            ? `${ROUTES.PROJECTS}/${act.projectId || act.metadata?.projectId}`
            : ROUTES.LOGS
      });
    });

    if (items.length < 4) {
      (metrics.projects || []).forEach((p) => {
        if (!p) return;
        const pid = p.id || p._id;
        const ts = p.updatedAt || p.createdAt || p.startDate;
        const st = String(p.status || '').toUpperCase();
        const label =
          st === 'COMPLETED'
            ? 'Project completed'
            : st === 'IN_PROGRESS' || st === 'ACTIVE'
              ? 'Project in progress'
              : 'Project created';
        items.push({
          id: `proj-${pid}`,
          title: label,
          subtitle: p.name || p.title || 'Architectural Project',
          time: formatRelativeTime(ts),
          sortMs: ts ? new Date(ts).getTime() : 0,
          kind: st === 'COMPLETED' ? 'done' : 'project',
          route: pid ? `${ROUTES.PROJECTS}/${pid}` : ROUTES.PROJECTS
        });
      });

      (metrics.tasks || []).forEach((t) => {
        if (!t) return;
        const tid = t.id || t._id;
        const ts = t.updatedAt || t.createdAt;
        const st = String(t.status || '').toUpperCase();
        const isDone = st === 'DONE' || st === 'COMPLETED';
        const isReview = st === 'IN_REVIEW';
        items.push({
          id: `task-${tid}`,
          title: isDone ? 'Task completed' : isReview ? 'Approval pending' : 'Task assigned',
          subtitle: t.title || 'Deliverable item',
          time: formatRelativeTime(ts),
          sortMs: ts ? new Date(ts).getTime() : 0,
          kind: isDone ? 'done' : isReview ? 'alert' : 'project',
          route: isReview ? `${ROUTES.APPROVALS}?tab=pending` : ROUTES.TASKS
        });
      });
    }

    const seen = new Set();
    return items
      .filter((it) => {
        const key = `${it.title}-${it.subtitle}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => (b.sortMs || 0) - (a.sortMs || 0))
      .slice(0, 4);
  }, [activityFeed, metrics.projects, metrics.tasks]);

  // 5. Upcoming Tasks Checklist (real open tasks sorted by urgency)
  const upcomingTasks = useMemo(() => {
    const open = (metrics.tasks || []).filter((t) => {
      if (!t) return false;
      const st = String(t.status || '').toUpperCase();
      return !['DONE', 'COMPLETED', 'CANCELLED'].includes(st);
    });

    return open
      .map((t) => {
        const badge = getDueBadge(t.dueDate);
        return {
          id: t.id || t._id,
          title: t.title || 'Studio Task',
          projectName: t.project?.name || t.projectName || '',
          badge,
          route: scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`
        };
      })
      .sort((a, b) => a.badge.rank - b.badge.rank)
      .slice(0, 4);
  }, [metrics.tasks, scope]);

  // 5b. Project Category Breakdown (from live metrics.projects)
  const projectCategoryStats = useMemo(() => {
    const list = (metrics.projects || []).filter(Boolean);
    const counts = new Map();
    list.forEach((p) => {
      const cat =
        (typeof p.category === 'string' && p.category.trim()) ||
        p.projectCategory?.name ||
        p.category?.name ||
        'General';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    const total = Math.max(1, list.length);
    const palette = ['#27784C', '#B89A74', '#9F6B54', '#6F6254'];
    return Array.from(counts.entries())
      .map(([name, count], idx) => ({
        name,
        count,
        pct: list.length > 0 ? Math.round((count / total) * 100) : 0,
        color: palette[idx % palette.length]
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [metrics.projects]);

  const handleCardKeyDown = (e, route) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      navigate(route);
    }
  };

  return (
    <div className="dashboard-page">
      {/* Soft Organic Top-Right Ambient Curve */}
      <div className="dash-ambient-curve" aria-hidden="true" />

      {/* 1. Greeting Header & Date / Scope Controls */}
      <div className="dashboard-header-banner">
        <div className="dashboard-greeting-block">
          <h1 className="dashboard-greeting-text">{greeting}</h1>
          <p className="dashboard-greeting-subtitle">
            Here&apos;s what&apos;s happening across your studio projects &amp; tasks today.
          </p>
        </div>

        <div className="dashboard-control-bar">
          {scopeOptions.length > 1 && (
            <SegmentedToggle
              size="md"
              options={scopeOptions}
              value={scope}
              onChange={setScope}
            />
          )}

          <div className="dash-date-pill" title="Current studio date">
            <Calendar size={14} strokeWidth={1.9} />
            <span>{todayFormatted}</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="dash-loading-stack">
          <div className="dash-kpi-ribbon">
            <Skeleton variant="rect" height="118px" />
            <Skeleton variant="rect" height="118px" />
            <Skeleton variant="rect" height="118px" />
            <Skeleton variant="rect" height="118px" />
          </div>
          <div className="dash-asymmetric-row">
            <Skeleton variant="rect" height="270px" />
            <Skeleton variant="rect" height="270px" />
          </div>
          <div className="dash-asymmetric-row">
            <Skeleton variant="rect" height="290px" />
            <Skeleton variant="rect" height="290px" />
          </div>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={handleManualRefresh} />
      ) : (
        <>
          {/* 2. Row 1: 4 Sparkline KPI Cards */}
          <div className="dash-kpi-ribbon">
            {/* KPI 1: Active Projects */}
            <div
              className="dash-kpi-card"
              onClick={() => navigate(ROUTES.PROJECTS)}
              onKeyDown={(e) => handleCardKeyDown(e, ROUTES.PROJECTS)}
              role="button"
              tabIndex={0}
            >
              <div className="dash-kpi-top">
                <div className="dash-kpi-icon dash-icon-gold">
                  <Folder size={20} strokeWidth={1.9} />
                </div>
                <div className="dash-kpi-body">
                  <span className="dash-kpi-label">
                    {scope === DASHBOARD_SCOPES.USER ? 'My Active Projects' : 'Active Studio Projects'}
                  </span>
                  <div className="dash-kpi-metric-row">
                    <span className="dash-kpi-value">{metrics.activeProjects}</span>
                    <span className="dash-kpi-denom">/ {metrics.totalProjects}</span>
                  </div>
                </div>
              </div>
              <div className="dash-kpi-spark">
                <KpiSparkline id="projects" stroke="#B89A74" variant="projects" />
              </div>
            </div>

            {/* KPI 2: My Deliverables */}
            <div
              className="dash-kpi-card"
              onClick={() =>
                navigate(scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`)
              }
              onKeyDown={(e) =>
                handleCardKeyDown(
                  e,
                  scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`
                )
              }
              role="button"
              tabIndex={0}
            >
              <div className="dash-kpi-top">
                <div className="dash-kpi-icon dash-icon-sage">
                  <CheckCircle2 size={20} strokeWidth={1.9} />
                </div>
                <div className="dash-kpi-body">
                  <span className="dash-kpi-label">
                    {scope === DASHBOARD_SCOPES.USER ? 'My Deliverables' : 'Team Deliverables'}
                  </span>
                  <div className="dash-kpi-metric-row">
                    <span className="dash-kpi-value">{metrics.pendingTasks}</span>
                    <span className="dash-kpi-denom">/ {metrics.totalTasks}</span>
                  </div>
                </div>
              </div>
              <div className="dash-kpi-spark">
                <KpiSparkline id="deliverables" stroke="#27784C" variant="deliverables" />
              </div>
            </div>

            {/* KPI 3: Team & Seat Capacity */}
            <div
              className="dash-kpi-card"
              onClick={() => navigate(ROUTES.TEAM)}
              onKeyDown={(e) => handleCardKeyDown(e, ROUTES.TEAM)}
              role="button"
              tabIndex={0}
            >
              <div className="dash-kpi-top">
                <div className="dash-kpi-icon dash-icon-terracotta">
                  <Users size={20} strokeWidth={1.9} />
                </div>
                <div className="dash-kpi-body">
                  <span className="dash-kpi-label">Team &amp; Seat Capacity</span>
                  <div className="dash-kpi-metric-row">
                    <span className="dash-kpi-value">{metrics.seatsUsed}</span>
                    <span className="dash-kpi-denom">/ {metrics.seatLimit}</span>
                  </div>
                </div>
              </div>
              <div className="dash-kpi-spark">
                <KpiSparkline id="capacity" stroke="#9F6B54" variant="capacity" />
              </div>
            </div>

            {/* KPI 4: Overdue Deliverables */}
            <div
              className="dash-kpi-card"
              onClick={() =>
                navigate(scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`)
              }
              onKeyDown={(e) =>
                handleCardKeyDown(
                  e,
                  scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`
                )
              }
              role="button"
              tabIndex={0}
            >
              <div className="dash-kpi-top">
                <div className={`dash-kpi-icon ${metrics.overdueTasks > 0 ? 'dash-icon-crimson' : 'dash-icon-charcoal'}`}>
                  <AlertTriangle size={20} strokeWidth={1.9} />
                </div>
                <div className="dash-kpi-body">
                  <span className="dash-kpi-label">Overdue Deliverables</span>
                  <div className="dash-kpi-metric-stack">
                    <span className={`dash-kpi-value ${metrics.overdueTasks > 0 ? 'is-alert' : ''}`}>
                      {metrics.overdueTasks}
                    </span>
                    <span className="dash-kpi-subcaption">
                      {metrics.overdueTasks > 0 ? 'Needs action' : 'All on track'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="dash-kpi-spark">
                <KpiSparkline
                  id="overdue"
                  stroke={metrics.overdueTasks > 0 ? '#B42318' : '#8C8277'}
                  variant="overdue"
                />
              </div>
            </div>
          </div>

          {/* 3. Row 2: 2 Stacked Studio Blocks (Left, live data) + Project Overview Line Trend (Right) */}
          <div className="dash-asymmetric-row is-balanced">
            <div className="dash-left-stack">
              {/* Block 1: Project Categories Breakdown */}
              <section className="dash-panel is-compact">
                <div className="dash-panel-header">
                  <div className="dash-panel-title-group">
                    <span className="dash-panel-icon tone-warm">
                      <Building2 size={15} strokeWidth={2} />
                    </span>
                    <h2 className="dash-panel-title">Project Categories</h2>
                  </div>
                  <button
                    type="button"
                    className="dash-view-all-btn"
                    onClick={() => navigate(ROUTES.PROJECTS)}
                  >
                    <span>View all</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {projectCategoryStats.length === 0 ? (
                  <div className="dash-compact-empty">
                    <span>No project categories yet</span>
                    <button
                      type="button"
                      className="dash-empty-cta"
                      onClick={() => setProjectModalOpen(true)}
                    >
                      <Plus size={12} strokeWidth={2.2} />
                      <span>New Project</span>
                    </button>
                  </div>
                ) : (
                  <div className="dash-cat-grid">
                    {projectCategoryStats.slice(0, 2).map((cat) => {
                      const r = 18;
                      const circ = 2 * Math.PI * r;
                      const dash = cat.pct > 0 ? Math.max((cat.pct / 100) * circ, 4) : 0;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          className="dash-cat-card"
                          onClick={() => navigate(ROUTES.PROJECTS)}
                        >
                          <div className="dash-cat-card-info">
                            <span className="dash-cat-name">{cat.name}</span>
                            <strong className="dash-cat-count">{cat.count}</strong>
                            <span className="dash-cat-unit">
                              {cat.count === 1 ? 'Project' : 'Projects'}
                            </span>
                          </div>
                          <div className="dash-cat-ring" aria-hidden="true">
                            <svg width={46} height={46} viewBox="0 0 46 46">
                              <circle
                                cx="23"
                                cy="23"
                                r={r}
                                fill="none"
                                stroke="#EAE2D6"
                                strokeWidth="4.5"
                              />
                              {dash > 0 && (
                                <circle
                                  cx="23"
                                  cy="23"
                                  r={r}
                                  fill="none"
                                  stroke={cat.color}
                                  strokeWidth="4.5"
                                  strokeLinecap="round"
                                  strokeDasharray={`${dash} ${circ}`}
                                  transform="rotate(-90 23 23)"
                                />
                              )}
                            </svg>
                            <span className="dash-cat-ring-pct">{cat.pct}%</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Block 2: Approvals & Reviews */}
              <section className="dash-panel is-compact">
                <div className="dash-panel-header">
                  <div className="dash-panel-title-group">
                    <span className="dash-panel-icon tone-sage">
                      <FileCheck2 size={15} strokeWidth={2} />
                    </span>
                    <h2 className="dash-panel-title">Approvals &amp; Reviews</h2>
                  </div>
                  <button
                    type="button"
                    className="dash-view-all-btn"
                    onClick={() => navigate(`${ROUTES.APPROVALS}?tab=pending`)}
                  >
                    <span>View all</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                <div className="dash-review-grid">
                  <button
                    type="button"
                    className="dash-review-tile"
                    onClick={() => navigate(`${ROUTES.APPROVALS}?tab=pending`)}
                  >
                    <div className="dash-review-info">
                      <span className="dash-review-label">Pending Approvals</span>
                      <strong className="dash-review-val">{approvalPendingCount}</strong>
                      <span className="dash-review-sub">
                        {approvalPendingCount > 0 ? 'Awaiting sign-off' : 'All approved'}
                      </span>
                    </div>
                    <span
                      className={`dash-review-badge ${approvalPendingCount > 0 ? 'tone-warm' : 'tone-sage'}`}
                      aria-hidden="true"
                    >
                      {approvalPendingCount > 0 ? (
                        <FileCheck2 size={18} strokeWidth={1.9} />
                      ) : (
                        <CheckCircle2 size={18} strokeWidth={1.9} />
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="dash-review-tile"
                    onClick={() => navigate(`${ROUTES.APPROVALS}?tab=revisions`)}
                  >
                    <div className="dash-review-info">
                      <span className="dash-review-label">In Review Tasks</span>
                      <strong className="dash-review-val">{metrics.inReviewTasks}</strong>
                      <span className="dash-review-sub">
                        {metrics.inReviewTasks > 0 ? 'Needs review' : 'Queue clear'}
                      </span>
                    </div>
                    <span
                      className={`dash-review-badge ${metrics.inReviewTasks > 0 ? 'tone-warm' : 'tone-sage'}`}
                      aria-hidden="true"
                    >
                      {metrics.inReviewTasks > 0 ? (
                        <CheckSquare size={18} strokeWidth={1.9} />
                      ) : (
                        <CheckCircle2 size={18} strokeWidth={1.9} />
                      )}
                    </span>
                  </button>
                </div>
              </section>
            </div>

            {/* Project Overview Card */}
            <section className="dash-panel dash-overview-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title-group">
                  <span className="dash-panel-icon tone-neutral">
                    <BarChart2 size={16} strokeWidth={2} />
                  </span>
                  <h2 className="dash-panel-title">Project Overview</h2>
                </div>

                <div className="dash-overview-controls">
                  <DashboardSelect
                    ariaLabel="Project overview filter"
                    value={overviewFilter}
                    onChange={setOverviewFilter}
                    options={[
                      { value: 'all', label: 'All Projects' },
                      { value: 'month', label: 'This Month' }
                    ]}
                  />
                  <DashboardSelect
                    ariaLabel="Project overview timeframe"
                    value={overviewRange}
                    onChange={setOverviewRange}
                    options={[
                      { value: '6m', label: 'Monthly' },
                      { value: '12m', label: '12 Months' }
                    ]}
                  />
                </div>
              </div>

              <div className="dash-overview-line-wrap">
                <ResponsiveContainer width="100%" height={206}>
                  <ComposedChart
                    data={projectOverview.series}
                    margin={{ top: 12, right: 14, left: -24, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="ovGradCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={PROJECT_OVERVIEW_COLORS.Completed} stopOpacity={0.2} />
                        <stop offset="100%" stopColor={PROJECT_OVERVIEW_COLORS.Completed} stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="ovGradProgress" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={PROJECT_OVERVIEW_COLORS['In Progress']} stopOpacity={0.22} />
                        <stop offset="100%" stopColor={PROJECT_OVERVIEW_COLORS['In Progress']} stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="ovGradPlanned" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={PROJECT_OVERVIEW_COLORS['Not Started']} stopOpacity={0.18} />
                        <stop offset="100%" stopColor={PROJECT_OVERVIEW_COLORS['Not Started']} stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#ECE4D9"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      height={36}
                      tick={({ x, y, payload }) => {
                        const item = projectOverview.series[payload.index];
                        return (
                          <g transform={`translate(${x},${y})`}>
                            <text
                              x={0}
                              y={12}
                              textAnchor="middle"
                              fill="#7B6F62"
                              fontSize={11}
                              fontWeight={500}
                            >
                              {payload.value}
                            </text>
                            {item?.yearLabel && (
                              <text
                                x={0}
                                y={27}
                                textAnchor="middle"
                                fill="#4A4239"
                                fontSize={10.5}
                                fontWeight={700}
                              >
                                {item.yearLabel}
                              </text>
                            )}
                          </g>
                        );
                      }}
                    />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, (dataMax) => Math.max(2, dataMax + 1)]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8C7F70', fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{ stroke: '#B89A74', strokeWidth: 1.2, strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const pt = payload[0]?.payload;
                        return (
                          <div className="dash-chart-tooltip">
                            <div className="dash-tooltip-title">{pt?.fullLabel || pt?.label}</div>
                            <div className="dash-tooltip-list">
                              {payload.map((entry, i) => (
                                <div key={i} className="dash-tooltip-row">
                                  <span
                                    className="dash-tooltip-line-mark"
                                    style={{ color: entry.color }}
                                  >
                                    <span className="mark-bar" style={{ backgroundColor: entry.color }} />
                                    <span className="mark-dot" style={{ backgroundColor: entry.color }} />
                                  </span>
                                  <span className="dash-tooltip-name">{entry.name}</span>
                                  <strong className="dash-tooltip-val">{entry.value}</strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke={PROJECT_OVERVIEW_COLORS.Completed}
                      strokeWidth={2.2}
                      fill="url(#ovGradCompleted)"
                      dot={{ r: 3.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS.Completed, strokeWidth: 2 }}
                      activeDot={{ r: 5.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS.Completed, strokeWidth: 2.5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="inProgress"
                      name="In Progress"
                      stroke={PROJECT_OVERVIEW_COLORS['In Progress']}
                      strokeWidth={2.2}
                      fill="url(#ovGradProgress)"
                      dot={{ r: 3.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS['In Progress'], strokeWidth: 2 }}
                      activeDot={{ r: 5.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS['In Progress'], strokeWidth: 2.5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="notStarted"
                      name="Not Started"
                      stroke={PROJECT_OVERVIEW_COLORS['Not Started']}
                      strokeWidth={2.2}
                      fill="url(#ovGradPlanned)"
                      dot={{ r: 3.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS['Not Started'], strokeWidth: 2 }}
                      activeDot={{ r: 5.5, fill: '#FFFFFF', stroke: PROJECT_OVERVIEW_COLORS['Not Started'], strokeWidth: 2.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="dash-overview-line-legend">
                <button
                  type="button"
                  className="dash-line-legend-chip"
                  onClick={() => navigate(ROUTES.PROJECTS)}
                >
                  <span className="dash-line-legend-mark" style={{ color: PROJECT_OVERVIEW_COLORS.Completed }}>
                    <span className="mark-bar" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS.Completed }} />
                    <span className="mark-dot" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS.Completed }} />
                  </span>
                  <span>Completed</span>
                  <strong>{projectOverview.completed}</strong>
                </button>
                <button
                  type="button"
                  className="dash-line-legend-chip"
                  onClick={() => navigate(ROUTES.PROJECTS)}
                >
                  <span className="dash-line-legend-mark" style={{ color: PROJECT_OVERVIEW_COLORS['In Progress'] }}>
                    <span className="mark-bar" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS['In Progress'] }} />
                    <span className="mark-dot" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS['In Progress'] }} />
                  </span>
                  <span>In Progress</span>
                  <strong>{projectOverview.inProgress}</strong>
                </button>
                <button
                  type="button"
                  className="dash-line-legend-chip"
                  onClick={() => navigate(ROUTES.PROJECTS)}
                >
                  <span className="dash-line-legend-mark" style={{ color: PROJECT_OVERVIEW_COLORS['Not Started'] }}>
                    <span className="mark-bar" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS['Not Started'] }} />
                    <span className="mark-dot" style={{ backgroundColor: PROJECT_OVERVIEW_COLORS['Not Started'] }} />
                  </span>
                  <span>Not Started</span>
                  <strong>{projectOverview.notStarted}</strong>
                </button>
              </div>
            </section>
          </div>

          {/* 4. Row 3: Project Performance (Grouped Bar) + Task Status (Donut) */}
          <div className="dash-asymmetric-row">
            {/* Project Performance Card */}
            <section className="dash-panel dash-performance-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title-group">
                  <span className="dash-panel-icon tone-neutral">
                    <TrendingUp size={16} strokeWidth={2} />
                  </span>
                  <h2 className="dash-panel-title">Project Performance</h2>
                </div>

                <DashboardSelect
                  ariaLabel="Project performance timeframe"
                  value={perfFilter}
                  onChange={setPerfFilter}
                  options={[
                    { value: '6m', label: 'Last 6 Months' },
                    { value: '12m', label: 'Last 12 Months' }
                  ]}
                />
              </div>

              <div className="dash-bar-chart-wrap">
                <ResponsiveContainer width="100%" height={230}>
                  <ComposedChart
                    data={performanceData}
                    margin={{ top: 14, right: 12, left: -24, bottom: 2 }}
                    barGap={6}
                  >
                    <defs>
                      <linearGradient id="perfBarSoft" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B89A74" stopOpacity={0.55} />
                        <stop offset="100%" stopColor="#E6D8C7" stopOpacity={0.12} />
                      </linearGradient>
                      <linearGradient id="perfTrendArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#27784C" stopOpacity={0.18} />
                        <stop offset="100%" stopColor="#27784C" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(183, 175, 166, 0.25)"
                    />
                    <XAxis
                      dataKey="label"
                      stroke="#9C9286"
                      tick={{ fill: '#6E6256', fontSize: 11.5, fontWeight: 500 }}
                      tickLine={false}
                      axisLine={{ stroke: '#E8E0D5' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="#9C9286"
                      tick={{ fill: '#8C8277', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(184, 154, 116, 0.08)' }}
                      content={<DashboardChartTooltip />}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completion Trend"
                      stroke="#27784C"
                      strokeWidth={2}
                      fill="url(#perfTrendArea)"
                      dot={false}
                      activeDot={{ r: 4, fill: '#27784C', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                    <Bar
                      dataKey="inProgress"
                      name="In Progress"
                      fill="url(#perfBarSoft)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="#6F6254"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={18}
                    />
                    <Line
                      type="monotone"
                      dataKey="inProgress"
                      name="Activity Pace"
                      stroke="#D9822B"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                      activeDot={{ r: 4, fill: '#D9822B', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="dash-chart-footer-legend">
                <div className="dash-legend-chip">
                  <span className="dash-chip-dot" style={{ backgroundColor: '#B89A74' }} />
                  <span>In Progress</span>
                </div>
                <div className="dash-legend-chip">
                  <span className="dash-chip-dot" style={{ backgroundColor: '#6F6254' }} />
                  <span>Completed</span>
                </div>
                <div className="dash-legend-chip">
                  <span className="dash-chip-dot" style={{ backgroundColor: '#27784C' }} />
                  <span>Completion Trend</span>
                </div>
                <div className="dash-legend-chip">
                  <span className="dash-chip-dot" style={{ backgroundColor: '#D9822B' }} />
                  <span>Activity Pace</span>
                </div>
              </div>
            </section>

            {/* Task Status Card */}
            <section className="dash-panel dash-task-status-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title-group">
                  <span className="dash-panel-icon tone-sage">
                    <CheckCircle2 size={16} strokeWidth={2.1} />
                  </span>
                  <h2 className="dash-panel-title">Task Status</h2>
                </div>
              </div>

              <div className="dash-donut-layout is-compact">
                <div className="dash-donut-box is-compact">
                  <PieChart width={152} height={152}>
                    <Pie
                      data={
                        taskOverview.activeSlices.length > 0
                          ? taskOverview.activeSlices
                          : [{ name: 'No Tasks', value: 1, color: '#EDE7DE' }]
                      }
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={63}
                      paddingAngle={taskOverview.activeSlices.length > 1 ? 3 : 0}
                      cornerRadius={taskOverview.activeSlices.length > 0 ? 5 : 0}
                      dataKey="value"
                      stroke="none"
                    >
                      {(taskOverview.activeSlices.length > 0
                        ? taskOverview.activeSlices
                        : [{ name: 'Empty', color: '#EDE7DE' }]
                      ).map((entry, idx) => (
                        <Cell key={entry.name || idx} fill={entry.color} />
                      ))}
                    </Pie>
                    {taskOverview.activeSlices.length > 0 && (
                      <Tooltip content={<DashboardChartTooltip />} />
                    )}
                  </PieChart>
                  <div className="dash-donut-center is-compact">
                    <strong>{taskOverview.total}</strong>
                    <span>Total</span>
                  </div>
                </div>

                <div className="dash-donut-legend is-status-cards">
                  {taskOverview.rows.map((row) => (
                    <button
                      key={row.name}
                      type="button"
                      className="dash-status-card-row"
                      onClick={() =>
                        navigate(
                          scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`
                        )
                      }
                    >
                      <span className="dash-status-card-left">
                        <span className="dash-legend-dot" style={{ backgroundColor: row.color }} />
                        <span className="dash-legend-label">{row.name}</span>
                      </span>
                      <span className="dash-status-card-right">
                        <span className="dash-status-card-count">{row.value}</span>
                        <span className="dash-status-mini-track">
                          <span
                            className="dash-status-mini-fill"
                            style={{
                              width: `${row.pct > 0 ? Math.max(row.pct, 8) : 0}%`,
                              backgroundColor: row.color
                            }}
                          />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* 5. Row 4: Recent Activity (Timeline) + Upcoming Tasks (Checklist) */}
          <div className="dash-equal-row">
            {/* Recent Activity */}
            <section className="dash-panel dash-activity-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title-group">
                  <span className="dash-panel-icon tone-neutral">
                    <History size={16} strokeWidth={2} />
                  </span>
                  <h2 className="dash-panel-title">Recent Activity</h2>
                </div>

                <button
                  type="button"
                  className="dash-view-all-btn"
                  onClick={() => navigate(ROUTES.LOGS)}
                >
                  <span>View All</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              {recentActivities.length === 0 ? (
                <div className="dash-panel-empty">
                  <History size={22} strokeWidth={1.7} />
                  <p>No recent studio activity recorded yet.</p>
                </div>
              ) : (
                <ul className="dash-timeline-list">
                  {recentActivities.map((item) => {
                    const iconTone =
                      item.kind === 'done' ? 'tone-sage' : item.kind === 'alert' ? 'tone-crimson' : 'tone-gold';
                    return (
                      <li
                        key={item.id}
                        className="dash-timeline-row"
                        onClick={() => navigate(item.route)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => handleCardKeyDown(e, item.route)}
                      >
                        <span className={`dash-timeline-icon ${iconTone}`} aria-hidden="true">
                          {item.kind === 'done' ? (
                            <CheckCircle2 size={15} strokeWidth={2} />
                          ) : item.kind === 'alert' ? (
                            <AlertTriangle size={15} strokeWidth={2} />
                          ) : item.kind === 'update' ? (
                            <RefreshCw size={14} strokeWidth={2} />
                          ) : (
                            <Folder size={15} strokeWidth={2} />
                          )}
                        </span>
                        <div className="dash-timeline-copy">
                          <span className="dash-timeline-title">{item.title}</span>
                          <span className="dash-timeline-sub">{item.subtitle}</span>
                        </div>
                        <span className="dash-timeline-time">{item.time}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Upcoming Tasks */}
            <section className="dash-panel dash-tasks-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title-group">
                  <span className="dash-panel-icon tone-neutral">
                    <CalendarDays size={16} strokeWidth={2} />
                  </span>
                  <h2 className="dash-panel-title">Upcoming Tasks</h2>
                </div>

                <button
                  type="button"
                  className="dash-view-all-btn"
                  onClick={() =>
                    navigate(
                      scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`
                    )
                  }
                >
                  <span>View All</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              {upcomingTasks.length === 0 ? (
                <div className="dash-panel-empty">
                  <CheckCircle2 size={24} strokeWidth={1.7} className="empty-sage-icon" />
                  <p>All caught up — no upcoming tasks pending.</p>
                  <button
                    type="button"
                    className="dash-empty-cta"
                    onClick={() => setTaskModalOpen(true)}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Add Task</span>
                  </button>
                </div>
              ) : (
                <ul className="dash-checklist">
                  {upcomingTasks.map((task) => (
                    <li
                      key={task.id}
                      className="dash-checklist-row"
                      onClick={() => navigate(task.route)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => handleCardKeyDown(e, task.route)}
                    >
                      <span className="dash-checklist-left">
                        <span className="dash-check-circle" aria-hidden="true" />
                        <span className="dash-checklist-text">
                          <span className="dash-checklist-title">{task.title}</span>
                          {task.projectName && (
                            <span className="dash-checklist-proj">{task.projectName}</span>
                          )}
                        </span>
                      </span>
                      <span className={`dash-due-pill tone-${task.badge.tone}`}>
                        {task.badge.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {/* Real Modals triggered directly from Quick Actions */}
      <ProjectModal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onSaved={() => {
          fetchDashboardData();
          window.dispatchEvent(new CustomEvent('mm:entity-created', { detail: { type: 'project' } }));
        }}
      />

      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSaved={() => {
          fetchDashboardData();
          window.dispatchEvent(new CustomEvent('mm:entity-created', { detail: { type: 'task' } }));
        }}
      />
    </div>
  );
}

export const DashboardPage = StudioDashboard;
export default StudioDashboard;
