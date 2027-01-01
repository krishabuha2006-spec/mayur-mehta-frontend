import { apiClient } from './apiClient';
import { timeService } from './timeService';

/**
 * Module M2.2: Task Advanced Service
 * Handles:
 * - Task Dependencies & Interactive Gantt (/tasks/:id/dependencies, /tasks/:id/shift, /projects/:projectId/gantt)
 * - Task Reminders (/tasks/:id/reminders)
 * - Task Re-assignment (/tasks/:id/reassign, /tasks/reassign-bulk)
 * - Work Review Workflow (/tasks/:id/review/submit, /approve, /reject, /review/history, /company/review-tasks-pending)
 * - Time Tracking & Live Stopwatch (/tasks/:id/time, /time/timer/*, /time/summary, /projects/:projectId/time)
 */

function unwrap(res) {
  if (!res) return null;
  const body = res?.data !== undefined ? res.data : res;
  return body?.data !== undefined ? body.data : body;
}

/**
 * Executes a task review action and falls back cleanly to updating task status
 * when the task entered IN_REVIEW directly without a pending M2.2 review record.
 */
async function executeTaskReviewAction(taskId, { endpoint, body, fallbackStatus, fallbackReason }) {
  const applyStatusFallback = async () => {
    const statusRes = await apiClient.put(
      `/tasks/${taskId}/status`,
      { status: fallbackStatus, ...(fallbackReason ? { reason: fallbackReason } : {}) },
      { silent: true, suppressNotFound: true }
    );
    return unwrap(statusRes);
  };

  try {
    const taskRes = await apiClient.get(`/tasks/${taskId}`, { silent: true }).catch(() => null);
    const task = unwrap(taskRes);
    const revState = String(task?.reviewStatus || task?.review?.status || '').toUpperCase();
    const hasPendingFlag = task?.hasPendingReview ?? task?.reviewPending;
    const reviewExplicitlyAbsent =
      hasPendingFlag === false ||
      (revState && revState !== 'PENDING') ||
      (task && task.reviewStatus === null && task.reviewSubmittedAt == null && task.status === 'IN_REVIEW');

    if (reviewExplicitlyAbsent) {
      return await applyStatusFallback();
    }

    const res = await apiClient.post(endpoint, body, { silent: true });
    return unwrap(res);
  } catch (err) {
    const code = err?.response?.data?.error?.code || err?.response?.data?.code;
    if (err?.response?.status === 409 || code === 'REVIEW_NOT_PENDING') {
      return await applyStatusFallback();
    }
    throw err;
  }
}

let isReviewTasksPendingSupported = false;

