import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  GitCommit,
  ArrowRight,
  RotateCw,
  Plus,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowUpRight
} from 'lucide-react';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { taskAdvancedService } from '../../services/taskAdvancedService';
import { formatDate } from '../../utils/formatDate';
import { extractErrorMessage } from '../../utils/errorHandler';
import './TaskGanttView.css';

export function TaskGanttView({
  selectedProjectId,
  projectOptions = [],
  onSelectProject,
  onSelectTask,
  onTaskShifted
}) {
  const [ganttData, setGanttData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Shift Dates Modal State (POST /tasks/:id/shift)
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftTaskId, setShiftTaskId] = useState('');
  const [shiftDays, setShiftDays] = useState(1);
  const [shiftCascade, setShiftCascade] = useState(true);
  const [shiftSkipWeekends, setShiftSkipWeekends] = useState(true);
  const [shiftLoading, setShiftLoading] = useState(false);

  // 1. Fetch Gantt Data (GET /projects/:projectId/gantt)
  const fetchGantt = useCallback(async () => {
    if (!selectedProjectId) {
      setGanttData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await taskAdvancedService.getProjectGantt(selectedProjectId);
      setGanttData(res);
    } catch (err) {
      console.warn('Gantt fetch error:', err);
      setError(extractErrorMessage(err, 'Failed to load Gantt chart'));
      setGanttData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    fetchGantt();
  }, [fetchGantt]);

  // 2. Shift Task Dates (POST /tasks/:id/shift)
  const handleShiftTask = async (e) => {
    e.preventDefault();
    if (!shiftTaskId) return;

    setShiftLoading(true);
    try {
      await taskAdvancedService.shiftTaskDates(shiftTaskId, {
        days: Number(shiftDays),
        cascade: Boolean(shiftCascade),
        skipNonWorkingDays: Boolean(shiftSkipWeekends)
      });
      setShiftModalOpen(false);
      await fetchGantt();
      if (onTaskShifted) onTaskShifted();
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to shift task dates'));
    } finally {
      setShiftLoading(false);
    }
  };

  // Scheduled tasks from payload
  const scheduledTasks = Array.isArray(ganttData?.tasks)
    ? ganttData.tasks
    : (Array.isArray(ganttData?.scheduled) ? ganttData.scheduled : []);

  const unscheduledTasks = Array.isArray(ganttData?.unscheduled) ? ganttData.unscheduled : [];

  // Compute timeline boundaries
  const allDates = scheduledTasks
    .flatMap((t) => [t.startDate ? new Date(t.startDate) : null, t.dueDate ? new Date(t.dueDate) : null])
    .filter((d) => d && !isNaN(d.getTime()));

  const minDate = allDates.length > 0 ? new Date(Math.min(...allDates.map((d) => d.getTime()))) : new Date();
  const maxCalculatedDate = allDates.length > 0 ? new Date(Math.max(...allDates.map((d) => d.getTime()))) : new Date();
  const rawDiff = Math.max(0, Math.ceil((maxCalculatedDate - minDate) / (1000 * 60 * 60 * 24)));
  const totalSpanDays = Math.max(14, rawDiff + 5);
  const maxDate = new Date(minDate.getTime() + totalSpanDays * 86400000);

  const getPositionPercent = (dateStr) => {
    if (!dateStr) return 0;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 0;
    const diff = Math.max(0, Math.ceil((d - minDate) / (1000 * 60 * 60 * 24)));
    return Math.min(100, Math.max(0, (diff / totalSpanDays) * 100));
  };

  const getStatusColor = (status) => {
    switch (String(status).toUpperCase()) {
      case 'DONE':
      case 'COMPLETED':
        return '#1F6B41';
      case 'IN_REVIEW':
        return '#B45309';
      case 'IN_PROGRESS':
        return '#B08D57';
      case 'CANCELLED':
        return '#9A8E7F';
      default:
        return '#6F6254';
    }
  };

  // Evenly-spaced axis ticks (6 ticks across the span)
  const tickCount = 6;
  const ticks = Array.from({ length: tickCount }, (_, idx) => {
    const pct = (idx / (tickCount - 1)) * 100;
    const dt = new Date(minDate.getTime() + (idx / (tickCount - 1)) * totalSpanDays * 86400000);
    return {
      pct,
      label: dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      isFirst: idx === 0,
      isLast: idx === tickCount - 1
    };
  });

  // Today marker line if within visible timeline span
  const todayTime = new Date().setHours(0, 0, 0, 0);
  const minTime = new Date(minDate).setHours(0, 0, 0, 0);
  const maxTime = new Date(maxDate).setHours(0, 0, 0, 0);
  const todayPct =
    todayTime >= minTime && todayTime <= maxTime
      ? Math.min(100, Math.max(0, ((todayTime - minTime) / Math.max(1, maxTime - minTime)) * 100))
      : null;

  return (
    <div className="gantt-card">
      {/* TOP CONTROLS */}
      <div className="gantt-topbar">
        <div className="gantt-title-group">
          <span className="gantt-icon-tile">
            <GitCommit size={18} />
          </span>
          <div>
            <h3 className="gantt-title">Interactive Gantt &amp; Timeline</h3>
            <span className="gantt-subtitle">
              Project schedule, task dependencies, and cascade date shifting.
            </span>
          </div>
        </div>

        <div className="gantt-controls">
          {projectOptions.length > 0 && (
            <div className="gantt-project-picker">
              <Select
                value={selectedProjectId || ''}
                onChange={(e) => onSelectProject(e.target.value)}
                placeholder="Select Project for Gantt..."
                options={projectOptions}
              />
            </div>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={fetchGantt}
            disabled={loading || !selectedProjectId}
          >
            <RotateCw size={13} className={loading ? 'spin-icon' : ''} style={{ marginRight: '4px' }} />
            Refresh
          </Button>
        </div>
      </div>

      {/* BODY */}
      {!selectedProjectId ? (
        <div className="gantt-empty-state">
          <GitCommit size={32} style={{ color: '#B8A996', margin: '0 auto 10px' }} />
          <h4 style={{ margin: '0 0 6px', fontWeight: 600, color: '#1E1A17' }}>Select a project to view its Gantt timeline</h4>
          <p style={{ margin: 0, fontSize: '13px' }}>
            Choose a project from the dropdown above to load scheduled tasks, dependencies, and timelines.
          </p>
        </div>
      ) : loading ? (
        <div className="gantt-empty-state">
          <RotateCw size={22} className="spin-icon" style={{ margin: '0 auto 10px', color: '#7B6F62' }} />
          <div>Loading interactive Gantt schedule...</div>
        </div>
      ) : error ? (
        <div style={{ padding: '24px', textAlign: 'center', color: '#B42318', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px' }}>
          <AlertTriangle size={22} style={{ margin: '0 auto 8px' }} />
          <div>{error}</div>
        </div>
      ) : scheduledTasks.length === 0 ? (
        <div className="gantt-empty-state">
          <Calendar size={32} style={{ color: '#B8A996', margin: '0 auto 10px' }} />
          <h4 style={{ margin: '0 0 6px', fontWeight: 600, color: '#1E1A17' }}>No scheduled tasks in this project</h4>
          <p style={{ margin: '0 0 10px', fontSize: '13px' }}>
            Tasks must have a Start Date and Due Date to appear on the Gantt timeline.
          </p>
          {unscheduledTasks.length > 0 && (
            <div style={{ fontSize: '12px', color: '#6E6256', fontWeight: 500 }}>
              {unscheduledTasks.length} unscheduled task{unscheduledTasks.length > 1 ? 's' : ''} without dates
            </div>
          )}
        </div>
      ) : (
        <div className="gantt-board-wrap">
          <div className="gantt-board-inner">
            {/* TIMELINE AXIS HEADER */}
            <div className="gantt-axis-header">
              <div className="gantt-axis-left">
                <span>Task &amp; Details</span>
                <span className="gantt-span-pill">{totalSpanDays} Days</span>
              </div>
              <div className="gantt-axis-right">
                <div className="gantt-ticks-row">
                  {ticks.map((tk) => (
                    <span
                      key={tk.pct}
                      className={`gantt-tick-label ${tk.isFirst ? 'is-first' : ''} ${tk.isLast ? 'is-last' : ''}`}
                      style={{ left: `${tk.pct}%` }}
                    >
                      {tk.label}
                    </span>
                  ))}
                  {todayPct !== null && (
                    <span className="gantt-today-badge" style={{ left: `${todayPct}%` }}>
                      Today
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* TASKS TIMELINE ROWS */}
            <div>
              {scheduledTasks.map((t) => {
                const id = t.id || t._id;
                const title = t.title || t.name || 'Untitled';
                const leftPercent = getPositionPercent(t.startDate);
                const rightPercent = getPositionPercent(t.dueDate);
                const widthPercent = Math.max(4, rightPercent - leftPercent);
                const color = getStatusColor(t.status);
                const startD = t.startDate ? new Date(t.startDate) : null;
                const endD = t.dueDate ? new Date(t.dueDate) : null;
                const durationDays =
                  startD && endD && !isNaN(startD.getTime()) && !isNaN(endD.getTime())
                    ? Math.max(1, Math.round((endD - startD) / 86400000) + 1)
                    : null;

                return (
                  <div key={id} className="gantt-row">
                    {/* Left Label */}
                    <div
                      className="gantt-row-left"
                      onClick={() => onSelectTask && onSelectTask(t)}
                    >
                      <div className="gantt-row-title" title={title}>{title}</div>
                      <div className="gantt-row-meta">
                        <span className="gantt-status-tag" style={{ color }}>
                          <span className="gantt-status-dot" style={{ backgroundColor: color }} />
                          {(t.status || 'TODO').replace('_', ' ')}
                        </span>
                        {durationDays && <span>• {durationDays}d</span>}
                        {t.assignee && <span>• {t.assignee.name || t.assignee}</span>}
                      </div>
                    </div>

                    {/* Right Timeline Bar */}
                    <div className="gantt-row-track-cell">
                      <div className="gantt-track">
                        {ticks.slice(1, -1).map((tk) => (
                          <div key={tk.pct} className="gantt-gridline" style={{ left: `${tk.pct}%` }} />
                        ))}
                        {todayPct !== null && (
                          <div className="gantt-today-line" style={{ left: `${todayPct}%` }} />
                        )}
                        <div
                          className="gantt-bar"
                          style={{
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                            backgroundColor: color,
                            justifyContent: widthPercent > 18 ? 'space-between' : 'center'
                          }}
                          title={`${title} (${formatDate(t.startDate)} – ${formatDate(t.dueDate)})`}
                          onClick={() => onSelectTask && onSelectTask(t)}
                        >
                          {widthPercent > 18 && (
                            <span className="gantt-bar-label">{title}</span>
                          )}
                          <button
                            type="button"
                            className="gantt-shift-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShiftTaskId(id);
                              setShiftModalOpen(true);
                            }}
                            title="Shift Schedule Dates"
                          >
                            Shift
                          </button>
                        </div>
                        {widthPercent <= 18 && (
                          <div
                            className="gantt-bar-outside-label"
                            style={{ left: `calc(${leftPercent}% + ${widthPercent}% + 8px)` }}
                          >
                            {title}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* FOOTER LEGEND */}
            <div className="gantt-footer">
              <div className="gantt-legend">
                <span className="gantt-legend-item">
                  <span className="gantt-status-dot" style={{ backgroundColor: '#6F6254' }} /> To Do
                </span>
                <span className="gantt-legend-item">
                  <span className="gantt-status-dot" style={{ backgroundColor: '#B08D57' }} /> In Progress
                </span>
                <span className="gantt-legend-item">
                  <span className="gantt-status-dot" style={{ backgroundColor: '#B45309' }} /> In Review
                </span>
                <span className="gantt-legend-item">
                  <span className="gantt-status-dot" style={{ backgroundColor: '#1F6B41' }} /> Completed
                </span>
                {todayPct !== null && (
                  <span className="gantt-legend-item">
                    <span className="gantt-status-dot" style={{ backgroundColor: '#B08D57', borderRadius: 1, width: 10, height: 2 }} /> Today
                  </span>
                )}
              </div>
              <span>
                {scheduledTasks.length} scheduled
                {unscheduledTasks.length > 0 ? ` • ${unscheduledTasks.length} unscheduled` : ''}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SHIFT TASK DATES MODAL (POST /tasks/:id/shift) */}
      <Modal
        isOpen={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        title="Shift Schedule Dates"
        maxWidth="440px"
      >
        <form onSubmit={handleShiftTask} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#6B7280' }}>
            Advance or delay task dates with automatic dependency cascade and weekend skipping.
          </p>

          <div>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '6px' }}>
              Days to Shift (use positive for delay, negative for advance)
            </label>
            <Input
              type="number"
              value={shiftDays}
              onChange={(e) => setShiftDays(e.target.value)}
              required
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={shiftCascade}
              onChange={(e) => setShiftCascade(e.target.checked)}
            />
            <span>Cascade recursively to downstream successor tasks</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={shiftSkipWeekends}
              onChange={(e) => setShiftSkipWeekends(e.target.checked)}
            />
            <span>Skip weekends (advance Saturday / Sunday to Monday)</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
            <Button variant="secondary" onClick={() => setShiftModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={shiftLoading}>
              {shiftLoading ? 'Shifting...' : 'Shift Dates'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default TaskGanttView;

