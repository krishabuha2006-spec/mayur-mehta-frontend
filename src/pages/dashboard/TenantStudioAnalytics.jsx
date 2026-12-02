import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  TrendingUp,
  Layers,
  Building,
  CheckSquare
} from 'lucide-react';
import './TenantStudioAnalytics.css';

const THEME = {
  primary: '#7A6A58',
  primaryHover: '#655646',
  accent: '#B89A74',
  espresso: '#36302A',
  success: '#1F6B41',
  warning: '#B4690E',
  info: '#1D5E96',
  slate: '#8C7F70'
};

const DISCIPLINE_PALETTE = [
  THEME.primary,
  THEME.accent,
  THEME.success,
  THEME.info,
  THEME.espresso
];

function getCurrentFiscalWindows() {
  const now = new Date();
  const month = now.getMonth(); // 0-11 (Apr = 3)
  const fyStartYear = month >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const fyEndYear = fyStartYear + 1;
  const fyLabel = `FY ${fyStartYear}-${String(fyEndYear).slice(-2)}`;

  return {
    activeFyLabel: fyLabel,
    windows: {
      'Q1 & Q2': {
        start: new Date(Date.UTC(fyStartYear, 3, 1, 0, 0, 0)).getTime(),
        end: new Date(Date.UTC(fyStartYear, 8, 30, 23, 59, 59, 999)).getTime(),
        quarters: ['Q1', 'Q2']
      },
      [fyLabel]: {
        start: new Date(Date.UTC(fyStartYear, 3, 1, 0, 0, 0)).getTime(),
        end: new Date(Date.UTC(fyEndYear, 2, 31, 23, 59, 59, 999)).getTime(),
        quarters: ['Q1', 'Q2', 'Q3', 'Q4']
      },
      'All Time': {
        start: null,
        end: null,
        quarters: ['Q1', 'Q2', 'Q3', 'Q4']
      }
    }
  };
}

const FISCAL_META = getCurrentFiscalWindows();
const FISCAL_WINDOWS = FISCAL_META.windows;
const ACTIVE_FY_LABEL = FISCAL_META.activeFyLabel;

function isInFiscalRange(dateValue, rangeKey) {
  const windowDef = FISCAL_WINDOWS[rangeKey];
  if (!windowDef || !windowDef.start) return true;
  if (!dateValue) return rangeKey === ACTIVE_FY_LABEL;
  const ms = new Date(dateValue).getTime();
  if (Number.isNaN(ms)) return rangeKey === ACTIVE_FY_LABEL;
  return ms >= windowDef.start && ms <= windowDef.end;
}

function getFiscalQuarterLabel(dateValue) {
  if (!dateValue) return 'Q3';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'Q3';
  const month = d.getMonth(); // 0-11 (Apr=3..Jun=5 => Q1, Jul..Sep => Q2, Oct..Dec => Q3, Jan..Mar => Q4)
  if (month >= 3 && month <= 5) return 'Q1';
  if (month >= 6 && month <= 8) return 'Q2';
  if (month >= 9 && month <= 11) return 'Q3';
  return 'Q4';
}