export const taskAdvancedService = {
  // =========================================================================
  // 1. Task Dependencies & Gantt
  // =========================================================================

  /**
   * GET /tasks/:id/dependencies - Get task predecessors & successors
   */
  getDependencies: async (taskId) => {
    const res = await apiClient.get(`/tasks/${taskId}/dependencies`);
    return unwrap(res);
  },

  /**
   * PUT /tasks/:id/dependencies - Set task predecessors (cycle check enforced)
   * @param {string} taskId
   * @param {string[]|Object} dependsOn - Array of predecessor task IDs
   */
  setDependencies: async (taskId, dependsOn = []) => {
    const predecessorIds = Array.isArray(dependsOn)
      ? dependsOn
      : (dependsOn?.predecessorIds || dependsOn?.dependsOn || []);
    const res = await apiClient.put(`/tasks/${taskId}/dependencies`, { predecessorIds });
    return unwrap(res);
  },

  /**
   * POST /tasks/:id/shift - Shift task dates with cascade & non-working day skip
   * @param {string} taskId
   * @param {Object} options - { days, cascade, skipNonWorkingDays }
   */
  shiftTaskDates: async (taskId, options = {}) => {
    const payload = {
      days: Number(options.days),
      cascade: Boolean(options.cascade),
      skipNonWorkingDays: Boolean(options.skipNonWorkingDays ?? options.skipWeekends ?? true)
    };
    const res = await apiClient.post(`/tasks/${taskId}/shift`, payload);
    return unwrap(res);
  },

  /**
   * GET /projects/:projectId/gantt - Interactive Gantt chart feed
   */
  getProjectGantt: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}/gantt`);
    return unwrap(res);
  },

  // =========================================================================
  // 2. Task Reminders
  // =========================================================================

  /**
   * GET /tasks/:id/reminders - List user's custom reminders on task
   */
  getReminders: async (taskId) => {
    const res = await apiClient.get(`/tasks/${taskId}/reminders`);
    const data = unwrap(res);
    return Array.isArray(data) ? data : (data?.reminders || []);
  },

  /**
   * GET /tasks/reminders/mine - List all active custom reminders for current user
   */
  getMyReminders: async () => {
    try {
      const res = await apiClient.get('/tasks/reminders/mine', { silent: true });
      const data = unwrap(res);
      return Array.isArray(data) ? data : (data?.reminders || data?.items || []);
    } catch {
      return [];
    }
  },

  /**
   * POST /tasks/:id/reminders - Create custom reminder on task
   * @param {string} taskId
   * @param {Object} payload - { remindAt, note }
   */
  createReminder: async (taskId, payload) => {
    const res = await apiClient.post(`/tasks/${taskId}/reminders`, payload);
    return unwrap(res);
  },

  /**
   * DELETE /tasks/reminders/:reminderId - Cancel custom reminder
   */
  deleteReminder: async (taskId, reminderId) => {
    const targetReminderId = reminderId || taskId;
    const res = await apiClient.delete(`/tasks/reminders/${targetReminderId}`);
    return unwrap(res);
  },

  // =========================================================================
  // 3. Task Re-assignment
  // =========================================================================

  /**
   * POST /tasks/:id/reassign - Reassign single task
   * @param {string} taskId
   * @param {Object} payload - { newAssigneeId, reason, expectedVersion }
   */
  reassignTask: async (taskId, payload = {}) => {
    const body = {
      newAssigneeId: payload.newAssigneeId || payload.assigneeId,
      ...(payload.reason ? { reason: payload.reason } : {}),
      ...(payload.expectedVersion !== undefined ? { expectedVersion: payload.expectedVersion } : {})
    };
    const res = await apiClient.post(`/tasks/${taskId}/reassign`, body);
    return unwrap(res);
  },

  /**
   * POST /tasks/reassign-bulk/preview - Preview bulk re-assignment impact
   */
  previewBulkReassign: async (payload = {}) => {
    const body = {
      taskIds: payload.taskIds || [],
      newAssigneeId: payload.newAssigneeId || payload.assigneeId,
      ...(payload.reason ? { reason: payload.reason } : {})
    };
    const res = await apiClient.post('/tasks/reassign-bulk/preview', body);
    return unwrap(res);
  },

  /**
   * POST /tasks/reassign-bulk - Bulk reassign multiple tasks
   * @param {Object} payload - { taskIds, newAssigneeId, reason }
   */
  bulkReassignTasks: async (payload = {}) => {
    const body = {
      taskIds: payload.taskIds || [],
      newAssigneeId: payload.newAssigneeId || payload.assigneeId,
      ...(payload.reason ? { reason: payload.reason } : {})
    };
    const res = await apiClient.post('/tasks/reassign-bulk', body);
    return unwrap(res);
  },

  // =========================================================================
  // 4. Work Review Workflow (QA Gate)
  // =========================================================================

  /**
   * POST /tasks/:id/review/submit - Submit task for review (moves to IN_REVIEW)
   */
  submitForReview: async (taskId, note = '', config = {}) => {
    const res = await apiClient.post(`/tasks/${taskId}/review/submit`, { note }, config);
    return unwrap(res);
  },

  /**
   * POST /tasks/:id/review/approve - Approve task work (moves to DONE)
   */
  approveReview: async (taskId, note = '') => {
    return executeTaskReviewAction(taskId, {
      endpoint: `/tasks/${taskId}/review/approve`,
      body: { note },
      fallbackStatus: 'DONE',
      fallbackReason: note
    });
  },

  /**
   * POST /tasks/:id/review/reject - Reject task work (moves to IN_PROGRESS)
   */
  rejectReview: async (taskId, reason = '') => {
    return executeTaskReviewAction(taskId, {
      endpoint: `/tasks/${taskId}/review/reject`,
      body: { note: reason },
      fallbackStatus: 'IN_PROGRESS',
      fallbackReason: reason
    });
  },

  /**
   * POST /tasks/:id/review/cancel - Cancel task review submission
   */
  cancelReview: async (taskId, note = '') => {
    return executeTaskReviewAction(taskId, {
      endpoint: `/tasks/${taskId}/review/cancel`,
      body: note ? { note } : {},
      fallbackStatus: 'IN_PROGRESS',
      fallbackReason: note
    });
  },

  /**
   * GET /tasks/reviews - List tasks pending review for current reviewer
   */
  getPendingReviews: async (params = {}) => {
    try {
      const res = await apiClient.get('/tasks/reviews', { params, silent: true });
      const data = unwrap(res);
      return Array.isArray(data) ? data : (data?.tasks || data?.reviews || data?.items || []);
    } catch {
      return [];
    }
  },

  /**
   * GET /tasks/:id/review/history - Audit history of task review actions
   */
  getReviewHistory: async (taskId) => {
    const res = await apiClient.get(`/tasks/${taskId}/review/history`);
    const data = unwrap(res);
    return Array.isArray(data) ? data : (data?.history || data?.events || []);
  },

  /**
   * GET /tasks/reviews/count - Pending review tasks count for navbar badge
   */
  getPendingReviewCount: async () => {
    try {
      const res = await apiClient.get('/tasks/reviews/count', { silent: true });
      const data = unwrap(res);
      if (typeof data === 'number') return data;
      return Number(data?.count ?? data?.pendingCount ?? 0);
    } catch {
      return 0;
    }
  },

  // =========================================================================
  // 5. Time Tracking & Live Stopwatch Timer (Delegated to timeService)
  // =========================================================================

  logManualTime: (taskId, payload) => timeService.logManualTime(taskId, payload),
  getTaskTimeLogs: (taskId) => timeService.getTaskTimeLogs(taskId),
  updateTimeLog: (logId, payload) => timeService.updateTimeLog(logId, payload),
  deleteTimeLog: (logId) => timeService.deleteTimeLog(logId),
  startTimer: (payload) => timeService.startTimer(payload),
  stopTimer: (payload) => timeService.stopTimer(payload),
  getActiveTimer: () => timeService.getActiveTimer(),
  getTimeSummary: () => timeService.getTimeSummary(),
  getMyTimeReport: (params) => timeService.getMyTimeReport(params),
  getProjectTimeReport: (projectId, params) => timeService.getProjectTimeReport(projectId, params)
};

export { timeService };
export default taskAdvancedService;

