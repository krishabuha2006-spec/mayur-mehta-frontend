import { apiClient } from './apiClient';

/**
 * Meetings (AOM / MOM) Service — Full Integration (61/61 Endpoints)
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

export const meetingService = {
  // =========================================================================
  // 1. Project-Scoped Meetings & Actions (8 Endpoints)
  // =========================================================================

  /** POST /projects/{projectId}/meetings */
  createProjectMeeting: async (projectId, data = {}) => {
    const res = await apiClient.post(`/projects/${projectId}/meetings`, data);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/meetings */
  getProjectMeetings: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/meetings`, { params });
    return unwrapList(res, ['meetings', 'items']);
  },

  /** POST /projects/{projectId}/meetings/log - Log a past meeting (starts as HELD) */
  logProjectMeeting: async (projectId, data = {}) => {
    const res = await apiClient.post(`/projects/${projectId}/meetings/log`, data);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/meetings/calendar */
  getProjectMeetingCalendar: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/meetings/calendar`, { params });
    return unwrapList(res, ['events', 'meetings', 'calendar', 'items']);
  },

  /** GET /projects/{projectId}/meetings/summary */
  getProjectMeetingSummary: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/meetings/summary`, { params });
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/meetings/trash */
  getProjectTrashedMeetings: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/meetings/trash`, { params });
    return unwrapList(res, ['meetings', 'items']);
  },

  /** GET /projects/{projectId}/meeting-actions */
  getProjectMeetingActions: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/meeting-actions`, { params });
    return unwrapList(res, ['actions', 'items']);
  },

  /** GET /projects/{projectId}/meeting-actions/export */
  exportProjectMeetingActions: async (projectId, params = {}, fileName = 'meeting-actions.csv') => {
    const res = await apiClient.get(`/projects/${projectId}/meeting-actions/export`, {
      params,
      responseType: 'blob'
    });
    return triggerBlobDownload(res, fileName);
  },

  // =========================================================================
  // 2. Cross-Project & Personal (3 Endpoints)
  // =========================================================================

  /** GET /meetings */
  getMeetings: async (params = {}) => {
    const res = await apiClient.get('/meetings', { params });
    return unwrapList(res, ['meetings', 'items']);
  },

  /** GET /meetings/calendar */
  getMyMeetingCalendar: async (params = {}) => {
    const res = await apiClient.get('/meetings/calendar', { params });
    return unwrapList(res, ['events', 'meetings', 'calendar', 'items']);
  },

  /** GET /meeting-actions/mine */
  getMyMeetingActions: async (params = {}) => {
    const res = await apiClient.get('/meeting-actions/mine', { params });
    return unwrapList(res, ['actions', 'items']);
  },

  // =========================================================================
  // 3. Meeting CRUD, Lifecycle, ICS & Share Text (9 Endpoints)
  // =========================================================================

  /** GET /meetings/{id} */
  getMeetingById: async (id) => {
    const res = await apiClient.get(`/meetings/${id}`);
    return unwrapPayload(res);
  },

  /** PATCH /meetings/{id} */
  updateMeeting: async (id, data = {}) => {
    const res = await apiClient.patch(`/meetings/${id}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meetings/{id} */
  deleteMeeting: async (id) => {
    const res = await apiClient.delete(`/meetings/${id}`);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/cancel */
  cancelMeeting: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/cancel`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/restore */
  restoreMeeting: async (id) => {
    const res = await apiClient.post(`/meetings/${id}/restore`);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/events */
  getMeetingEvents: async (id, params = {}) => {
    const res = await apiClient.get(`/meetings/${id}/events`, { params });
    return unwrapList(res, ['events', 'items']);
  },

  /** GET /meetings/{id}/references */
  getMeetingReferences: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/references`);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/ics - Download .ics calendar invite */
  downloadMeetingIcs: async (id, fileName = `meeting-${id}.ics`) => {
    const res = await apiClient.get(`/meetings/${id}/ics`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** GET /meetings/{id}/share-text - Plain-text share snippet */
  getMeetingShareText: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/share-text`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Participants, RSVP & Attendance (5 Endpoints)
  // =========================================================================

  /** POST /meetings/{id}/participants */
  addParticipant: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/participants`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meetings/{id}/participants/{partId} */
  removeParticipant: async (id, partId) => {
    const res = await apiClient.delete(`/meetings/${id}/participants/${partId}`);
    return unwrapPayload(res);
  },

  /** PUT /meetings/{id}/rsvp */
  updateRsvp: async (id, data = {}) => {
    const res = await apiClient.put(`/meetings/${id}/rsvp`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/held */
  markMeetingHeld: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/held`, data);
    return unwrapPayload(res);
  },

  /** PATCH /meetings/{id}/attendance */
  updateAttendance: async (id, data = {}) => {
    const res = await apiClient.patch(`/meetings/${id}/attendance`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 5. Agenda (5 Endpoints)
  // =========================================================================

  /** POST /meetings/{id}/agenda */
  addAgendaItem: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/agenda`, data);
    return unwrapPayload(res);
  },

  /** PUT /meetings/{id}/agenda/order */
  reorderAgendaItems: async (id, orderedIds = []) => {
    const res = await apiClient.put(`/meetings/${id}/agenda/order`, { order: orderedIds, itemIds: orderedIds });
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/agenda/send */
  sendAgenda: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/agenda/send`, data);
    return unwrapPayload(res);
  },

  /** PATCH /meetings/{id}/agenda/{itemId} */
  updateAgendaItem: async (id, itemId, data = {}) => {
    const res = await apiClient.patch(`/meetings/${id}/agenda/${itemId}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meetings/{id}/agenda/{itemId} */
  deleteAgendaItem: async (id, itemId) => {
    const res = await apiClient.delete(`/meetings/${id}/agenda/${itemId}`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 6. Minutes, Decisions, Actions, Carry-Forward & Chain (12 Endpoints)
  // =========================================================================

  /** PUT /meetings/{id}/minutes - Update minutes draft (optimistic concurrency rev) */
  updateMinutesDraft: async (id, data = {}) => {
    const res = await apiClient.put(`/meetings/${id}/minutes`, data);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/minutes - Get current published minutes */
  getPublishedMinutes: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/minutes`);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/decisions */
  addDecision: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/decisions`, data);
    return unwrapPayload(res);
  },

  /** PATCH /meetings/{id}/decisions/{decisionId} */
  updateDecision: async (id, decisionId, data = {}) => {
    const res = await apiClient.patch(`/meetings/${id}/decisions/${decisionId}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meetings/{id}/decisions/{decisionId} */
  deleteDecision: async (id, decisionId) => {
    const res = await apiClient.delete(`/meetings/${id}/decisions/${decisionId}`);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/actions */
  createActionPoint: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/actions`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/actions/create-tasks */
  bulkCreateTasksFromActions: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/actions/create-tasks`, data);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/carry-forward */
  getCarryForwardActions: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/carry-forward`);
    return unwrapList(res, ['actions', 'items']);
  },

  /** POST /meetings/{id}/carry-forward/review */
  reviewCarryForwardActions: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/carry-forward/review`, data);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/chain */
  getMeetingChain: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/chain`);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/next */
  scheduleNextMeeting: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/next`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/minutes/publish */
  publishMinutes: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/minutes/publish`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 7. Minutes Versions, Export, Ack & Objection (7 Endpoints)
  // =========================================================================

  /** POST /meetings/{id}/minutes/revise */
  reviseMinutes: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/minutes/revise`, data);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/minutes/versions */
  getMinutesVersions: async (id) => {
    const res = await apiClient.get(`/meetings/${id}/minutes/versions`);
    return unwrapList(res, ['versions', 'items']);
  },

  /** GET /meetings/{id}/minutes/versions/{versionNo} */
  getMinutesVersionDetail: async (id, versionNo) => {
    const res = await apiClient.get(`/meetings/${id}/minutes/versions/${versionNo}`);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/minutes/export - Export published minutes as plain text */
  exportMinutesText: async (id, fileName = `meeting-${id}-minutes.txt`) => {
    const res = await apiClient.get(`/meetings/${id}/minutes/export`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** POST /meetings/{id}/minutes/versions/{versionNo}/ack */
  acknowledgeMinutesVersion: async (id, versionNo, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/minutes/versions/${versionNo}/ack`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/minutes/versions/{versionNo}/objection */
  recordMinutesObjection: async (id, versionNo, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/minutes/versions/${versionNo}/objection`, data);
    return unwrapPayload(res);
  },

  /** GET /meetings/{id}/minutes/versions/{versionNo}/acks */
  getMinutesVersionAcks: async (id, versionNo) => {
    const res = await apiClient.get(`/meetings/${id}/minutes/versions/${versionNo}/acks`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 8. Attachments & Client Copy (5 Endpoints)
  // =========================================================================

  /** POST /meetings/{id}/attachments - Upload meeting attachments (multipart/form-data) */
  uploadAttachments: async (id, files = []) => {
    const list = Array.isArray(files) ? files.filter(Boolean) : [files].filter(Boolean);
    const fd = new FormData();
    list.forEach((file) => fd.append('files', file));
    const res = await apiClient.post(`/meetings/${id}/attachments`, fd, {
      headers: { 'Content-Type': undefined }
    });
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/attachments/link */
  linkDriveAttachment: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/attachments/link`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meetings/{id}/attachments/{fileId} */
  unlinkAttachment: async (id, fileId) => {
    const res = await apiClient.delete(`/meetings/${id}/attachments/${fileId}`);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/client-copy/publish */
  publishClientCopy: async (id, data = {}) => {
    const res = await apiClient.post(`/meetings/${id}/client-copy/publish`, data);
    return unwrapPayload(res);
  },

  /** POST /meetings/{id}/client-copy/unpublish */
  unpublishClientCopy: async (id) => {
    const res = await apiClient.post(`/meetings/${id}/client-copy/unpublish`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 9. Meeting Actions Lifecycle (7 Endpoints)
  // =========================================================================

  /** PATCH /meeting-actions/{id} */
  updateActionPoint: async (actionId, data = {}) => {
    const res = await apiClient.patch(`/meeting-actions/${actionId}`, data);
    return unwrapPayload(res);
  },

  /** DELETE /meeting-actions/{id} */
  deleteActionPoint: async (actionId) => {
    const res = await apiClient.delete(`/meeting-actions/${actionId}`);
    return unwrapPayload(res);
  },

  /** POST /meeting-actions/{id}/create-task */
  createTaskFromAction: async (actionId, data = {}) => {
    const res = await apiClient.post(`/meeting-actions/${actionId}/create-task`, data);
    return unwrapPayload(res);
  },

  /** POST /meeting-actions/{id}/unlink-task */
  unlinkTaskFromAction: async (actionId) => {
    const res = await apiClient.post(`/meeting-actions/${actionId}/unlink-task`);
    return unwrapPayload(res);
  },

  /** POST /meeting-actions/{id}/done */
  markActionDone: async (actionId, data = {}) => {
    const res = await apiClient.post(`/meeting-actions/${actionId}/done`, data);
    return unwrapPayload(res);
  },

  /** POST /meeting-actions/{id}/reopen */
  reopenAction: async (actionId, data = {}) => {
    const res = await apiClient.post(`/meeting-actions/${actionId}/reopen`, data);
    return unwrapPayload(res);
  },

  /** POST /meeting-actions/{id}/cancel */
  cancelAction: async (actionId, data = {}) => {
    const res = await apiClient.post(`/meeting-actions/${actionId}/cancel`, data);
    return unwrapPayload(res);
  }
};

export default meetingService;
