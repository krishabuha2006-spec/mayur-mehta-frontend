import { apiClient } from './apiClient';
import { taskService } from './taskService';

const SITE_LOG_MARKER = '__SITE_LOG__:';

const parseSiteLogTask = (t) => {
  const tags = Array.isArray(t?.tags) ? t.tags : [];
  if (!tags.includes('SITE_VISIT')) return null;
  const rawDesc = String(t?.description || '');
  const idx = rawDesc.indexOf(SITE_LOG_MARKER);
  let summary = rawDesc;
  let meta = {};
  if (idx >= 0) {
    summary = rawDesc.slice(0, idx).trim();
    try {
      meta = JSON.parse(rawDesc.slice(idx + SITE_LOG_MARKER.length).trim()) || {};
    } catch {
      meta = {};
    }
  }
  return {
    id: t._id || t.id,
    projectId: t.projectId || t.project?._id || t.project?.id || meta.projectId || null,
    date: t.dueDate || t.createdAt || new Date().toISOString(),
    project: t.project?.name || t.projectName || meta.project || 'Site Project',
    engineer: meta.engineer || t.createdBy?.name || 'Site Engineer',
    weather: meta.weather || 'Site Verified',
    laborCount: Number(meta.laborCount) || 0,
    hoursWorked: Number(meta.hoursWorked ?? (t.estimatedMinutes ? +(t.estimatedMinutes / 60).toFixed(1) : 0)) || 0,
    summary: summary || String(t.title || '').replace(/^Site Visit:\s*/i, '') || 'Daily site update',
    tradeBreakdown: meta.tradeBreakdown || 'Site Execution',
    source: 'db_task'
  };
};

/**
 * Site Visit & Audit Log Service
 * Combines MongoDB activity feeds (GET /team/activity, GET /projects/:id/activity)
 * and persisted SITE_VISIT tasks (/projects/:id/tasks).
 */
export const logService = {
  // 1. Get Live Logs & Activity from Backend
  getLogs: async (params = {}) => {
    try {
      const [activityRes, tasksRes] = await Promise.allSettled([
        params.projectId
          ? apiClient.get(`/projects/${params.projectId}/activity`, { params })
          : apiClient.get('/team/activity', { params }),
        params.projectId
          ? taskService.getProjectTasks(params.projectId, { limit: 100 })
          : taskService.getTasks({ limit: 100 })
      ]);

      const siteTaskLogs = [];
      if (tasksRes.status === 'fulfilled') {
        const tList = Array.isArray(tasksRes.value) ? tasksRes.value : (tasksRes.value?.data || []);
        tList.forEach((t) => {
          const parsed = parseSiteLogTask(t);
          if (parsed) siteTaskLogs.push(parsed);
        });
      }

      const activityLogs = [];
      if (activityRes.status === 'fulfilled') {
        const payload = activityRes.value?.data || activityRes.value;
        const list = Array.isArray(payload) ? payload : (payload?.activity || payload?.data || payload?.items || []);
        list.forEach((item, idx) => {
          activityLogs.push({
            id: item._id || item.id || `act_${idx}`,
            projectId: item.projectId || item.metadata?.projectId || null,
            date: item.createdAt || item.date || new Date().toISOString(),
            project: item.metadata?.projectName || item.projectName || item.project || 'Studio Practice',
            engineer: item.actorName || item.actor?.name || item.user?.name || item.userName || 'Studio Architect',
            weather: item.metadata?.weather || 'Operational',
            laborCount: Number(item.metadata?.laborCount) || 0,
            hoursWorked: Number(item.metadata?.hoursWorked) || 0,
            summary: item.actionDescription || item.description || item.action || 'Studio activity record',
            tradeBreakdown: item.metadata?.trade || item.category || item.action || 'Practice Management',
            source: 'activity'
          });
        });
      }

      return [...siteTaskLogs, ...activityLogs].sort(
        (a, b) => new Date(b.date) - new Date(a.date)
      );
    } catch (err) {
      console.warn('GET activity logs backend notice:', err?.message);
      return [];
    }
  },

  // 2. Create New Daily Site Entry persisted in MongoDB (SITE_VISIT task)
  createLog: async (logData) => {
    const cleanSummary = logData.summary?.trim() || 'Daily site progress logged';
    const hoursWorked = Number(logData.hoursWorked) || 8;
    const laborCount = Number(logData.laborCount) || 0;
    const meta = {
      project: logData.project || 'Site Project',
      projectId: logData.projectId || null,
      engineer: logData.engineer?.trim() || 'Site Engineer',
      weather: logData.weather?.trim() || 'Clear',
      laborCount,
      hoursWorked,
      tradeBreakdown: logData.tradeBreakdown?.trim() || 'General Construction'
    };

    if (!logData.projectId) {
      throw new Error('Please select a project to save the site entry to database.');
    }

    const created = await taskService.createProjectTask(logData.projectId, {
      title: `Site Visit: ${cleanSummary.slice(0, 70)}`,
      description: `${cleanSummary}\n\n${SITE_LOG_MARKER}${JSON.stringify(meta)}`,
      priority: 'MEDIUM',
      estimatedMinutes: Math.max(15, Math.round(hoursWorked * 60)),
      dueDate: new Date().toISOString(),
      tags: ['SITE_VISIT']
    });

    return parseSiteLogTask({ ...created, tags: ['SITE_VISIT'], projectName: meta.project }) || {
      id: created?._id || created?.id || `log_${Date.now()}`,
      projectId: logData.projectId,
      date: new Date().toISOString(),
      project: meta.project,
      engineer: meta.engineer,
      weather: meta.weather,
      laborCount,
      hoursWorked,
      summary: cleanSummary,
      tradeBreakdown: meta.tradeBreakdown,
      source: 'db_task'
    };
  },

  // 2. Get Activity for a specific project (GET /projects/{id}/activity)
  getProjectActivity: async (projectId, params = {}) => {
    try {
      const res = await apiClient.get(`/projects/${projectId}/activity`, { params });
      const payload = res?.data || res;
      return Array.isArray(payload) ? payload : (payload?.activity || payload?.data || payload?.items || []);
    } catch {
      return [];
    }
  },

  // 3. Get Tenant Activity (GET /team/activity)
  getTeamActivity: async (params = {}) => {
    try {
      const res = await apiClient.get('/team/activity', { params });
      const payload = res?.data || res;
      return Array.isArray(payload) ? payload : (payload?.activity || payload?.data || payload?.items || []);
    } catch {
      return [];
    }
  }
};

export default logService;
