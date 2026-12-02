import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { WidgetCard } from '../WidgetCard/WidgetCard';
import { SegmentedToggle } from '../../common/SegmentedToggle/SegmentedToggle';
import { dashboardService } from '../../../services/dashboardService';
import { CHART_RANGES } from '../../../constants/enums';
import './ChartWidget.css';

const RANGE_OPTIONS = [
  { label: 'Today', value: CHART_RANGES.TODAY },
  { label: 'Last 15 Days', value: CHART_RANGES.LAST_15_DAYS }
];

const BAR_COLORS = {
  'To Do': '#8C7F70',
  'In Progress': '#B89A74',
  'In Review': '#C68B3C',
  Completed: '#4F775A',
  Urgent: '#B42318',
  High: '#C68B3C',
  Medium: '#B89A74',
  Low: '#8C7F70'
};

export function ChartWidget({
  widgetKey,
  title,
  scope = 'user',
  refreshTick = 0,
  onHide,
  onRemove,
  style = {}
}) {
  const [range, setRange] = useState(CHART_RANGES.TODAY);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashboardService.getWidgetData(widgetKey, scope, range);
      setData(result);
    } catch {
      setError('Failed to load chart data');
    } finally {
      setLoading(false);
    }
  }, [widgetKey, scope, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshTick]);

  const series = data?.series || [];
  const isBarMode = data?.chartKind === 'bar' || range === CHART_RANGES.TODAY;

  return (
    <WidgetCard
      title={title}
      loading={loading}
      error={error}
      onRetry={fetchData}
      onHide={onHide}
      onRemove={onRemove}
      headerAction={
        <SegmentedToggle
          size="sm"
          options={RANGE_OPTIONS}
          value={range}
          onChange={setRange}
        />
      }
      style={style}
    >
      <div className="chart-widget-body">
        {series.length > 0 ? (
          <ResponsiveContainer width="100%" height={185}>
            {isBarMode ? (
              <BarChart data={series} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(183, 175, 166, 0.25)" />
                <XAxis
                  dataKey="name"
                  stroke="#B7AFA6"
                  tick={{ fill: '#6E6256', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(183, 175, 166, 0.35)' }}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#B7AFA6"
                  tick={{ fill: '#8C847A', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(183, 175, 166, 0.35)' }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(184, 154, 116, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid rgba(183, 175, 166, 0.4)',
                    boxShadow: '0 4px 16px rgba(46, 40, 34, 0.1)',
                    fontSize: '12px'
                  }}
                />
                <Bar dataKey="value" name="Tasks" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {series.map((entry, idx) => (
                    <Cell key={entry.name || idx} fill={BAR_COLORS[entry.name] || '#7B6F62'} />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <AreaChart data={series} margin={{ top: 10, right: 12, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id={`widgetAreaGrad-${widgetKey}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B89A74" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#B89A74" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(183, 175, 166, 0.25)" />
                <XAxis
                  dataKey="name"
                  stroke="#B7AFA6"
                  tick={{ fill: '#6E6256', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(183, 175, 166, 0.35)' }}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#B7AFA6"
                  tick={{ fill: '#8C847A', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(183, 175, 166, 0.35)' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid rgba(183, 175, 166, 0.4)',
                    boxShadow: '0 4px 16px rgba(46, 40, 34, 0.1)',
                    fontSize: '12px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="Tasks"
                  stroke="#7B6F62"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill={`url(#widgetAreaGrad-${widgetKey})`}
                  dot={{ r: 2.5, fill: '#7B6F62' }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="chart-empty-canvas">
            <div className="chart-blueprint-grid" />
            <div className="chart-empty-badge">
              <span className="chart-empty-pill">
                {data?.emptyMessage || `No recorded activity for ${range === CHART_RANGES.TODAY ? 'today' : 'last 15 days'}`}
              </span>
            </div>
          </div>
        )}
      </div>
    </WidgetCard>
  );
}
