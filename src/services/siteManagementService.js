import { apiClient } from './apiClient';

/**
 * Site Management Service — Full Integration (49/49 Endpoints)
 * - Project site location, visits, calendar, on-site, summary, trash, observations, photos, attendance & CSV export
 * - Cross-project visits, open check-in & personal attendance
 * - Visit CRUD, cancel/restore, events, references, check-in/out & manager close
 * - Visit observations CRUD, resolve/reopen & create-task
 * - Visit photo uploads (multipart/form-data), bulk share, ZIP download
 * - Visit reports, CSV export, addendum & client summary publish/unpublish
 * - Site photo metadata, delete, share/unshare, download, preview & thumb
 */

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res.data !== undefined ? res.data : res;
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, keys = []) {
  const payload = unwrapPayload(res);
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const k of keys) {
      if (Array.isArray(payload[k])) return payload[k];
    }
  }
  return [];
}

function triggerBlobDownload(response, fileName) {
  const blob = response instanceof Blob ? response : new Blob([response?.data || response]);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
  return true;
}

export const siteManagementService = {
  // =========================================================================
  // 1. Project-Scoped Site Management (12 Endpoints)
  // =========================================================================

  /** PUT /projects/{projectId}/site-location - Set or clear project site coordinates */
  setSiteLocation: async (projectId, data = {}) => {
    const res = await apiClient.put(`/projects/${projectId}/site-location`, data);
    return unwrapPayload(res);
  },

  /** POST /projects/{projectId}/site-visits - Plan or create a site visit */
  createProjectSiteVisit: async (projectId, data = {}) => {
    const res = await apiClient.post(`/projects/${projectId}/site-visits`, data);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/site-visits - List project site visits */
  getProjectSiteVisits: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-visits`, { params });
    return unwrapList(res, ['visits', 'siteVisits', 'items']);
  },

  /** POST /projects/{projectId}/site-visits/quick-checkin - Create AD_HOC visit and check in atomically */
  quickCheckIn: async (projectId, data = {}) => {
    const res = await apiClient.post(`/projects/${projectId}/site-visits/quick-checkin`, data);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/site-visits/calendar - Site visit calendar */
  getProjectSiteVisitCalendar: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-visits/calendar`, { params });
    return unwrapList(res, ['events', 'visits', 'calendar', 'items']);
  },

  /** GET /projects/{projectId}/site-visits/on-site - People currently checked in on site */
  getProjectOnSite: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}/site-visits/on-site`);
    return unwrapList(res, ['onSite', 'checkins', 'people', 'items']);
  },

  /** GET /projects/{projectId}/site-visits/summary - Project site visits summary */
  getProjectSiteVisitSummary: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-visits/summary`, { params });
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/site-visits/trash - List trashed site visits */
  getProjectTrashedSiteVisits: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-visits/trash`, { params });
    return unwrapList(res, ['visits', 'siteVisits', 'items']);
  },

  /** GET /projects/{projectId}/site-observations - List project site observations */
  getProjectSiteObservations: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-observations`, { params });
    return unwrapList(res, ['observations', 'items']);
  },

  /** GET /projects/{projectId}/site-photos - Project site photo gallery */
  getProjectSitePhotos: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-photos`, { params });
    return unwrapList(res, ['photos', 'items']);
  },

  /** GET /projects/{projectId}/site-attendance - Project site attendance hours */
  getProjectSiteAttendance: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/site-attendance`, { params });
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/site-attendance/export - Export project site attendance CSV */
  exportProjectSiteAttendance: async (projectId, params = {}, fileName = 'site-attendance.csv') => {
    const res = await apiClient.get(`/projects/${projectId}/site-attendance/export`, {
      params,
      responseType: 'blob'
    });
    return triggerBlobDownload(res, fileName);
  },

  // =========================================================================
  // 2. Cross-Project Site Visits & Personal Attendance (3 Endpoints)
  // =========================================================================

  /** GET /site-visits - List site visits across accessible projects */
  getSiteVisits: async (params = {}) => {
    const res = await apiClient.get('/site-visits', { params });
    return unwrapList(res, ['visits', 'siteVisits', 'items']);
  },

  /** GET /site-visits/open-checkin - Get caller open site check-in */
  getOpenCheckIn: async () => {
    const res = await apiClient.get('/site-visits/open-checkin', { silent: true });
    return unwrapPayload(res);
  },

  /** GET /site-attendance/me - Get caller attendance across projects */
  getMySiteAttendance: async (params = {}) => {
    const res = await apiClient.get('/site-attendance/me', { params });
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Site Visit CRUD, Lifecycle & Check-Ins (11 Endpoints)
  // =========================================================================

  /** GET /site-visits/{id} - Get site visit detail */
  getSiteVisitById: async (id) => {
    const res = await apiClient.get(`/site-visits/${id}`);
    return unwrapPayload(res);
  },

  /** PATCH /site-visits/{id} - Update site visit */
  updateSiteVisit: async (id, data = {}) => {
    const res = await apiClient.patch(`/site-visits/${id}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /site-visits/{id} - Move site visit to trash */
  deleteSiteVisit: async (id) => {
    const res = await apiClient.delete(`/site-visits/${id}`);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/cancel - Cancel planned site visit */
  cancelSiteVisit: async (id, data = {}) => {
    const res = await apiClient.post(`/site-visits/${id}/cancel`, data);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/restore - Restore trashed site visit */
  restoreSiteVisit: async (id) => {
    const res = await apiClient.post(`/site-visits/${id}/restore`);
    return unwrapPayload(res);
  },

  /** GET /site-visits/{id}/events - List site visit audit events */
  getSiteVisitEvents: async (id, params = {}) => {
    const res = await apiClient.get(`/site-visits/${id}/events`, { params });
    return unwrapList(res, ['events', 'items']);
  },

  /** GET /site-visits/{id}/references - Get active GFC and Work Order references */
  getSiteVisitReferences: async (id) => {
    const res = await apiClient.get(`/site-visits/${id}/references`);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/checkin - Check in to site visit */
  checkInSiteVisit: async (id, data = {}) => {
    const res = await apiClient.post(`/site-visits/${id}/checkin`, data);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/checkout - Check out from site visit */
  checkOutSiteVisit: async (id, data = {}) => {
    const res = await apiClient.post(`/site-visits/${id}/checkout`, data);
    return unwrapPayload(res);
  },

  /** GET /site-visits/{id}/checkins - List check-ins for a visit */
  getSiteVisitCheckIns: async (id, params = {}) => {
    const res = await apiClient.get(`/site-visits/${id}/checkins`, { params });
    return unwrapList(res, ['checkins', 'items']);
  },

  /** POST /site-visits/{id}/checkins/{checkinId}/close - Manager close open check-in */
  closeSiteVisitCheckIn: async (id, checkinId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${id}/checkins/${checkinId}/close`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Site Visit Observations (6 Endpoints)
  // =========================================================================

  /** POST /site-visits/{id}/observations - Add site observation */
  addObservation: async (visitId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/observations`, data);
    return unwrapPayload(res);
  },

  /** PATCH /site-visits/{id}/observations/{oid} - Update site observation */
  updateObservation: async (visitId, observationId, data = {}) => {
    const res = await apiClient.patch(`/site-visits/${visitId}/observations/${observationId}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /site-visits/{id}/observations/{oid} - Delete site observation */
  deleteObservation: async (visitId, observationId) => {
    const res = await apiClient.delete(`/site-visits/${visitId}/observations/${observationId}`);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/observations/{oid}/resolve - Resolve site observation */
  resolveObservation: async (visitId, observationId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/observations/${observationId}/resolve`, data);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/observations/{oid}/reopen - Reopen site observation */
  reopenObservation: async (visitId, observationId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/observations/${observationId}/reopen`, data);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/observations/{oid}/create-task - Create task from site observation */
  createTaskFromObservation: async (visitId, observationId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/observations/${observationId}/create-task`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 5. Site Visit Photos, Reports & Client Summary (10 Endpoints)
  // =========================================================================

  /** POST /site-visits/{id}/photos - Upload site photos (multipart/form-data) */
  uploadVisitPhotos: async (visitId, files = [], metadata = {}) => {
    const list = Array.isArray(files) ? files.filter(Boolean) : [files].filter(Boolean);
    const fd = new FormData();
    list.forEach((file) => fd.append('photos', file));
    Object.entries(metadata || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      }
    });
    const res = await apiClient.post(`/site-visits/${visitId}/photos`, fd, {
      headers: { 'Content-Type': undefined }
    });
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/photos/share - Bulk share visit photos with client */
  shareVisitPhotos: async (visitId, photoIds = []) => {
    const res = await apiClient.post(`/site-visits/${visitId}/photos/share`, { photoIds });
    return unwrapPayload(res);
  },

  /** GET /site-visits/{id}/photos.zip - Download visit photos ZIP */
  downloadVisitPhotosZip: async (visitId, fileName = `site-visit-${visitId}-photos.zip`) => {
    const res = await apiClient.get(`/site-visits/${visitId}/photos.zip`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** POST /site-visits/{id}/report/submit - Submit and lock visit report */
  submitVisitReport: async (visitId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/report/submit`, data);
    return unwrapPayload(res);
  },

  /** GET /site-visits/{id}/report - Get visit report */
  getVisitReport: async (visitId) => {
    const res = await apiClient.get(`/site-visits/${visitId}/report`);
    return unwrapPayload(res);
  },

  /** GET /site-visits/{id}/report/export - Export visit report CSV */
  exportVisitReport: async (visitId, fileName = `site-visit-${visitId}-report.csv`) => {
    const res = await apiClient.get(`/site-visits/${visitId}/report/export`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** POST /site-visits/{id}/report/addendum - Add addendum to submitted report */
  addVisitReportAddendum: async (visitId, data = {}) => {
    const res = await apiClient.post(`/site-visits/${visitId}/report/addendum`, data);
    return unwrapPayload(res);
  },

  /** PUT /site-visits/{id}/client-summary - Set client visit summary text */
  setClientSummary: async (visitId, data = {}) => {
    const body = typeof data === 'string' ? { summary: data } : data;
    const res = await apiClient.put(`/site-visits/${visitId}/client-summary`, body);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/client-summary/publish - Publish client visit summary */
  publishClientSummary: async (visitId) => {
    const res = await apiClient.post(`/site-visits/${visitId}/client-summary/publish`);
    return unwrapPayload(res);
  },

  /** POST /site-visits/{id}/client-summary/unpublish - Unpublish client visit summary */
  unpublishClientSummary: async (visitId) => {
    const res = await apiClient.post(`/site-visits/${visitId}/client-summary/unpublish`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 6. Site Photos (7 Endpoints)
  // =========================================================================

  /** PATCH /site-photos/{id} - Update site photo metadata */
  updateSitePhoto: async (photoId, data = {}) => {
    const res = await apiClient.patch(`/site-photos/${photoId}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /site-photos/{id} - Delete site photo */
  deleteSitePhoto: async (photoId) => {
    const res = await apiClient.delete(`/site-photos/${photoId}`);
    return unwrapPayload(res);
  },

  /** POST /site-photos/{id}/share - Share site photo with client */
  shareSitePhoto: async (photoId) => {
    const res = await apiClient.post(`/site-photos/${photoId}/share`);
    return unwrapPayload(res);
  },

  /** POST /site-photos/{id}/unshare - Unshare site photo */
  unshareSitePhoto: async (photoId) => {
    const res = await apiClient.post(`/site-photos/${photoId}/unshare`);
    return unwrapPayload(res);
  },

  /** GET /site-photos/{id}/download - Download site photo original */
  downloadSitePhoto: async (photoId, fileName = `site-photo-${photoId}`) => {
    const res = await apiClient.get(`/site-photos/${photoId}/download`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** GET /site-photos/{id}/preview - Preview site photo (returns Blob) */
  previewSitePhoto: async (photoId) => {
    const res = await apiClient.get(`/site-photos/${photoId}/preview`, { responseType: 'blob' });
    return res instanceof Blob ? res : new Blob([res?.data || res]);
  },

  /** GET /site-photos/{id}/thumb - Site photo thumbnail (returns Blob) */
  getSitePhotoThumb: async (photoId) => {
    const res = await apiClient.get(`/site-photos/${photoId}/thumb`, { responseType: 'blob' });
    return res instanceof Blob ? res : new Blob([res?.data || res]);
  }
};

export default siteManagementService;
