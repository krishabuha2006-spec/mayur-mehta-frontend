import { apiClient } from './apiClient';
import { normalizeFileForUpload } from '../utils/fileSignature';

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res?.data !== undefined ? res.data : res;
  if (payload && typeof payload === 'object' && payload.data !== undefined && !Array.isArray(payload.data)) {
    return payload.data;
  }
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, preferredKeys = []) {
  if (!res) return { items: [], pagination: { total: 0, page: 1, limit: 50 } };
  if (Array.isArray(res)) return { items: res, pagination: { total: res.length, page: 1, limit: res.length } };

  const root = res?.data !== undefined ? res.data : res;
  if (Array.isArray(root)) {
    return { items: root, pagination: res?.pagination || { total: root.length, page: 1, limit: root.length } };
  }

  const inner = root?.data && !Array.isArray(root.data) ? root.data : root;
  const keys = [
    ...preferredKeys,
    'drawings',
    'items',
    'rows',
    'register',
    'versions',
    'events',
    'acks',
    'issues',
    'gfcIssues',
    'history',
    'records',
    'data'
  ];

  let list = [];
  for (const key of keys) {
    if (Array.isArray(inner?.[key])) {
      list = inner[key];
      break;
    }
    if (Array.isArray(root?.[key])) {
      list = root[key];
      break;
    }
  }

  const pagination =
    inner?.pagination ||
    root?.pagination ||
    res?.pagination ||
    inner?.meta ||
    root?.meta || {
      total: list.length,
      page: 1,
      limit: Math.max(list.length, 50)
    };

  return { items: list, pagination, raw: inner };
}

function normalizeFiles(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input.filter(Boolean);
  if (typeof FileList !== 'undefined' && input instanceof FileList) return Array.from(input);
  if (typeof File !== 'undefined' && input instanceof File) return [input];
  return [];
}

const DRAWING_FILE_KEYS = new Set(['files', 'primary', 'mainSheet', 'mainFile', 'sources', 'sourceFiles']);

/**
 * Append drawing multipart files matching backend Multer upload fields:
 * - 'primary': 1 primary sheet file
 * - 'sources': up to 3 supporting/CAD source files
 */
async function appendDrawingMultipartFiles(fd, data = {}) {
  const genericFiles = normalizeFiles(data.files);
  const primaryCandidates = normalizeFiles(data.primary || data.mainSheet || data.mainFile);
  const explicitSources = normalizeFiles(data.sources || data.sourceFiles);

  const primaryFile = primaryCandidates[0] || genericFiles[0] || null;
  const overflowFromPrimary = primaryCandidates.length > 1 ? primaryCandidates.slice(1) : [];
  const remainingGeneric = primaryCandidates[0] ? genericFiles : genericFiles.slice(1);
  const sourceList = [...overflowFromPrimary, ...explicitSources, ...remainingGeneric].slice(0, 3);

  if (primaryFile) {
    const normalizedPrimary = await normalizeFileForUpload(primaryFile);
    fd.append('primary', normalizedPrimary);
  }
  for (const f of sourceList) {
    const normalizedSource = await normalizeFileForUpload(f);
    fd.append('sources', normalizedSource);
  }
}

/**
 * Normalize drawing metadata payload to conform strictly to backend Zod schema:
 * Allowed keys: drawingNo, title, kind ('SHEET' | 'MODEL_3D'), sheetSize, scale, description,
 * disciplineId, stageId, areaIds, taskId, tags.
 * Folds free-text UI labels (discipline, stage, area) into description so Zod .strict() never rejects them.
 */
