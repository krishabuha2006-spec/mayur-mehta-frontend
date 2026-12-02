import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  Unlock,
  Building2,
  CheckCircle2,
  Users,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useGreeting } from '../../hooks/useGreeting';
import { SegmentedToggle } from '../../components/common/SegmentedToggle/SegmentedToggle';
import { IconButton } from '../../components/common/IconButton/IconButton';
import { WidgetGrid } from '../../components/dashboard/WidgetGrid/WidgetGrid';
import { WidgetPicker } from '../../components/dashboard/WidgetPicker/WidgetPicker';
import { Skeleton } from '../../components/common/Skeleton/Skeleton';
import { ErrorState } from '../../components/common/ErrorState/ErrorState';
import { dashboardService } from '../../services/dashboardService';
import { AVAILABLE_WIDGETS } from '../../constants/widgets';
import { DASHBOARD_SCOPES } from '../../constants/enums';
import { MESSAGES } from '../../constants/messages';
import { ROUTES } from '../../constants/routes';
import { TenantStudioAnalytics } from './TenantStudioAnalytics';
import './DashboardPage.css';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const greeting = useGreeting(user?.firstName || 'Principal');

  const [scope, setScope] = useState(DASHBOARD_SCOPES.USER);
  const [widgets, setWidgets] = useState([]);
  const [isLocked, setIsLocked] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  const availableCount = widgets.length > 0
    ? dashboardService.computeAvailableCount(widgets)
    : AVAILABLE_WIDGETS.length;

  const currentUserId = user?.id || user?._id || null;

  const fetchLayoutAndMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [layoutData, summaryData] = await Promise.allSettled([
        dashboardService.getWidgetsLayout(scope),
        dashboardService.getSummaryMetrics(scope, currentUserId)
      ]);

      if (layoutData.status === 'fulfilled' && layoutData.value) {
        setWidgets(layoutData.value.widgets || []);
        setIsLocked(layoutData.value.isLocked !== undefined ? layoutData.value.isLocked : true);
      }

      if (summaryData.status === 'fulfilled' && summaryData.value) {
        setMetrics(summaryData.value);
      }
    } catch {
      setError(MESSAGES.APP.NETWORK_ERROR);
    } finally {
      setLoading(false);
    }
  }, [scope, currentUserId]);

  useEffect(() => {
    fetchLayoutAndMetrics();

    const handleEntityCreated = () => {
      fetchLayoutAndMetrics();
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener('mm:entity-created', handleEntityCreated);

    return () => {
      window.removeEventListener('mm:entity-created', handleEntityCreated);
    };
  }, [fetchLayoutAndMetrics]);

  const handleManualRefresh = () => {
    fetchLayoutAndMetrics();
    setRefreshTick((t) => t + 1);
  };

  const handleToggleLock = async () => {
    const nextLocked = !isLocked;
    setIsLocked(nextLocked);
    try {
      await dashboardService.updateLayout({ scope, widgets, isLocked: nextLocked });
    } catch {
      // keep optimistic lock state
    }
  };

  const handleReorderWidgets = async (sourceKey, targetKey) => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const next = [...widgets].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const srcIdx = next.findIndex((w) => w.key === sourceKey);
    const tgtIdx = next.findIndex((w) => w.key === targetKey);
    if (srcIdx < 0 || tgtIdx < 0) return;

    // Swap slots so moving items swaps clean positional order without breaking neighboring rows
    const swapped = [...next];
    const temp = swapped[srcIdx];
    swapped[srcIdx] = swapped[tgtIdx];
    swapped[tgtIdx] = temp;

    const normalized = swapped.map((w, idx) => ({ ...w, order: idx + 1 }));
    setWidgets(normalized);
    try {
      await dashboardService.updateLayout({ scope, widgets: normalized, isLocked });
    } catch {
      // keep optimistic order
    }
  };

  const handleHideWidget = async (widgetKey) => {
    const updated = widgets.map((w) =>
      w.key === widgetKey ? { ...w, visible: false } : w
    );
    setWidgets(updated);

    try {
      await dashboardService.updateLayout({ scope, widgets: updated });
    } catch {
      // keep optimistic layout
    }
  };

  const handleRemoveWidget = async (widgetKey) => {
    const updated = widgets.filter((w) => w.key !== widgetKey);
    setWidgets(updated);

    try {
      await dashboardService.updateLayout({ scope, widgets: updated });
    } catch {
      // keep optimistic layout
    }
  };

  const handleAddWidget = async (newWidget) => {
    const existingIndex = widgets.findIndex((w) => w.key === newWidget.key);
    let updated;

    if (existingIndex >= 0) {
      updated = [...widgets];
      updated[existingIndex] = { ...updated[existingIndex], visible: true };
    } else {
      updated = [
        ...widgets,
        {
          id: `w-${newWidget.key}`,
          key: newWidget.key,
          type: newWidget.type || 'list',
          title: newWidget.title,
          cols: 1,
          rows: 1,
          order: widgets.length + 1,
          visible: true
        }
      ];
    }

    setWidgets(updated);

    try {
      await dashboardService.updateLayout({ scope, widgets: updated });
    } catch {
      // keep optimistic layout
    }
  };

  const handleResetLayout = async () => {
    const resetRes = await dashboardService.resetWidgetsLayout(scope);
    if (resetRes?.widgets) {
      setWidgets(resetRes.widgets);
      setIsLocked(true);
      setRefreshTick((t) => t + 1);
    }
  };

  const visibleWidgetKeys = widgets.filter((w) => w.visible !== false).map((w) => w.key);

  return (
    <div className="dashboard-page">
      {/* 1. Header Banner & Control Bar */}
      <div className="dashboard-header-banner">
        <div className="dashboard-greeting-block">
          <h1 className="dashboard-greeting-text">{greeting}</h1>
          <p className="dashboard-greeting-sub">
            Real-time architectural practice overview: project delivery pipeline, deliverables &amp; team capacity.
          </p>
        </div>

        <div className="dashboard-control-bar">
          <div className="control-left">
            <SegmentedToggle
              size="md"
              options={scopeOptions}
              value={scope}
              onChange={setScope}
            />
          </div>

          <div className="control-right">
            <IconButton
              icon={RefreshCw}
              variant="warm"
              size="md"
              onClick={handleManualRefresh}
              title="Refresh dashboard counts and charts"
              ariaLabel="Refresh dashboard"
            />

            <IconButton
              icon={isLocked ? Lock : Unlock}
              variant="warm"
              size="md"
              onClick={handleToggleLock}
              title={isLocked ? MESSAGES.DASHBOARD.LOCK_TOOLTIP_LOCKED : MESSAGES.DASHBOARD.LOCK_TOOLTIP_UNLOCKED}
              ariaLabel={isLocked ? 'Unlock dashboard layout' : 'Lock dashboard layout'}
            />

            <WidgetPicker
              availableCount={availableCount}
              activeKeys={visibleWidgetKeys}
              onAddWidget={handleAddWidget}
              onResetLayout={handleResetLayout}
            />
          </div>
        </div>
      </div>

      {/* 2. Simple Executive Practice KPI Cards (Icon + Label + Counting) */}
      <div className="dash-kpi-ribbon">
        {/* KPI 1: Active Projects */}
        <div
          className="dash-kpi-card"
          onClick={() => navigate(ROUTES.PROJECTS)}
          role="button"
          tabIndex={0}
        >
          <div className="dash-kpi-icon dash-icon-gold">
            <Building2 size={21} strokeWidth={1.85} />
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

        {/* KPI 2: Pending Deliverables */}
        <div
          className="dash-kpi-card"
          onClick={() => navigate(scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`)}
          role="button"
          tabIndex={0}
        >
          <div className={`dash-kpi-icon ${metrics.overdueTasks > 0 ? 'dash-icon-amber' : 'dash-icon-sage'}`}>
            <CheckCircle2 size={21} strokeWidth={1.85} />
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

        {/* KPI 3: Team & Seat Capacity */}
        <div
          className="dash-kpi-card"
          onClick={() => navigate(ROUTES.TEAM)}
          role="button"
          tabIndex={0}
        >
          <div className="dash-kpi-icon dash-icon-taupe">
            <Users size={21} strokeWidth={1.85} />
          </div>
          <div className="dash-kpi-body">
            <span className="dash-kpi-label">Team &amp; Seat Capacity</span>
            <div className="dash-kpi-metric-row">
              <span className="dash-kpi-value">{metrics.seatsUsed}</span>
              <span className="dash-kpi-denom">/ {metrics.seatLimit}</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Attention / Overdue Deliverables */}
        <div
          className="dash-kpi-card"
          onClick={() => navigate(scope === DASHBOARD_SCOPES.USER ? `${ROUTES.TASKS}?tab=my` : `${ROUTES.TASKS}?tab=all`)}
          role="button"
          tabIndex={0}
        >
          <div className={`dash-kpi-icon ${metrics.overdueTasks > 0 ? 'dash-icon-amber' : 'dash-icon-charcoal'}`}>
            <AlertTriangle size={21} strokeWidth={1.85} />
          </div>
          <div className="dash-kpi-body">
            <span className="dash-kpi-label">Overdue Deliverables</span>
            <div className="dash-kpi-metric-row">
              <span className="dash-kpi-value">{metrics.overdueTasks}</span>
              <span className="dash-kpi-denom">needs action</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Operational Widget Grid (Projects, Approvals, Task Counters & 15-Day Trends) */}
      <div className="dashboard-grid-area">
        {!isLocked && !loading && !error && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: '#F4F0E8',
              border: '1px solid #DFD7CA',
              fontSize: '12.5px',
              color: '#5E4E3D',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px'
            }}
          >
            <span>Layout unlocked — drag any widget card onto another to reorder, or hide cards from the top-right icons.</span>
            <button
              type="button"
              onClick={handleToggleLock}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#7B6F62',
                fontWeight: 700,
                cursor: 'pointer',
                textDecoration: 'underline',
                fontSize: '12.5px'
              }}
            >
              Done Editing
            </button>
          </div>
        )}
        {loading ? (
          <div className="dashboard-skeleton-grid">
            <Skeleton variant="rect" height="340px" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <Skeleton variant="rect" height="160px" />
              <Skeleton variant="rect" height="160px" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <Skeleton variant="rect" height="160px" />
              <Skeleton variant="rect" height="160px" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Skeleton variant="rect" height="72px" />
              <Skeleton variant="rect" height="72px" />
              <Skeleton variant="rect" height="72px" />
              <Skeleton variant="rect" height="72px" />
            </div>
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={handleManualRefresh} />
        ) : (
          <WidgetGrid
            widgets={widgets}
            scope={scope}
            refreshTick={refreshTick}
            isLocked={isLocked}
            onHideWidget={handleHideWidget}
            onRemoveWidget={handleRemoveWidget}
            onReorderWidgets={handleReorderWidgets}
          />
        )}
      </div>

      {/* 4. Studio Delivery & Practice Analytics (4 Balanced Dynamic Charts) */}
      <TenantStudioAnalytics
        projects={metrics.projects || []}
        tasks={metrics.tasks || []}
        invoices={metrics.invoices || []}
      />
    </div>
  );
}

export default DashboardPage;
