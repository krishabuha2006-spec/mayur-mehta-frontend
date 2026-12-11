import { DEFAULT_WIDGETS_LAYOUT, AVAILABLE_WIDGETS } from '../constants/widgets';
import { getAccessToken, decodeJwtPayload } from './apiClient';
import { projectService } from './projectService';
import { taskService } from './taskService';
import { teamService } from './teamService';
import { companyService } from './companyService';
import { billingService } from './billingService';

// Short-lived request deduplication cache so Dashboard KPIs + 10 widgets share 1 API call per resource
const DASH_CACHE_TTL_MS = 8000;
const _dashCache = new Map();

function cachedFetch(key, fetcher) {
  const now = Date.now();
  const entry = _dashCache.get(key);
  if (entry) {
    if (entry.promise) return entry.promise;
    if (now - entry.ts < DASH_CACHE_TTL_MS) return Promise.resolve(entry.value);
  }
  const promise = Promise.resolve()
    .then(fetcher)
    .then((val) => {
      _dashCache.set(key, { value: val, ts: Date.now(), promise: null });
      return val;
    })
    .catch((err) => {
      _dashCache.delete(key);
      throw err;
    });
  _dashCache.set(key, { promise, ts: now });
  return promise;
}

function getCurrentUserId(explicitUserId = null) {
  if (explicitUserId) return String(explicitUserId);
  try {
    const raw = sessionStorage.getItem('mm_user_session') || localStorage.getItem('mm_user_session');
    if (raw) {
      const parsed = JSON.parse(raw);
      const uid = parsed?.user?.id || parsed?.user?._id;
      if (uid) return String(uid);
    }
  } catch {
    // ignore storage access issues
  }
  const token = getAccessToken();
  const payload = token ? decodeJwtPayload(token) : null;
  const jwtId = payload?.sub || payload?.userId || payload?.id || payload?._id;
  return jwtId ? String(jwtId) : null;
}

function extractTaskProjectIds(tasks = []) {
  const ids = new Set();
  tasks.forEach((t) => {
    const pid = t?.projectId?._id || t?.projectId?.id || t?.projectId || t?.project?._id || t?.project?.id;
    if (pid) ids.add(String(pid));
  });
  return ids;
}

function filterProjectsForScope(projects = [], scope = 'user', userId = null, userTaskProjectIds = new Set()) {
  if (scope !== 'user') return projects;
  if (!userId && userTaskProjectIds.size === 0) return projects;

  return projects.filter((p) => {
    if (!p) return false;
    const pid = String(p._id || p.id || '');
    if (pid && userTaskProjectIds.has(pid)) return true;
    if (!userId) return false;

    const mgrId = p.managerId?._id || p.managerId?.id || p.managerId || p.projectManagerId || p.manager?._id || p.manager?.id;
    if (mgrId && String(mgrId) === userId) return true;

    const creatorId = p.createdBy?._id || p.createdBy?.id || p.createdBy;
    if (creatorId && String(creatorId) === userId) return true;

    if (Array.isArray(p.members)) {
      const matched = p.members.some((m) => {
        const mid = m?.userId?._id || m?.userId?.id || m?.userId || m?.user?._id || m?.user?.id || m?._id || m?.id || m;
        return mid && String(mid) === userId;
      });
      if (matched) return true;
    }

    return false;
  });
}

const COMPLETED_TASK_STATUSES = new Set(['DONE', 'COMPLETED', 'Completed']);
const TERMINAL_TASK_STATUSES = new Set(['DONE', 'COMPLETED', 'Completed', 'CANCELLED', 'Cancelled']);

function isTaskCompleted(task) {
  return Boolean(task && COMPLETED_TASK_STATUSES.has(task.status));
}

function isTaskOpen(task) {
  return Boolean(task && !TERMINAL_TASK_STATUSES.has(task.status));
}

function isTaskOverdue(task, now = new Date()) {
  if (!isTaskOpen(task) || !task?.dueDate) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return due < startOfToday || task.status === 'Overdue';
}

function isTaskDueToday(task, now = new Date()) {
  if (!isTaskOpen(task) || !task?.dueDate) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return (
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate()
  );
}

function isTaskDueThisWeek(task, now = new Date()) {
  if (!isTaskOpen(task) || !task?.dueDate) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfWeek = new Date(startOfToday);
  endOfWeek.setDate(endOfWeek.getDate() + 7);
  return due >= startOfToday && due <= endOfWeek;
}