export function TenantStudioAnalytics({
  projects = [],
  tasks = [],
  invoices = []
}) {
  const [fiscalRange, setFiscalRange] = useState(ACTIVE_FY_LABEL);

  const filteredProjects = useMemo(() => {
    return (projects || []).filter((p) =>
      p && isInFiscalRange(p.startDate || p.createdAt || p.updatedAt, fiscalRange)
    );
  }, [projects, fiscalRange]);

  const filteredTasks = useMemo(() => {
    return (tasks || []).filter((t) =>
      t && isInFiscalRange(t.dueDate || t.createdAt || t.updatedAt, fiscalRange)
    );
  }, [tasks, fiscalRange]);

  const filteredInvoices = useMemo(() => {
    return (invoices || []).filter((inv) =>
      inv && isInFiscalRange(inv.issueDate || inv.createdAt, fiscalRange)
    );
  }, [invoices, fiscalRange]);

  // 1. Project Pipeline (stages when available, else project statuses)
  const projectPhasesData = useMemo(() => {
    const phases = [
      { key: 'concept', label: 'Concept', active: 0, completed: 0 },
      { key: 'schematic', label: 'Schematic', active: 0, completed: 0 },
      { key: 'gfc', label: 'Working Drw', active: 0, completed: 0 },
      { key: 'approvals', label: 'Approvals', active: 0, completed: 0 },
      { key: 'execution', label: 'Execution', active: 0, completed: 0 },
      { key: 'handover', label: 'Handover', active: 0, completed: 0 }
    ];

    let usedStageData = false;
    filteredProjects.forEach((p) => {
      if (Array.isArray(p.stages) && p.stages.length > 0) {
        p.stages.forEach((stg) => {
          if (!stg) return;
          const name = String(stg.name || stg.label || '').toLowerCase();
          const target = phases.find((ph) => name.includes(ph.key) || ph.label.toLowerCase().includes(name));
          if (target) {
            usedStageData = true;
            if (stg.status === 'COMPLETED' || stg.status === 'DONE') target.completed++;
            else target.active++;
          }
        });
      }
    });

    if (usedStageData) {
      return phases.map((p) => ({ phase: p.label, active: p.active, completed: p.completed }));
    }

    if (filteredProjects.length === 0) return [];

    const statusBuckets = [
      { phase: 'Not Started', active: 0, completed: 0 },
      { phase: 'In Progress', active: 0, completed: 0 },
      { phase: 'On Hold', active: 0, completed: 0 },
      { phase: 'Completed', active: 0, completed: 0 }
    ];

    filteredProjects.forEach((p) => {
      const st = String(p.status || 'IN_PROGRESS').toUpperCase();
      if (st === 'NOT_STARTED') statusBuckets[0].active++;
      else if (st === 'ON_HOLD') statusBuckets[2].active++;
      else if (st === 'COMPLETED') statusBuckets[3].completed++;
      else statusBuckets[1].active++;
    });

    return statusBuckets;
  }, [filteredProjects]);

  // 2. Task Delivery & Status Overview (real task status counts)
  const { taskStatusData, completionRate } = useMemo(() => {
    if (filteredTasks.length === 0) {
      return { taskStatusData: [], completionRate: 0 };
    }
    const todo = filteredTasks.filter((t) => t.status === 'TODO' || t.status === 'pending').length;
    const inProgress = filteredTasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'in_progress').length;
    const inReview = filteredTasks.filter((t) => t.status === 'IN_REVIEW').length;
    const completed = filteredTasks.filter((t) => ['DONE', 'COMPLETED', 'Completed'].includes(t.status)).length;
    const total = Math.max(1, todo + inProgress + inReview + completed);

    return {
      taskStatusData: [
        { stage: 'To Do', count: todo, fill: THEME.slate },
        { stage: 'In Progress', count: inProgress, fill: THEME.accent },
        { stage: 'In Review', count: inReview, fill: THEME.warning },
        { stage: 'Completed', count: completed, fill: THEME.success }
      ],
      completionRate: Math.round((completed / total) * 100)
    };
  }, [filteredTasks]);

  // 3. Portfolio Budget & Billing Trajectory (real project budgets + invoice totals by fiscal quarter)
  const { financialTrajectoryData, totalBudgetLakhs } = useMemo(() => {
    const quarters = FISCAL_WINDOWS[fiscalRange]?.quarters || ['Q1', 'Q2', 'Q3', 'Q4'];
    const buckets = Object.fromEntries(
      quarters.map((q) => [q, { quarter: q, budget: 0, billed: 0 }])
    );

    let budgetSumRupees = 0;
    filteredProjects.forEach((p) => {
      const rupees = p.budgetPaise ? p.budgetPaise / 100 : (Number(p.budgetRupees) || 0);
      if (rupees <= 0) return;
      budgetSumRupees += rupees;
      const q = getFiscalQuarterLabel(p.startDate || p.createdAt || p.updatedAt);
      if (buckets[q]) {
        buckets[q].budget += rupees / 100000;
      }
    });

    let billedSumRupees = 0;
    filteredInvoices.forEach((inv) => {
      const rupees = inv.totalPaise ? inv.totalPaise / 100 : (inv.amountPaise ? inv.amountPaise / 100 : (Number(inv.totalRupees || inv.amount) || 0));
      if (rupees <= 0) return;
      billedSumRupees += rupees;
      const q = getFiscalQuarterLabel(inv.issueDate || inv.createdAt);
      if (buckets[q]) {
        buckets[q].billed += rupees / 100000;
      }
    });

    const totalLakhs = Math.round((budgetSumRupees / 100000) * 10) / 10;
    const hasFinance = budgetSumRupees > 0 || billedSumRupees > 0;
    if (!hasFinance) {
      return { financialTrajectoryData: [], totalBudgetLakhs: 0 };
    }

    const rows = quarters.map((q) => ({
      month: q,
      budget: Math.round(buckets[q].budget * 10) / 10,
      billed: Math.round(buckets[q].billed * 10) / 10
    }));

    return { financialTrajectoryData: rows, totalBudgetLakhs: totalLakhs };
  }, [filteredProjects, filteredInvoices, fiscalRange]);

  // 4. Studio Discipline & Category Split (dynamic real categories)
  const workloadData = useMemo(() => {
    if (filteredProjects.length === 0) return [];
    const counts = new Map();

    filteredProjects.forEach((p) => {
      const rawCat =
        (typeof p.category === 'string' && p.category) ||
        p.projectCategory?.name ||
        p.category?.name ||
        p.category?.label ||
        p.categoryName ||
        (typeof p.type === 'string' && p.type) ||
        'General Architecture';
      const label = String(rawCat).trim() || 'General Architecture';
      counts.set(label, (counts.get(label) || 0) + 1);
    });

    const total = filteredProjects.length;
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => ({
        name,
        count,
        value: Math.round((count / total) * 100),
        color: DISCIPLINE_PALETTE[idx % DISCIPLINE_PALETTE.length]
      }));
  }, [filteredProjects]);

  return (
    <div className="tenant-analytics-suite">
      {/* SECTION HEADER */}
      <div className="analytics-suite-header">
        <div>
          <h2 className="analytics-suite-title">Studio Delivery &amp; Practice Analytics</h2>
          <p className="analytics-suite-sub">
            Live project pipeline, task completion status, portfolio budget distribution &amp; discipline split.
          </p>
        </div>

        <div className="analytics-range-pills" role="group" aria-label="Fiscal timeframe filter">
          {['Q1 & Q2', ACTIVE_FY_LABEL, 'All Time'].map((r) => (
            <button
              key={r}
              type="button"
              className={`range-btn ${fiscalRange === r ? 'is-active' : ''}`}
              onClick={() => setFiscalRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* 2x2 EXECUTIVE CHARTS GRID */}
      <div className="tenant-charts-grid">
        {/* CHART 1: Project Pipeline */}
        <div className="tenant-chart-panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Project Phase &amp; Status Pipeline</h3>
              <span className="panel-sub">Active vs completed projects &amp; milestones</span>
            </div>
            <span className="chart-badge badge-taupe">
              {filteredProjects.length} {filteredProjects.length === 1 ? 'Project' : 'Projects'}
            </span>
          </div>

          <div className="chart-container">
            {projectPhasesData.length === 0 ? (
              <div className="tenant-chart-empty">
                <Layers size={28} style={{ color: '#B89A74', opacity: 0.7, marginBottom: '8px' }} />
                <span className="tenant-chart-empty-title">No projects in {fiscalRange}</span>
                <span className="tenant-chart-empty-sub">Create a project or switch timeframe to view pipeline</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={225}>
                <BarChart data={projectPhasesData} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(232, 224, 213, 0.6)" />
                  <XAxis dataKey="phase" stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <YAxis allowDecimals={false} stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="completed" name="Completed" fill={THEME.primary} stackId="a" radius={[0, 0, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="active" name="Active" fill={THEME.accent} stackId="a" radius={[6, 6, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="panel-footer">
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.primary }} />
              <span className="legend-txt">Completed</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.accent }} />
              <span className="legend-txt">Active / In Progress</span>
            </div>
          </div>
        </div>

        {/* CHART 2: Task Delivery & Status Breakdown */}
        <div className="tenant-chart-panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Task Delivery &amp; Status Breakdown</h3>
              <span className="panel-sub">Distribution across workflow stages</span>
            </div>
            <span className="chart-badge badge-gold">
              {filteredTasks.length > 0 ? `${completionRate}% Done` : '0 Tasks'}
            </span>
          </div>

          <div className="chart-container">
            {taskStatusData.length === 0 ? (
              <div className="tenant-chart-empty">
                <CheckSquare size={28} style={{ color: '#B89A74', opacity: 0.7, marginBottom: '8px' }} />
                <span className="tenant-chart-empty-title">No tasks in {fiscalRange}</span>
                <span className="tenant-chart-empty-sub">Assign tasks to track completion across stages</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={225}>
                <BarChart data={taskStatusData} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(232, 224, 213, 0.6)" />
                  <XAxis dataKey="stage" stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <YAxis allowDecimals={false} stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <Tooltip content={<CustomTooltip unit="tasks" />} />
                  <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {taskStatusData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="panel-footer">
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.accent }} />
              <span className="legend-txt">In Progress</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.warning }} />
              <span className="legend-txt">In Review</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.success }} />
              <span className="legend-txt">Completed</span>
            </div>
          </div>
        </div>

        {/* CHART 3: Portfolio Budget & Billing Trajectory */}
        <div className="tenant-chart-panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Portfolio Budget &amp; Billing</h3>
              <span className="panel-sub">Quarterly project budgets vs billed invoices (₹ Lakhs)</span>
            </div>
            <span className="chart-badge badge-gold">
              {totalBudgetLakhs > 0 ? `₹${totalBudgetLakhs}L Portfolio` : 'Live Tracking'}
            </span>
          </div>

          <div className="chart-container">
            {financialTrajectoryData.length === 0 ? (
              <div className="tenant-chart-empty">
                <TrendingUp size={28} style={{ color: '#B89A74', opacity: 0.7, marginBottom: '8px' }} />
                <span className="tenant-chart-empty-title">No budget or billing data in {fiscalRange}</span>
                <span className="tenant-chart-empty-sub">Add project budgets or invoices to view trajectory</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={225}>
                <AreaChart data={financialTrajectoryData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tenantBudgetGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={THEME.accent} stopOpacity={0.42} />
                      <stop offset="95%" stopColor={THEME.accent} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="tenantBilledGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={THEME.espresso} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={THEME.espresso} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(232, 224, 213, 0.6)" />
                  <XAxis dataKey="month" stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <YAxis stroke="#7B6F63" fontSize={11} tickLine={false} axisLine={{ stroke: '#E8E0D5' }} />
                  <Tooltip content={<CustomTooltip unit="₹L" />} />
                  <Area type="monotone" dataKey="budget" name="Project Budgets" stroke={THEME.accent} strokeWidth={2.4} fillOpacity={1} fill="url(#tenantBudgetGrad)" />
                  <Area type="monotone" dataKey="billed" name="Billed Invoices" stroke={THEME.espresso} strokeWidth={2} fillOpacity={1} fill="url(#tenantBilledGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="panel-footer">
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.accent }} />
              <span className="legend-txt">Project Budgets (₹L)</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: THEME.espresso }} />
              <span className="legend-txt">Billed Invoices (₹L)</span>
            </div>
          </div>
        </div>

        {/* CHART 4: Studio Discipline & Category Split (Donut) */}
        <div className="tenant-chart-panel donut-card">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Studio Discipline Share</h3>
              <span className="panel-sub">Active projects grouped by practice category</span>
            </div>
            <span className="chart-badge badge-taupe">
              {workloadData.length > 0 ? `${workloadData.length} Categories` : 'Studio'}
            </span>
          </div>

          <div className="donut-body-row">
            {workloadData.length === 0 ? (
              <div className="tenant-chart-empty" style={{ width: '100%' }}>
                <Building size={26} style={{ color: '#B89A74', opacity: 0.7, marginBottom: '6px' }} />
                <span className="tenant-chart-empty-title">No categorized projects in {fiscalRange}</span>
                <span className="tenant-chart-empty-sub">Categorize projects to visualize discipline distribution</span>
              </div>
            ) : (
              <>
                <div className="donut-circle-wrap">
                  <PieChart width={148} height={148}>
                    <Pie data={workloadData} cx="50%" cy="50%" innerRadius={45} outerRadius={65} paddingAngle={4} dataKey="value">
                      {workloadData.map((entry, idx) => (
                        <Cell key={entry.name || idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val, name, props) => [`${val}% (${props?.payload?.count || 0})`, name]} />
                  </PieChart>
                  <div className="donut-center-stat">
                    <strong>{filteredProjects.length}</strong>
                    <span>Projects</span>
                  </div>
                </div>

                <div className="donut-labels-col">
                  {workloadData.map((item) => (
                    <div key={item.name} className="donut-stat-row">
                      <div className="donut-stat-main">
                        <div className="donut-name-box">
                          <span className="donut-indicator" style={{ backgroundColor: item.color }} />
                          <span className="donut-title">{item.name}</span>
                        </div>
                        <strong className="donut-pct">{item.count} ({item.value}%)</strong>
                      </div>
                      <div className="donut-progress-bar-bg">
                        <div
                          className="donut-progress-bar-fill"
                          style={{ width: `${item.value}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label, unit = '' }) {
  if (active && payload && payload.length) {
    return (
      <div className="tenant-chart-tooltip">
        <p className="tooltip-heading">{label}</p>
        <div className="tooltip-entries">
          {payload.map((p, idx) => (
            <div key={idx} className="tooltip-entry">
              <span className="tooltip-legend-dot" style={{ backgroundColor: p.color || p.stroke || p.fill }} />
              <span className="tooltip-name">{p.name}:</span>
              <strong className="tooltip-val">{p.value}{unit ? ` ${unit}` : ''}</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

export default TenantStudioAnalytics;