function buildStrictDrawingScalarPayload(raw = {}) {
  const out = {};
  const drawingNo = String(raw.drawingNo || raw.drawingNumber || raw.code || '').trim();
  if (drawingNo) out.drawingNo = drawingNo;

  const title = String(raw.title || '').trim();
  if (title) out.title = title;

  const rawKind = String(raw.kind || '').toUpperCase().trim();
  out.kind = rawKind === 'MODEL_3D' ? 'MODEL_3D' : 'SHEET';

  if (raw.disciplineId && String(raw.disciplineId).trim()) out.disciplineId = String(raw.disciplineId).trim();
  if (raw.stageId && String(raw.stageId).trim()) out.stageId = String(raw.stageId).trim();
  if (Array.isArray(raw.areaIds) && raw.areaIds.length > 0) out.areaIds = raw.areaIds;
  if (raw.taskId && String(raw.taskId).trim()) out.taskId = String(raw.taskId).trim();
  if (Array.isArray(raw.tags) && raw.tags.length > 0) out.tags = raw.tags;

  if (raw.sheetSize && String(raw.sheetSize).trim()) {
    const normSize = String(raw.sheetSize).trim().toUpperCase();
    out.sheetSize = ['A0', 'A1', 'A2', 'A3', 'A4', 'OTHER'].includes(normSize) ? normSize : 'OTHER';
  }
  if (raw.scale && String(raw.scale).trim()) out.scale = String(raw.scale).trim();

  const descParts = [];
  if (raw.description && String(raw.description).trim()) {
    descParts.push(String(raw.description).trim());
  }
  const disc = raw.discipline ? String(raw.discipline).trim() : '';
  const stg = raw.stage ? String(raw.stage).trim() : '';
  const areaText = raw.area ? String(raw.area).trim() : '';
  const combinedDesc = descParts.join(' | ');
  if (disc && !combinedDesc.toLowerCase().includes('discipline:')) {
    descParts.push(`Discipline: ${disc}`);
  }
  if (stg && !combinedDesc.toLowerCase().includes('stage:')) {
    descParts.push(`Stage: ${stg}`);
  }
  if (areaText && !combinedDesc.toLowerCase().includes('area:')) {
    descParts.push(`Area: ${areaText}`);
  }
  if (raw.reviewMeta && typeof raw.reviewMeta === 'object') {
    const metaJson = `__REV_META__:${JSON.stringify(raw.reviewMeta)}`;
    const withoutExistingMeta = descParts
      .join(' | ')
      .replace(/\|?\s*__REV_META__:\{[\s\S]*\}$/i, '')
      .trim();
    const baseText = withoutExistingMeta ? `${withoutExistingMeta} | ` : '';
    out.description = `${baseText}${metaJson}`.slice(0, 2000);
  } else if (descParts.length > 0) {
    out.description = descParts.join(' | ').slice(0, 2000);
  }
  return out;
}

function hasAnyDrawingFiles(data = {}) {
  return (
    normalizeFiles(data.files).length > 0 ||
    normalizeFiles(data.primary).length > 0 ||
    normalizeFiles(data.mainSheet).length > 0 ||
    normalizeFiles(data.mainFile).length > 0 ||
    normalizeFiles(data.sources).length > 0 ||
    normalizeFiles(data.sourceFiles).length > 0
  );
}

function appendScalarFields(fd, obj, excludeKeys = DRAWING_FILE_KEYS) {
  Object.entries(obj || {}).forEach(([key, val]) => {
    if (excludeKeys.has(key) || val === undefined || val === null || val === '') return;
    if (Array.isArray(val) || (typeof val === 'object' && !(val instanceof Blob))) {
      fd.append(key, JSON.stringify(val));
    } else {
      fd.append(key, String(val));
    }
  });
}

async function parseBlobAxiosError(err) {
  const data = err?.response?.data;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      err.response.data = parsed;
    } catch {
      // keep original err
    }
  }
  return err;
}

async function triggerBlobDownload(endpoint, params = {}, defaultFilename = 'download', fallbackMime = 'application/octet-stream') {
  try {
    const res = await apiClient.get(endpoint, { params, responseType: 'blob' });
    const blob = res instanceof Blob ? res : new Blob([res?.data || res], { type: fallbackMime });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', defaultFilename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return true;
  } catch (err) {
    throw await parseBlobAxiosError(err);
  }
}