function computeAvailableCount(layoutWidgets = []) {
  const visibleKeys = new Set(
    layoutWidgets.filter((w) => w && w.visible !== false).map((w) => w.key)
  );
  return AVAILABLE_WIDGETS.filter((w) => !visibleKeys.has(w.key)).length;
}

function formatStatusLabel(rawStatus = '') {
  const s = String(rawStatus || '').toUpperCase();
  if (s === 'NOT_STARTED') return 'Not Started';
  if (s === 'IN_PROGRESS' || s === 'ACTIVE') return 'In Progress';
  if (s === 'ON_HOLD') return 'On Hold';
  if (s === 'COMPLETED' || s === 'DONE') return 'Completed';
  if (s === 'IN_REVIEW') return 'In Review';
  if (s === 'CANCELLED') return 'Cancelled';
  if (s === 'TODO') return 'To Do';
  return rawStatus ? String(rawStatus).replace(/_/g, ' ') : 'In Progress';
}

function mergeWithDefaultLayout(storedWidgets = []) {
  const byKey = new Map();
  storedWidgets.forEach((w) => {
    if (w && w.key) byKey.set(w.key, w);
  });
  const storedOrdered = storedWidgets
    .filter((w) => w && w.key)
    .map((w) => {
      const def = DEFAULT_WIDGETS_LAYOUT.find((d) => d.key === w.key);
      return def ? { ...def, ...w } : w;
    });
  const missingDefaults = DEFAULT_WIDGETS_LAYOUT.filter((def) => !byKey.has(def.key));
  return [...storedOrdered, ...missingDefaults];
}

