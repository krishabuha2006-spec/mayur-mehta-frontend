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
  },

  // =========================================================================
  // 5. Reports (Full) — Upcoming Tasks, Storage, Site & Export Jobs (14)
  // =========================================================================

  /** GET /reports/tasks/upcoming */
  getUpcomingTasksReport: async (params = {}) => {
    const res = await apiClient.get('/reports/tasks/upcoming', { params });
    return unwrapReportPayload(res);
  },

  /** GET /reports/tasks/upcoming/export */
  exportUpcomingTasksReport: async (params = {}, format = 'csv') => {
    return downloadReportCsv(
      '/reports/tasks/upcoming/export',
      { format, ...params },
      `Upcoming_Tasks_Report_${new Date().toISOString().slice(0, 10)}.${format}`
    );
  },

  /** GET /reports/storage */
  getStorageReport: async (params = {}) => {
    const res = await apiClient.get('/reports/storage', { params });
    return unwrapReportPayload(res);
  },

  /** GET /reports/storage/export */
  exportStorageReport: async (params = {}, format = 'csv') => {
    return downloadReportCsv(
      '/reports/storage/export',
      { format, ...params },
      `Storage_Usage_Report_${new Date().toISOString().slice(0, 10)}.${format}`
    );
  },

  /** GET /reports/site/visits */
  getSiteVisitsReport: async (params = {}) => {
    const res = await apiClient.get('/reports/site/visits', { params });
    return unwrapReportPayload(res);
  },

  /** GET /reports/site/visits/export */
  exportSiteVisitsReport: async (params = {}, format = 'csv') => {
    return downloadReportCsv(
      '/reports/site/visits/export',
      { format, ...params },
      `Site_Visits_Report_${new Date().toISOString().slice(0, 10)}.${format}`
    );
  },

  /** GET /reports/site/photos */
  getSitePhotosReport: async (params = {}) => {
    const res = await apiClient.get('/reports/site/photos', { params });
    return unwrapReportPayload(res);
  },

  /** GET /reports/site/photos/export */
  exportSitePhotosReport: async (params = {}, format = 'csv') => {
    return downloadReportCsv(
      '/reports/site/photos/export',
      { format, ...params },
      `Site_Photos_Report_${new Date().toISOString().slice(0, 10)}.${format}`
    );
  },

  /** POST /reports/packs - Request consolidated report pack (PDF/XLSX) */
  requestReportPack: async (data = {}) => {
    const res = await apiClient.post('/reports/packs', data);
    return unwrapReportPayload(res);
  },

  /** POST /reports/site/photos/sheet - Request site photo sheet PDF */
  requestSitePhotoSheet: async (data = {}) => {
    const res = await apiClient.post('/reports/site/photos/sheet', data);
    return unwrapReportPayload(res);
  },

  /** GET /reports/exports - List export jobs */
  getExportJobs: async (params = {}) => {
    const res = await apiClient.get('/reports/exports', { params });
    const data = unwrapReportPayload(res);
    return Array.isArray(data) ? data : (data?.jobs || data?.exports || data?.items || []);
  },

  /** GET /reports/exports/{id} - Get export job status */
  getExportJobStatus: async (id) => {
    const res = await apiClient.get(`/reports/exports/${encodeURIComponent(id)}`);
    return unwrapReportPayload(res);
  },

  /** GET /reports/exports/{id}/download - Download export file */
  downloadExportJob: async (id, fileName = `export-${id}`) => {
    return downloadReportCsv(`/reports/exports/${encodeURIComponent(id)}/download`, {}, fileName);
  },

  /** POST /reports/exports/{id}/cancel - Cancel export job */
  cancelExportJob: async (id) => {
    const res = await apiClient.post(`/reports/exports/${encodeURIComponent(id)}/cancel`, {});
    return unwrapReportPayload(res);
  },

  // =========================================================================
  // 6. Company Data Export (5 Endpoints)
  // =========================================================================

  /** POST /data-export - Request company data export ZIP (Owner only) */
  requestDataExport: async (data = {}) => {
    const res = await apiClient.post('/data-export', data);
    return unwrapReportPayload(res);
  },

  /** GET /data-export - List company data export jobs */
  getDataExports: async (params = {}) => {
    const res = await apiClient.get('/data-export', { params });
    const data = unwrapReportPayload(res);
    return Array.isArray(data) ? data : (data?.exports || data?.jobs || data?.items || []);
  },

  /** GET /data-export/catalog - Get data export catalog */
  getDataExportCatalog: async () => {
    const res = await apiClient.get('/data-export/catalog');
    return unwrapReportPayload(res);
  },

  /** GET /data-export/{id} - Get data export job status */
  getDataExportStatus: async (id) => {
    const res = await apiClient.get(`/data-export/${encodeURIComponent(id)}`);
    return unwrapReportPayload(res);
  },

  /** GET /data-export/{id}/download - Download data export ZIP */
  downloadDataExportZip: async (id, fileName = `company-data-export-${id}.zip`) => {
    return downloadReportCsv(`/data-export/${encodeURIComponent(id)}/download`, {}, fileName);
  }
};

export default reportService;