/**
 * Drawings & GFC Service + Drawings - Versions (28 Backend Endpoints)
 *
 * Drawings & GFC (20):
 * - POST   /projects/{projectId}/drawings
 * - GET    /projects/{projectId}/drawings
 * - GET    /projects/{projectId}/drawings/register
 * - GET    /projects/{projectId}/drawings/register/export
 * - GET    /projects/{projectId}/drawings/gfc-set.zip
 * - GET    /projects/{projectId}/drawings/attention
 * - GET    /projects/{projectId}/drawings/summary
 * - GET    /projects/{projectId}/drawings/gfc-issues
 * - GET    /drawings
 * - GET    /drawings/{id}
 * - PATCH  /drawings/{id}
 * - DELETE /drawings/{id}
 * - PUT    /drawings/{id}/status
 * - POST   /drawings/{id}/restore
 * - GET    /drawings/{id}/events
 * - GET    /drawings/{id}/gfc-history
 * - POST   /drawings/{id}/versions/{versionId}/issue-gfc
 * - POST   /drawings/{id}/gfc/withdraw
 * - POST   /drawings/{id}/versions/{versionId}/acknowledge
 * - GET    /drawings/{id}/versions/{versionId}/acks
 *
 * Drawings - Versions (8):
 * - GET    /drawings/{id}/versions
 * - POST   /drawings/{id}/versions
 * - GET    /drawings/{id}/versions/compare
 * - GET    /drawings/{id}/versions/{versionId}
 * - PATCH  /drawings/{id}/versions/{versionId}
 * - POST   /drawings/{id}/versions/{versionId}/restore
 * - POST   /drawings/{id}/versions/{versionId}/void
 * - POST   /drawings/{id}/versions/{versionId}/request-approval
 */
