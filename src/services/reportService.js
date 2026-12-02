import { apiClient } from './apiClient';

function unwrapReportPayload(res) {
  if (!res) return null;
  const payload = res?.data !== undefined ? res.data : res;
  return payload?.data !== undefined ? payload.data : payload;
}

async function downloadReportCsv(endpoint, params = {}, defaultFilename = 'Report.csv') {
  const res = await apiClient.get(endpoint, { params, responseType: 'blob' });
  const blob = res instanceof Blob ? res : new Blob([res?.data || res], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', defaultFilename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  return true;
}

/**
 * Firm Analytics & Operational Reports Service
 * Integrates all 13 backend /reports endpoints:
 * - GET /reports
 * - GET /reports/projects/status (+ /export, /:id/summary)
 * - GET /reports/users/performance (+ /export, /:id/performance/tasks)
 * - GET /reports/hours (+ /export, /timesheet, /compare)
 * - GET /reports/approvals (+ /export)
 */
export const reportService = {
  getAvailableReports: async () => {
    try {
      const res = await apiClient.get('/reports', { silent: true });
      return unwrapReportPayload(res);
    } catch {
      return null;
    }
  },

  // 1. Projects Reports
  getProjectsStatus: async (params = {}) => {
    const res = await apiClient.get('/reports/projects/status', { params });
    return unwrapReportPayload(res);
  },

  exportProjectsStatusCsv: async (params = {}) => {
    return downloadReportCsv(
      '/reports/projects/status/export',
      params,
      `Project_Status_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );
  },

  getProjectSummary: async (projectId, params = {}) => {
    const res = await apiClient.get(`/reports/projects/${projectId}/summary`, { params });
    return unwrapReportPayload(res);
  },

  // 2. Team Performance Reports
  getUsersPerformance: async (params = {}) => {
    const res = await apiClient.get('/reports/users/performance', { params });
    return unwrapReportPayload(res);
  },

  exportUsersPerformanceCsv: async (params = {}) => {
    return downloadReportCsv(
      '/reports/users/performance/export',
      params,
      `Team_Performance_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );
  },

  getUserPerformanceTasks: async (userId, params = {}) => {
    const res = await apiClient.get(`/reports/users/${userId}/performance/tasks`, { params });
    return unwrapReportPayload(res);
  },

  // 3. Worked Hours & Timesheet Reports
  getWorkedHours: async (params = {}) => {
    const res = await apiClient.get('/reports/hours', { params });
    return unwrapReportPayload(res);
  },

  exportWorkedHoursCsv: async (params = {}) => {
    return downloadReportCsv(
      '/reports/hours/export',
      params,
      `Worked_Hours_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );
  },

  getHoursTimesheet: async (params = {}) => {
    const res = await apiClient.get('/reports/hours/timesheet', { params });
    return unwrapReportPayload(res);
  },

  getHoursCompare: async (params = {}) => {
    const res = await apiClient.get('/reports/hours/compare', { params });
    return unwrapReportPayload(res);
  },

  // 4. Approvals Turnaround Reports
  getApprovalsReport: async (params = {}) => {
    const res = await apiClient.get('/reports/approvals', { params });
    return unwrapReportPayload(res);
  },

  exportApprovalsReportCsv: async (params = {}) => {
    return downloadReportCsv(
      '/reports/approvals/export',
      params,
      `Approvals_Turnaround_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );
  }
};

export default reportService;