async function fetchScopedTasksWithBuckets(scope = 'user') {
  return cachedFetch(`tasks_${scope}`, async () => {
    if (scope === 'user') {
      try {
        const myData = await taskService.getMyTasks();
        const grouped = [
          ...(myData?.overdue || []),
          ...(myData?.today || []),
          ...(myData?.thisWeek || []),
          ...(myData?.later || []),
          ...(myData?.noDueDate || [])
        ];
        const seen = new Set();
        const list = grouped.filter((t) => {
          const id = t?._id || t?.id;
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        return { list, myData };
      } catch {
        return { list: [], myData: null };
      }
    }
    try {
      const res = await taskService.getTasks({ limit: 100 });
      const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      return { list, myData: null };
    } catch {
      return { list: [], myData: null };
    }
  });
}

async function fetchScopedTasks(scope = 'user') {
  const { list } = await fetchScopedTasksWithBuckets(scope);
  return list;
}

export const dashboardService = {
  computeAvailableCount,

  getWidgetsLayout: async (scope = 'user') => {
    let savedLocked = true;
    try {
      const lockRaw = localStorage.getItem(`mm_dashboard_locked_${scope}`);
      if (lockRaw === 'false') savedLocked = false;
      const stored = localStorage.getItem(`mm_dashboard_layout_${scope}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const merged = mergeWithDefaultLayout(parsed);
          return {
            scope,
            isLocked: savedLocked,
            availableCount: computeAvailableCount(merged),
            widgets: merged
          };
        }
      }
    } catch {
      // Ignore parse errors and use default
    }
    return {
      scope,
      isLocked: savedLocked,
      availableCount: computeAvailableCount(DEFAULT_WIDGETS_LAYOUT),
      widgets: DEFAULT_WIDGETS_LAYOUT
    };
  },

  resetWidgetsLayout: async (scope = 'user') => {
    try {
      localStorage.removeItem(`mm_dashboard_layout_${scope}`);
      localStorage.removeItem(`mm_dashboard_locked_${scope}`);
    } catch {}
    return {
      scope,
      isLocked: true,
      availableCount: computeAvailableCount(DEFAULT_WIDGETS_LAYOUT),
      widgets: DEFAULT_WIDGETS_LAYOUT
    };
  },

  getWidgetData: async (widgetKey, scope = 'user', range = 'today') => {
    try {
      // 1. Ongoing Projects List Widget
      if (widgetKey === 'project-ongoing') {
        const [res, scopedTasks] = await Promise.all([
          projectService.getProjects({ limit: 50 }),
          scope === 'user' ? fetchScopedTasks('user') : Promise.resolve([])
        ]);
        const rawList = Array.isArray(res) ? res : (res?.data || []);
        const currentUid = getCurrentUserId();
        const userTaskProjectIds = extractTaskProjectIds(scopedTasks);
        const list = filterProjectsForScope(rawList, scope, currentUid, userTaskProjectIds);

        const ongoing = list.filter((p) => {
          const st = String(p?.status || '').toUpperCase();
          return st === 'IN_PROGRESS' || st === 'ACTIVE' || st === 'NOT_STARTED' || !st;
        });
        const displayList = ongoing.length > 0 ? ongoing : list;

        return {
          key: widgetKey,
          items: displayList.slice(0, 5).map((p) => {
            const pid = p.id || p._id;
            const categoryLabel =
              (typeof p.category === 'string' && p.category) ||
              p.projectCategory?.name ||
              p.category?.name ||
              'Architecture';
            const cityLabel = p.city || p.site?.city || '';
            const subtitleParts = [cityLabel, categoryLabel].filter(Boolean);
            return {
              id: pid,
              title: p.name || p.title || 'Architectural Project',
              subtitle: subtitleParts.join(' • ') || 'Architectural Commission',
              badge: typeof p.progress?.percent === 'number' ? `${p.progress.percent}%` : null,
              status: formatStatusLabel(p.status || 'IN_PROGRESS'),
              rawStatus: p.status || 'IN_PROGRESS',
              route: pid ? `/projects/${pid}` : '/projects'
            };
          }),
          totalCount: displayList.length,
          emptyMessage: 'No active projects found',
          targetRoute: '/projects'
        };
      }

      // 2. Approvals & Revisions Widgets (derived from live review tasks & project stages)
      if (widgetKey === 'approval-pending' || widgetKey === 'revision-pending') {
        const tasks = await fetchScopedTasks(scope);
        const targetRoute = widgetKey === 'revision-pending' ? '/approvals?tab=revisions' : '/approvals?tab=pending';

        if (widgetKey === 'revision-pending') {
          const revTasks = tasks.filter((t) => {
            if (!isTaskOpen(t)) return false;
            const tags = Array.isArray(t.tags) ? t.tags.map((tag) => String(tag).toLowerCase()) : [];
            return (
              tags.some((tag) => tag.includes('rev')) ||
              String(t.reviewStatus || '').toUpperCase() === 'CHANGES_REQUESTED' ||
              String(t.reviewStatus || '').toUpperCase() === 'REJECTED'
            );
          });

          const items = revTasks.map((t) => ({
            id: t.id || t._id,
            title: t.title || 'Architectural Drawing Sheet',
            subtitle: `${t.project?.name || t.projectName || 'Studio Project'} • ${formatStatusLabel(t.priority || 'MEDIUM')}`,
            status: 'Revision',
            rawStatus: 'REVISION',
            route: targetRoute
          }));

          return {
            key: widgetKey,
            items: items.slice(0, 5),
            totalCount: items.length,
            emptyMessage: 'No sheet revisions pending review',
            targetRoute
          };
        }

        const reviewTasks = tasks.filter(
          (t) => t.status === 'IN_REVIEW' || String(t.reviewStatus || '').toUpperCase() === 'PENDING'
        );
        const items = reviewTasks.map((t) => ({
          id: t.id || t._id,
          title: t.title || 'Architectural Drawing Sheet',
          subtitle: `${t.project?.name || t.projectName || 'Studio Project'} • ${formatStatusLabel(t.priority || 'MEDIUM')}`,
          status: 'In Review',
          rawStatus: 'IN_REVIEW',
          route: targetRoute
        }));

        // Also include active project stages awaiting review if fewer than 5 tasks
        if (items.length < 5) {
          const projRes = await cachedFetch('projects_100', () => projectService.getProjects({ limit: 100 })).catch(() => ({ data: [] }));
          const rawProjs = Array.isArray(projRes) ? projRes : (projRes?.data || []);
          const scopedProjs = filterProjectsForScope(rawProjs, scope, getCurrentUserId(), extractTaskProjectIds(tasks));
          const stageLists = await Promise.allSettled(
            scopedProjs.slice(0, 5).map((p) => projectService.getProjectStages(p.id || p._id))
          );
          stageLists.forEach((sr, idx) => {
            if (sr.status !== 'fulfilled' || !Array.isArray(sr.value)) return;
            const proj = scopedProjs[idx];
            sr.value.forEach((stg) => {
              const st = String(stg?.status || '').toUpperCase();
              if (st === 'IN_PROGRESS' || st === 'PENDING') {
                items.push({
                  id: `stg_${proj.id || proj._id}_${stg.id || stg._id}`,
                  title: `${stg.name || stg.stageName || 'Design Stage'} Approval`,
                  subtitle: proj.name || 'Studio Project',
                  status: formatStatusLabel(st),
                  rawStatus: st,
                  route: targetRoute
                });
              }
            });
          });
        }

        return {
          key: widgetKey,
          items: items.slice(0, 5),
          totalCount: items.length,
          emptyMessage: 'All drawing approvals are up to date',
          targetRoute
        };
      }

      // 3. Task Count Widgets (distinct, accurate counts aligned with backend statuses)
      if (['today-task', 'followup-task', 'project-task', 'office-task', 'overdue-task', 'personal-task'].includes(widgetKey)) {
        const { list: tasks, myData } = await fetchScopedTasksWithBuckets(scope);
        const now = new Date();
        let count = 0;

        if (widgetKey === 'today-task') {
          count = myData?.today
            ? myData.today.filter(isTaskOpen).length
            : tasks.filter((t) => isTaskDueToday(t, now)).length;
        } else if (widgetKey === 'overdue-task') {
          count = myData?.overdue
            ? myData.overdue.filter(isTaskOpen).length
            : tasks.filter((t) => isTaskOverdue(t, now)).length;
        } else if (widgetKey === 'followup-task') {
          count = tasks.filter((t) => t.status === 'IN_REVIEW').length;
        } else if (widgetKey === 'project-task') {
          count = tasks.filter((t) => isTaskOpen(t) && Boolean(t.projectId || t.project)).length;
        } else if (widgetKey === 'office-task') {
          const officeTagged = tasks.filter((t) => {
            if (!isTaskOpen(t)) return false;
            const tags = Array.isArray(t.tags) ? t.tags.map((x) => String(x).toLowerCase()) : [];
            return tags.some((x) => x.includes('office') || x.includes('studio') || x.includes('admin'));
          });
          count = officeTagged.length > 0
            ? officeTagged.length
            : (myData?.thisWeek ? myData.thisWeek.filter(isTaskOpen).length : tasks.filter((t) => isTaskDueThisWeek(t, now)).length);
        } else if (widgetKey === 'personal-task') {
          count = myData
            ? tasks.filter(isTaskOpen).length
            : tasks.filter((t) => isTaskOpen(t) && (!t.assignees || t.assignees.length <= 1)).length;
        }

        const routeMap = {
          'today-task': '/tasks?tab=my',
          'overdue-task': '/tasks?tab=my',
          'followup-task': '/approvals?tab=pending',
          'project-task': scope === 'user' ? '/tasks?tab=my' : '/tasks?tab=all',
          'office-task': '/tasks?tab=all',
          'personal-task': '/tasks?tab=my'
        };

        return {
          key: widgetKey,
          count,
          changePercent: 0,
          targetRoute: routeMap[widgetKey] || (scope === 'user' ? '/tasks?tab=my' : '/tasks?tab=all')
        };
      }

      // 4. Task Status & Pending Charts (supports both 'last15days' and 'last_15_days')
      if (widgetKey === 'status-task' || widgetKey === 'pending-task') {
        const tasks = await fetchScopedTasks(scope);
        const isLast15Days = range === 'last15days' || range === 'last_15_days';

        if (isLast15Days) {
          const now = new Date();
          const series = Array.from({ length: 15 }, (_, i) => {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (14 - i));
            const dayStart = d.getTime();
            const dayEnd = dayStart + 86400000;
            const dayLabel = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

            const value = tasks.filter((t) => {
              if (!t) return false;
              if (widgetKey === 'pending-task') {
                if (!isTaskOpen(t) || !t.dueDate) return false;
                const dueMs = new Date(t.dueDate).getTime();
                return dueMs >= dayStart && dueMs < dayEnd;
              }
              const refDate = t.updatedAt || t.createdAt || t.dueDate;
              if (!refDate) return false;
              const ms = new Date(refDate).getTime();
              return ms >= dayStart && ms < dayEnd;
            }).length;

            return {
              name: dayLabel,
              value,
              count: value
            };
          });

          const hasAnyActivity = series.some((s) => s.value > 0);
          return {
            key: widgetKey,
            range,
            chartKind: 'line',
            series: hasAnyActivity ? series : [],
            emptyMessage:
              widgetKey === 'pending-task'
                ? 'No pending tasks due in the last 15 days'
                : 'No task activity recorded in the last 15 days'
          };
        }

        if (widgetKey === 'status-task') {
          const todoCount = tasks.filter((t) => t.status === 'TODO' || t.status === 'pending').length;
          const inProgressCount = tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'in_progress').length;
          const inReviewCount = tasks.filter((t) => t.status === 'IN_REVIEW').length;
          const doneCount = tasks.filter((t) => isTaskCompleted(t)).length;

          const series = [
            { name: 'To Do', value: todoCount, count: todoCount },
            { name: 'In Progress', value: inProgressCount, count: inProgressCount },
            { name: 'In Review', value: inReviewCount, count: inReviewCount },
            { name: 'Completed', value: doneCount, count: doneCount }
          ];

          return {
            key: widgetKey,
            range,
            chartKind: 'bar',
            series: tasks.length > 0 ? series : [],
            emptyMessage: tasks.length === 0 ? 'No tasks scheduled yet' : ''
          };
        }

        // pending-task (range === 'today'): breakdown of open tasks by priority
        const openTasks = tasks.filter(isTaskOpen);
        const urgentCount = openTasks.filter((t) => String(t.priority || '').toUpperCase() === 'URGENT').length;
        const highCount = openTasks.filter((t) => String(t.priority || '').toUpperCase() === 'HIGH').length;
        const mediumCount = openTasks.filter((t) => !t.priority || String(t.priority).toUpperCase() === 'MEDIUM').length;
        const lowCount = openTasks.filter((t) => String(t.priority || '').toUpperCase() === 'LOW').length;

        const series = [
          { name: 'Urgent', value: urgentCount, count: urgentCount },
          { name: 'High', value: highCount, count: highCount },
          { name: 'Medium', value: mediumCount, count: mediumCount },
          { name: 'Low', value: lowCount, count: lowCount }
        ];

        return {
          key: widgetKey,
          range,
          chartKind: 'bar',
          series: openTasks.length > 0 ? series : [],
          emptyMessage: openTasks.length === 0 ? 'All tasks are completed' : ''
        };
      }
    } catch (err) {
      console.warn(`Dynamic widget resolution notice for ${widgetKey}:`, err);
    }

    return {
      key: widgetKey,
      items: [],
      totalCount: 0,
      emptyMessage: `No ${widgetKey.replace('-', ' ')} records found`,
      targetRoute: '/dashboard'
    };
  },

  getSummaryMetrics: async (scope = 'user', explicitUserId = null) => {
    try {
      const [projSummaryRes, tasksSummaryRes, projRes, tasksBundleRes, seatsRes, bootRes, invoicesRes] = await Promise.allSettled([
        scope === 'team' ? cachedFetch('proj_summary', () => projectService.getProjectSummary()) : Promise.resolve(null),
        scope === 'team' ? cachedFetch('tasks_summary', () => taskService.getTasksSummary()) : Promise.resolve(null),
        cachedFetch('projects_100', () => projectService.getProjects({ limit: 100 })),
        fetchScopedTasksWithBuckets(scope),
        cachedFetch('seats', () => teamService.getSeats()),
        cachedFetch('bootstrap', () => companyService.getBootstrap()),
        cachedFetch('invoices_50', () => billingService.getInvoices({ limit: 50 }).catch(() => null))
      ]);

      const projSummary = projSummaryRes.status === 'fulfilled' ? projSummaryRes.value : null;
      const tasksSummary = tasksSummaryRes.status === 'fulfilled' ? tasksSummaryRes.value : null;
      const allProjectsList = projRes.status === 'fulfilled' ? (projRes.value?.data || (Array.isArray(projRes.value) ? projRes.value : [])) : [];
      const tasksBundle = tasksBundleRes.status === 'fulfilled' ? tasksBundleRes.value : { list: [], myData: null };
      const tasksList = Array.isArray(tasksBundle?.list) ? tasksBundle.list : [];
      const myData = tasksBundle?.myData || null;
      const seatsData = seatsRes.status === 'fulfilled' ? seatsRes.value : null;
      const bootData = bootRes.status === 'fulfilled' ? bootRes.value : null;
      const invoicesRaw = invoicesRes.status === 'fulfilled' ? invoicesRes.value : null;
      const invoicesList = Array.isArray(invoicesRaw) ? invoicesRaw : (invoicesRaw?.data || invoicesRaw?.invoices || invoicesRaw?.items || []);

      const currentUid = getCurrentUserId(explicitUserId);
      const userTaskProjectIds = extractTaskProjectIds(tasksList);
      const projectsList = filterProjectsForScope(allProjectsList, scope, currentUid, userTaskProjectIds);

      const totalProjects = scope === 'team' ? (projSummary?.total ?? projectsList.length) : projectsList.length;
      const activeProjectsCount = scope === 'team'
        ? (projSummary?.byStatus?.IN_PROGRESS ??
           projSummary?.byStatus?.inProgress ??
           projectsList.filter((p) => p && ['IN_PROGRESS', 'ACTIVE'].includes(String(p.status || '').toUpperCase())).length)
        : projectsList.filter((p) => p && ['IN_PROGRESS', 'ACTIVE'].includes(String(p.status || '').toUpperCase())).length;
      const completedProjectsCount = scope === 'team'
        ? (projSummary?.byStatus?.COMPLETED ??
           projSummary?.byStatus?.completed ??
           projectsList.filter((p) => p && String(p.status || '').toUpperCase() === 'COMPLETED').length)
        : projectsList.filter((p) => p && String(p.status || '').toUpperCase() === 'COMPLETED').length;
      const notStartedProjectsCount = scope === 'team'
        ? (projSummary?.byStatus?.NOT_STARTED ??
           projSummary?.byStatus?.notStarted ??
           projectsList.filter((p) => p && String(p.status || '').toUpperCase() === 'NOT_STARTED').length)
        : projectsList.filter((p) => p && String(p.status || '').toUpperCase() === 'NOT_STARTED').length;

      const totalTasks = tasksSummary?.totalTasks ?? tasksList.length;
      const completedTasksCount =
        tasksSummary?.byStatus?.COMPLETED ??
        tasksSummary?.byStatus?.completed ??
        tasksList.filter(isTaskCompleted).length;
      const cancelledTasksCount =
        tasksSummary?.byStatus?.CANCELLED ??
        tasksSummary?.byStatus?.cancelled ??
        0;
      const inReviewTasksCount =
        tasksSummary?.byStatus?.IN_REVIEW ??
        tasksSummary?.byStatus?.inReview ??
        tasksList.filter((t) => t && t.status === 'IN_REVIEW').length;

      const pendingTasksCount = tasksSummary
        ? ((tasksSummary.byStatus?.TODO ?? 0) + (tasksSummary.byStatus?.IN_PROGRESS ?? 0) + (tasksSummary.byStatus?.IN_REVIEW ?? 0)) ||
          Math.max(0, totalTasks - (completedTasksCount + cancelledTasksCount))
        : tasksList.filter(isTaskOpen).length;

      const overdueTasksCount = tasksSummary?.overdue ?? (
        myData?.overdue
          ? myData.overdue.filter(isTaskOpen).length
          : tasksList.filter((t) => isTaskOverdue(t)).length
      );

      const seatsUsed = seatsData?.used ?? bootData?.seats?.used ?? 1;
      const seatLimit = seatsData?.limit ?? seatsData?.max ?? bootData?.seats?.limit ?? 10;
      const rawPlan = bootData?.company?.plan || seatsData?.plan || 'FREE';
      const normalizedPlan = String(rawPlan).toUpperCase();

      return {
        projects: projectsList,
        tasks: tasksList,
        invoices: invoicesList,
        activeProjects: activeProjectsCount,
        completedProjects: completedProjectsCount,
        notStartedProjects: notStartedProjectsCount,
        totalProjects,
        pendingTasks: pendingTasksCount,
        completedTasks: completedTasksCount,
        inReviewTasks: inReviewTasksCount,
        overdueTasks: overdueTasksCount,
        totalTasks,
        seatsUsed,
        seatLimit,
        plan: normalizedPlan,
        storageUsedGB: bootData?.company?.storageUsedGB ?? 0,
        storageQuotaGB: normalizedPlan === 'PAID' || normalizedPlan === 'PRO' ? 100 : 10
      };
    } catch (err) {
      console.warn('Dashboard summary metrics notice:', err);
      return {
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
      };
    }
  },

  getAvailableWidgets: async () => {
    return {
      count: AVAILABLE_WIDGETS.length,
      widgets: AVAILABLE_WIDGETS
    };
  },

  updateLayout: async (layoutData) => {
    try {
      if (layoutData?.scope && layoutData?.widgets) {
        localStorage.setItem(`mm_dashboard_layout_${layoutData.scope}`, JSON.stringify(layoutData.widgets));
      }
      if (layoutData?.scope && typeof layoutData?.isLocked === 'boolean') {
        localStorage.setItem(`mm_dashboard_locked_${layoutData.scope}`, String(layoutData.isLocked));
      }
      return { message: 'Layout updated locally' };
    } catch {
      return { message: 'Layout updated locally' };
    }
  }
};

export default dashboardService;