export const drawingService = {
  // =========================================================
  // 1. Project Drawings, Register, Attention, Summary & Exports
  // =========================================================

  /**
   * POST /projects/{projectId}/drawings
   * Create a new drawing record (with optional initial files upload)
   */
  createProjectDrawing: async (projectId, dataOrFormData = {}, onProgress = null) => {
    if (!projectId) throw new Error('projectId is required');

    let body = dataOrFormData;
    if (!(dataOrFormData instanceof FormData)) {
      const strictScalars = buildStrictDrawingScalarPayload(dataOrFormData);
      const fd = new FormData();
      appendScalarFields(fd, strictScalars, DRAWING_FILE_KEYS);
      if (hasAnyDrawingFiles(dataOrFormData)) {
        await appendDrawingMultipartFiles(fd, dataOrFormData);
      }
      body = fd;
    }

    const res = await apiClient.post(`/projects/${projectId}/drawings`, body, {
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      }
    });
    const result = unwrapPayload(res);
    return result?.drawing || result;
  },

  /**
   * GET /projects/{projectId}/drawings
   * List drawings within a project
   */
  getProjectDrawings: async (projectId, params = {}) => {
    if (!projectId) return { items: [], pagination: { total: 0, page: 1, limit: 50 } };
    const cleanParams = {};
    if (params.disciplineId || params.discipline) cleanParams.disciplineId = params.disciplineId || params.discipline;
    if (params.status) cleanParams.status = params.status;
    if (params.gfcState) cleanParams.gfcState = params.gfcState;
    if (params.search || params.q) cleanParams.search = params.search || params.q;
    const res = await apiClient.get(`/projects/${projectId}/drawings`, { params: cleanParams });
    return unwrapList(res, ['drawings', 'items']);
  },

  /**
   * GET /projects/{projectId}/drawings/register
   * Get structured drawing register table for project
   */
  getProjectDrawingRegister: async (projectId, params = {}) => {
    if (!projectId) return { items: [], pagination: { total: 0 } };
    const res = await apiClient.get(`/projects/${projectId}/drawings/register`, { params });
    return unwrapList(res, ['register', 'rows', 'drawings', 'items']);
  },

  /**
   * GET /projects/{projectId}/drawings/register/export
   * Export project drawing register as CSV
   */
  exportProjectRegisterCsv: async (projectId, params = {}, projectName = 'Project') => {
    if (!projectId) throw new Error('projectId is required');
    const safeName = String(projectName || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 10);
    return triggerBlobDownload(
      `/projects/${projectId}/drawings/register/export`,
      params,
      `${safeName}_Drawing_Register_${dateStamp}.csv`,
      'text/csv;charset=utf-8;'
    );
  },

  /**
   * GET /projects/{projectId}/drawings/gfc-set.zip
   * Download ZIP archive of all active GFC drawings with manifest & index CSV
   */
  downloadProjectGfcZip: async (projectId, params = {}, projectName = 'Project') => {
    if (!projectId) throw new Error('projectId is required');
    const safeName = String(projectName || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 10);
    return triggerBlobDownload(
      `/projects/${projectId}/drawings/gfc-set.zip`,
      params,
      `${safeName}_Active_GFC_Set_${dateStamp}.zip`,
      'application/zip'
    );
  },

  /**
   * GET /projects/{projectId}/drawings/attention
   * List drawings requiring attention (REVISE, pending review, unacknowledged GFC)
   */
  getProjectAttentionDrawings: async (projectId, params = {}) => {
    if (!projectId) return { items: [], pagination: { total: 0 } };
    const res = await apiClient.get(`/projects/${projectId}/drawings/attention`, { params, silent: true });
    return unwrapList(res, ['drawings', 'attention', 'items']);
  },

  /**
   * GET /projects/{projectId}/drawings/summary
   * Get project drawing KPIs & status counts
   */
  getProjectDrawingsSummary: async (projectId, params = {}) => {
    if (!projectId) return null;
    const res = await apiClient.get(`/projects/${projectId}/drawings/summary`, { params, silent: true });
    const data = unwrapPayload(res);
    return data?.summary || data;
  },

  /**
   * GET /projects/{projectId}/drawings/gfc-issues
   * List GFC transmittal / issuance history across project
   */
  getProjectGfcIssues: async (projectId, params = {}) => {
    if (!projectId) return { items: [], pagination: { total: 0 } };
    const res = await apiClient.get(`/projects/${projectId}/drawings/gfc-issues`, { params, silent: true });
    return unwrapList(res, ['issues', 'gfcIssues', 'transmittals', 'items']);
  },

  // =========================================================
  // 2. Cross-Project & Single Drawing Lifecycle
  // =========================================================

  /**
   * GET /drawings
   * List drawings across all accessible projects
   */
  getAllDrawings: async (params = {}) => {
    const cleanParams = {};
    if (params.projectId) cleanParams.projectId = params.projectId;
    if (params.status) cleanParams.status = params.status;
    if (params.search || params.q) cleanParams.search = params.search || params.q;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;
    const res = await apiClient.get('/drawings', { params: cleanParams });
    return unwrapList(res, ['drawings', 'items']);
  },

  /**
   * GET /drawings/{id}
   * Get single drawing record with latest version & active GFC info
   */
  getDrawingById: async (drawingId) => {
    const res = await apiClient.get(`/drawings/${drawingId}`);
    const data = unwrapPayload(res);
    return data?.drawing || data;
  },

  /**
   * PATCH /drawings/{id}
   * Update drawing metadata
   */
  updateDrawing: async (drawingId, data = {}) => {
    const strictPayload = buildStrictDrawingScalarPayload(data);
    const res = await apiClient.patch(`/drawings/${drawingId}`, strictPayload);
    const result = unwrapPayload(res);
    return result?.drawing || result;
  },

  /**
   * DELETE /drawings/{id}
   * Soft-delete drawing to trash
   */
  deleteDrawing: async (drawingId) => {
    const res = await apiClient.delete(`/drawings/${drawingId}`);
    return unwrapPayload(res);
  },

  /**
   * PUT /drawings/{id}/status
   * Update drawing status (WIP, ISSUED_FOR_REVIEW, APPROVED, REVISE, ARCHIVED)
   */
  updateDrawingStatus: async (drawingId, statusOrPayload) => {
    const body = typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload;
    const res = await apiClient.put(`/drawings/${drawingId}/status`, body);
    const result = unwrapPayload(res);
    return result?.drawing || result;
  },

  /**
   * POST /drawings/{id}/restore
   * Restore soft-deleted drawing from trash
   */
  restoreDrawing: async (drawingId) => {
    const res = await apiClient.post(`/drawings/${drawingId}/restore`);
    const result = unwrapPayload(res);
    return result?.drawing || result;
  },

  /**
   * GET /drawings/{id}/events
   * Get append-only audit timeline events for drawing
   */
  getDrawingEvents: async (drawingId, params = {}) => {
    const res = await apiClient.get(`/drawings/${drawingId}/events`, { params });
    return unwrapList(res, ['events', 'timeline', 'items']);
  },

  /**
   * GET /drawings/{id}/gfc-history
   * Get GFC issuance and superseding revision history for drawing
   */
  getDrawingGfcHistory: async (drawingId, params = {}) => {
    const res = await apiClient.get(`/drawings/${drawingId}/gfc-history`, { params });
    return unwrapList(res, ['history', 'gfcHistory', 'issues', 'items']);
  },

  // =========================================================
  // 3. GFC Issuance, Withdrawal & Digital Acknowledgements
  // =========================================================

  /**
   * POST /drawings/{id}/versions/{versionId}/issue-gfc
   * Issue drawing version as GFC (Good For Construction) & generate transmittal
   */
  issueGfcVersion: async (drawingId, versionId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/versions/${versionId}/issue-gfc`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /drawings/{id}/gfc/withdraw
   * Withdraw active GFC status from drawing
   */
  withdrawGfc: async (drawingId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/gfc/withdraw`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /drawings/{id}/versions/{versionId}/acknowledge
   * Record contractor/user digital acknowledgement of a GFC version
   */
  acknowledgeGfcVersion: async (drawingId, versionId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/versions/${versionId}/acknowledge`, data);
    return unwrapPayload(res);
  },

  /**
   * GET /drawings/{id}/versions/{versionId}/acks
   * List digital acknowledgements on a drawing version
   */
  getVersionAcks: async (drawingId, versionId, params = {}) => {
    const res = await apiClient.get(`/drawings/${drawingId}/versions/${versionId}/acks`, { params });
    return unwrapList(res, ['acks', 'acknowledgements', 'items']);
  },

  // =========================================================
  // 4. Drawing Versions (8 Endpoints)
  // =========================================================

  /**
   * GET /drawings/{id}/versions
   * List all uploaded versions for drawing
   */
  getDrawingVersions: async (drawingId, params = {}) => {
    const res = await apiClient.get(`/drawings/${drawingId}/versions`, { params });
    return unwrapList(res, ['versions', 'items']);
  },

  /**
   * POST /drawings/{id}/versions
   * Upload new drawing version (main sheet + optional CAD/3D source files)
   */
  uploadDrawingVersion: async (drawingId, dataOrFormData = {}, onProgress = null) => {
    let body = dataOrFormData;
    if (!(dataOrFormData instanceof FormData)) {
      const fd = new FormData();
      const noteParts = [];
      if (dataOrFormData.changeSummary && String(dataOrFormData.changeSummary).trim()) {
        noteParts.push(String(dataOrFormData.changeSummary).trim());
      }
      if (dataOrFormData.notes && String(dataOrFormData.notes).trim()) {
        noteParts.push(String(dataOrFormData.notes).trim());
      }
      if (dataOrFormData.note && String(dataOrFormData.note).trim()) {
        noteParts.push(String(dataOrFormData.note).trim());
      }
      const scalarPayload = {
        ...(dataOrFormData.revisionLabel || dataOrFormData.versionLabel
          ? { revisionLabel: String(dataOrFormData.revisionLabel || dataOrFormData.versionLabel).trim() }
          : {}),
        ...(noteParts.length > 0 ? { note: noteParts.join(' — ') } : {})
      };
      appendScalarFields(fd, scalarPayload, DRAWING_FILE_KEYS);
      await appendDrawingMultipartFiles(fd, dataOrFormData);
      body = fd;
    }

    const res = await apiClient.post(`/drawings/${drawingId}/versions`, body, {
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      }
    });
    const result = unwrapPayload(res);
    return result?.version || result;
  },

  /**
   * GET /drawings/{id}/versions/compare
   * Compare two drawing versions side-by-side
   */
  compareDrawingVersions: async (drawingId, params = {}) => {
    const cleanParams = {
      v1: params.v1 || params.fromVersionId,
      v2: params.v2 || params.toVersionId
    };
    const res = await apiClient.get(`/drawings/${drawingId}/versions/compare`, { params: cleanParams });
    return unwrapPayload(res);
  },

  /**
   * GET /drawings/{id}/versions/{versionId}
   * Get single drawing version details
   */
  getDrawingVersionById: async (drawingId, versionId) => {
    const res = await apiClient.get(`/drawings/${drawingId}/versions/${versionId}`);
    const data = unwrapPayload(res);
    return data?.version || data;
  },

  /**
   * PATCH /drawings/{id}/versions/{versionId}
   * Edit drawing version metadata / notes
   */
  updateDrawingVersion: async (drawingId, versionId, data = {}) => {
    const rev = data.revisionLabel || data.versionLabel;
    const noteText = data.note !== undefined ? data.note : data.notes;
    const payload = {
      ...(rev !== undefined ? { revisionLabel: String(rev).trim() } : {}),
      ...(noteText !== undefined ? { note: String(noteText).trim() } : {})
    };
    const res = await apiClient.patch(`/drawings/${drawingId}/versions/${versionId}`, payload);
    const result = unwrapPayload(res);
    return result?.version || result;
  },

  /**
   * POST /drawings/{id}/versions/{versionId}/restore
   * Promote/restore an older drawing version as new latest version
   */
  restoreDrawingVersion: async (drawingId, versionId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/versions/${versionId}/restore`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /drawings/{id}/versions/{versionId}/void
   * Mark a drawing version as VOID
   */
  voidDrawingVersion: async (drawingId, versionId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/versions/${versionId}/void`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /drawings/{id}/versions/{versionId}/request-approval
   * Send a drawing version to M2.7 Client Approvals engine
   */
  requestVersionApproval: async (drawingId, versionId, data = {}) => {
    const res = await apiClient.post(`/drawings/${drawingId}/versions/${versionId}/request-approval`, data);
    return unwrapPayload(res);
  },

  // =========================================================
  // 5. Drawings - Files (4 Endpoints)
  // =========================================================

  /**
   * GET /drawings/{id}/latest/download
   * Download latest version primary sheet
   */
  downloadLatestSheet: async (drawingId, filename = 'Drawing_Latest.pdf') => {
    return triggerBlobDownload(`/drawings/${drawingId}/latest/download`, {}, filename);
  },

  /**
   * GET /drawings/{id}/gfc/download
   * Download active GFC primary sheet
   */
  downloadGfcSheet: async (drawingId, filename = 'Drawing_GFC.pdf') => {
    return triggerBlobDownload(`/drawings/${drawingId}/gfc/download`, {}, filename);
  },

  /**
   * GET /drawings/{id}/versions/{versionId}/files/{fileId}/download
   * Download specific file belonging to a drawing version
   */
  downloadVersionFile: async (drawingId, versionId, fileId, filename = 'Drawing_File') => {
    return triggerBlobDownload(
      `/drawings/${drawingId}/versions/${versionId}/files/${fileId}/download`,
      {},
      filename
    );
  },

  /**
   * GET /drawings/{id}/versions/{versionId}/files/{fileId}/preview
   * Inline preview of drawing version file (PDF / image) via authenticated blob URL
   */
  fetchVersionFilePreviewUrl: async (drawingId, versionId, fileId) => {
    try {
      const res = await apiClient.get(
        `/drawings/${drawingId}/versions/${versionId}/files/${fileId}/preview`,
        { responseType: 'blob' }
      );
      const rawBlob = res instanceof Blob ? res : new Blob([res?.data || res]);
      let mimeType = rawBlob.type || '';
      if (!mimeType || mimeType === 'application/octet-stream') {
        const header = new Uint8Array(await rawBlob.slice(0, 12).arrayBuffer());
        if (header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46) {
          mimeType = 'application/pdf';
        } else if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) {
          mimeType = 'image/png';
        } else if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
          mimeType = 'image/jpeg';
        } else if (header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x38) {
          mimeType = 'image/gif';
        } else if (
          header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
          header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50
        ) {
          mimeType = 'image/webp';
        } else {
          mimeType = 'application/pdf';
        }
      }
      const typedBlob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });
      return {
        url: window.URL.createObjectURL(typedBlob),
        mimeType
      };
    } catch (err) {
      throw await parseBlobAxiosError(err);
    }
  }
};

export default drawingService;
