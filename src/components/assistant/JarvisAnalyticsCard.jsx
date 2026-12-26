import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  BarChart3,
  PieChart as PieIcon,
  TrendingUp,
  Download,
  ExternalLink,
  Sparkles,
  Table2
} from 'lucide-react';
import { downloadExcelWorkbook } from '../../utils/csvExport';

export const VIBRANT_COLORS = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#8B5CF6',
  '#F97316',
  '#14B8A6'
];

function AnimatedSingleChart({ chart }) {
  const [mode, setMode] = useState(chart.chartType || 'bar');
  const data = Array.isArray(chart.data)
    ? chart.data
        .map((d) => ({
          name: String(d?.name ?? d?.label ?? ''),
          value: Number(d?.value ?? d?.count ?? 0)
        }))
        .filter((d) => d.name && Number.isFinite(d.value))
    : [];
  const total = data.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const gradId = `j-grad-${String(chart.id || 'c').replace(/[^a-z0-9]/gi, '')}`;
  const srSummary = `${chart.title || 'Chart'}: ${data.map((d) => `${d.name} ${d.value}`).join(', ')}`;

  if (!data.length || total === 0) {
    return (
      <div className="j-chart-box is-empty">
        <div className="j-chart-head">
          <strong>{chart.title}</strong>
        </div>
        <p className="j-empty-hint">No non-zero records found for this metric yet.</p>
      </div>
    );
  }

  return (
    <div className="j-chart-box" aria-label={srSummary}>
      <div className="j-chart-head">
        <strong>{chart.title}</strong>
        <div className="j-chart-switch" role="group" aria-label="Switch chart type">
          <button
            type="button"
            className={mode === 'bar' ? 'is-active' : ''}
            onClick={() => setMode('bar')}
            title="Bar chart"
            aria-label="Bar chart"
          >
            <BarChart3 size={12} />
          </button>
          <button
            type="button"
            className={mode === 'pie' ? 'is-active' : ''}
            onClick={() => setMode('pie')}
            title="Donut chart"
            aria-label="Donut chart"
          >
            <PieIcon size={12} />
          </button>
          <button
            type="button"
            className={mode === 'area' ? 'is-active' : ''}
            onClick={() => setMode('area')}
            title="Area chart"
            aria-label="Area chart"
          >
            <TrendingUp size={12} />
          </button>
          <button
            type="button"
            className={mode === 'table' ? 'is-active' : ''}
            onClick={() => setMode('table')}
            title="View as table"
            aria-label="View as table"
          >
            <Table2 size={12} />
          </button>
        </div>
      </div>

      {mode === 'table' ? (
        <div className="j-chart-area" style={{ maxHeight: 230, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ position: 'sticky', top: 0, background: 'var(--surface-alt, #f4f0e8)', textAlign: 'left', borderBottom: '1px solid var(--border, #e8e3db)' }}>
                <th style={{ padding: '7px 8px' }}>Label</th>
                <th style={{ padding: '7px 8px', textAlign: 'right' }}>Value</th>
                <th style={{ padding: '7px 8px', textAlign: 'right' }}>Share</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d, idx) => (
                <tr key={`${d.name}-${idx}`} style={{ borderBottom: '1px solid rgba(123,111,98,0.1)' }}>
                  <td style={{ padding: '6px 8px' }}>{d.name}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{d.value}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted, #64748b)' }}>
                    {total ? `${Math.round((d.value / total) * 100)}%` : '0%'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="j-chart-area">
        <ResponsiveContainer width="100%" height={230}>
          {mode === 'pie' ? (
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={80}
                paddingAngle={3}
                isAnimationActive
                animationBegin={80}
                animationDuration={900}
                animationEasing="ease-out"
                label={({ name, percent }) => `${name} ${Math.round((percent || 0) * 100)}%`}
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={VIBRANT_COLORS[i % VIBRANT_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DB', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11.5 }} />
            </PieChart>
          ) : mode === 'area' ? (
            <AreaChart data={data} margin={{ top: 10, right: 14, left: -14, bottom: 4 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.55} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(123,111,98,0.16)" />
              <XAxis dataKey="name" tick={{ fontSize: 11.5 }} />
              <YAxis tick={{ fontSize: 11.5 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DB', fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#6366F1"
                strokeWidth={2.5}
                fill={`url(#${gradId})`}
                isAnimationActive
                animationDuration={1000}
                animationEasing="ease-out"
              />
            </AreaChart>
          ) : (
            <BarChart data={data} margin={{ top: 10, right: 14, left: -14, bottom: 4 }}>
              <defs>
                {VIBRANT_COLORS.map((color, idx) => (
                  <linearGradient key={color} id={`${gradId}-b${idx}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={1} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.62} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(123,111,98,0.16)" />
              <XAxis dataKey="name" tick={{ fontSize: 11.5 }} />
              <YAxis tick={{ fontSize: 11.5 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DB', fontSize: 12 }} />
              <Bar
                dataKey="value"
                radius={[8, 8, 0, 0]}
                isAnimationActive
                animationBegin={100}
                animationDuration={950}
                animationEasing="ease-out"
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={`url(#${gradId}-b${i % VIBRANT_COLORS.length})`} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      )}
    </div>
  );
}

/**
 * Colorful Animated Charts, KPIs & Executive Summary Card
 * Aligned with JARVIS_MASTER_FRONTEND_PRD (1).md Section 10.1.
 * Accepts both multi-chart `charts[]` and legacy single `chartData[]` + `chartType`.
 */
export function JarvisAnalyticsCard({
  title,
  summaryText,
  highlights = [],
  kpis = [],
  charts,
  chartType = 'bar',
  chartData = [],
  link,
  exportFilename = 'JARVIS_Analysis',
  onNavigateDone
}) {
  const navigate = useNavigate();

  const resolvedCharts =
    Array.isArray(charts) && charts.length > 0
      ? charts
      : Array.isArray(chartData) && chartData.length > 0
        ? [{ id: 'primary', title: title || 'Overview', chartType, data: chartData }]
        : [];

  const handleExport = () => {
    const rows = [];
    resolvedCharts.forEach((c) => {
      (c.data || []).forEach((d) => {
        rows.push([
          String(c.title || 'Metric'),
          String(d.name ?? d.label ?? ''),
          Number(d.value ?? d.count ?? 0)
        ]);
      });
    });
    if (rows.length) {
      downloadExcelWorkbook({
        sheetName: String(title || 'Analysis').slice(0, 28),
        headers: ['Chart', 'Label', 'Value'],
        rows,
        filename: `${exportFilename}_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="j-analytics-card"
    >
      <div className="j-analytics-banner">
        <div className="j-analytics-banner-head">
          <Sparkles size={14} />
          <h4>{title || 'Studio Analysis'}</h4>
        </div>
        {summaryText && <p>{summaryText}</p>}
        {Array.isArray(highlights) && highlights.length > 0 && (
          <ul className="j-highlights">
            {highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        )}
      </div>

      {Array.isArray(kpis) && kpis.length > 0 && (
        <div className="j-kpi-grid">
          {kpis.map((kpi, idx) => {
            const accent = kpi.color || VIBRANT_COLORS[idx % VIBRANT_COLORS.length];
            return (
              <motion.div
                key={kpi.label || idx}
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: idx * 0.06, duration: 0.3 }}
                className="j-kpi-tile"
                style={{ borderTopColor: accent }}
              >
                <span className="j-kpi-label">{kpi.label}</span>
                <strong className="j-kpi-value" style={{ color: accent }}>
                  {kpi.value}
                </strong>
                {kpi.trend && <small className="j-kpi-trend">{kpi.trend}</small>}
              </motion.div>
            );
          })}
        </div>
      )}

      {resolvedCharts.length > 0 && (
        <div className="j-charts-grid">
          {resolvedCharts.map((c, idx) => (
            <AnimatedSingleChart key={c.id || idx} chart={c} />
          ))}
        </div>
      )}

      <div className="j-analytics-foot">
        <button
          type="button"
          className="j-chip-link"
          onClick={handleExport}
          disabled={!resolvedCharts.length}
        >
          <Download size={12} /> Export Excel
        </button>
        {link && (
          <button
            type="button"
            className="j-chip-link is-primary"
            onClick={() => {
              navigate(link.to);
              onNavigateDone?.();
            }}
          >
            {link.label} <ExternalLink size={12} />
          </button>
        )}
      </div>
    </motion.div>
  );
}

export default JarvisAnalyticsCard;
