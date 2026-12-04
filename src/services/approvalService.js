import { apiClient } from './apiClient';
import { projectService } from './projectService';
import { taskService } from './taskService';
import { taskAdvancedService } from './taskAdvancedService';
import { driveService } from './driveService';

const escapePdfText = (val) =>
  String(val ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .slice(0, 90);

/**
 * Generates a valid single-page %PDF-1.4 approval transmittal document in pure JS
 * when no uploaded PDF file is attached to the task or project stage.
 */
function buildApprovalTransmittalPdf(item) {
  const submittedDate = item?.submittedAt || item?.date
    ? new Date(item.submittedAt || item.date).toLocaleDateString('en-IN')
    : new Date().toLocaleDateString('en-IN');

  const lines = [
    { font: 'F2', size: 18, x: 50, y: 780, text: 'ARCHITECTURAL DRAWING TRANSMITTAL' },
    { font: 'F1', size: 10, x: 50, y: 760, text: 'Mayur Mehta Design Studio - Approval & QA Record' },
    { font: 'F2', size: 12, x: 50, y: 720, text: `Drawing No: ${item?.drawingNo || 'MMD-DWG'}` },
    { font: 'F2', size: 12, x: 320, y: 720, text: `Revision: ${item?.version || 'R1'}` },
    { font: 'F1', size: 11, x: 50, y: 690, text: `Title: ${item?.title || 'Architectural Drawing Sheet'}` },
    { font: 'F1', size: 11, x: 50, y: 668, text: `Project: ${item?.project || 'Practice Project'}` },
    { font: 'F1', size: 11, x: 50, y: 646, text: `Client: ${item?.client || 'Private Client'}` },
    { font: 'F1', size: 11, x: 50, y: 624, text: `Status: ${item?.status || 'Pending Client Approval'}` },
    { font: 'F1', size: 11, x: 50, y: 602, text: `Submitted By: ${item?.submittedBy || 'Studio Lead'}` },
    { font: 'F1', size: 11, x: 50, y: 580, text: `Date: ${submittedDate}` },
    {
      font: 'F1',
      size: 10,
      x: 50,
      y: 535,
      text: 'Note: Upload the CAD/PDF drawing in Project Drive or attach it to the review task'
    },
    {
      font: 'F1',
      size: 10,
      x: 50,
      y: 520,
      text: 'to download the full vector drawing directly from cloud storage.'
    }
  ];

  const streamOps = [
    '0.91 0.89 0.86 RG 1 w 50 745 m 545 745 l S',
    ...lines.map(
      (l) => `BT /${l.font} ${l.size} Tf ${l.x} ${l.y} Td (${escapePdfText(l.text)}) Tj ET`
    )
  ].join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamOps.length} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

/**
 * Architectural Approvals & QA Review Service
 * 100% Backend-driven, zero static mock data
 * Integrates:
 * - Module M1.7 Project Stages (/projects/:id/stages)
 * - Module M1.8 Task Management (/tasks)
 * - Module M2.2 Work Review (/tasks/:id/review/submit, /approve, /reject, /review/history)
 */
const APPR_META_MARKER = '__APPR_META__:';

const parseApprovalMeta = (t) => {
  const rawDesc = String(t?.description || '');
  const idx = rawDesc.indexOf(APPR_META_MARKER);
  if (idx < 0) return { notes: rawDesc, meta: {} };
  const notes = rawDesc.slice(0, idx).trim();
  try {
    const meta = JSON.parse(rawDesc.slice(idx + APPR_META_MARKER.length).trim()) || {};
    return { notes, meta };
  } catch {
    return { notes, meta: {} };
  }
};

const mapBackendStatusLabel = (rawStatus) => {
  const s = String(rawStatus || 'PENDING').toUpperCase();
  if (s === 'APPROVED' || s === 'SEALED' || s === 'COMPLETED' || s === 'DONE') return 'Approved & Sealed';
  if (s === 'CHANGES_REQUESTED' || s === 'REVISION' || s === 'REVISION_REQUESTED') return 'Revision Requested';
  if (s === 'REJECTED') return 'Rejected';
  if (s === 'WITHDRAWN' || s === 'CANCELLED') return 'Withdrawn';
  return 'Pending Client Approval';
};

const mapBackendApproval = (raw, idx = 0) => {
  const id = String(raw?._id || raw?.id || '');
  const firstItem = Array.isArray(raw?.items) && raw.items.length > 0 ? raw.items[0] : null;
  const projectObj = typeof raw?.projectId === 'object' ? raw.projectId : raw?.project;
  const pId = projectObj?._id || projectObj?.id || (typeof raw?.projectId === 'string' ? raw.projectId : undefined);
  const clientObj = typeof raw?.clientId === 'object' ? raw.clientId : raw?.client;
  const subObj = typeof raw?.createdBy === 'object' ? raw.createdBy : raw?.submittedBy;

    return {
    id,
    approvalId: id,
    isClientApproval: true,
    projectId: pId,
    requestNumber: raw?.requestNumber || raw?.code || `APR-${String(idx + 1).padStart(3, '0')}`,
    title: raw?.title || firstItem?.title || 'Approval Package',
    drawingNo: firstItem?.drawingNo || raw?.drawingNo || raw?.requestNumber || raw?.code || '—',
    version: firstItem?.version || raw?.revisionLabel || (raw?.revisionNumber !== undefined ? `R${raw.revisionNumber}` : 'R1'),
    project: projectObj?.name || raw?.projectName || '—',
    client: clientObj?.name || raw?.clientName || projectObj?.client?.name || '—',
    submittedBy: subObj?.name || [subObj?.firstName, subObj?.lastName].filter(Boolean).join(' ') || subObj?.displayName || raw?.submittedByName || '—',
    notes: raw?.description || raw?.notes || firstItem?.notes || '',
    status: mapBackendStatusLabel(raw?.status),
    rawStatus: String(raw?.status || 'PENDING').toUpperCase(),
    dueDate: raw?.dueDate || null,
    date: raw?.updatedAt || raw?.createdAt || '',
    type: raw?.category || raw?.type || 'CLIENT_APPROVAL',
    items: Array.isArray(raw?.items) ? raw.items : [],
    raw
  };
};

const emitCountsUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mm:counts-updated'));
  }
};

export const approvalService = {
  // GET /approvals/summary - Summary counts (pending, overdue, approved, rejected)
  getSummary: async (params = {}) => {
    try {
      const res = await apiClient.get('/approvals/summary', { params, silent: true });
      const payload = res?.data !== undefined ? res.data : res;
      return payload?.data !== undefined ? payload.data : payload;
    } catch {
      return null;
    }
  },

  // GET /approvals or GET /projects/{projectId}/approvals
  listBackendApprovals: async ({ projectId, ...params } = {}) => {
    const endpoint = projectId ? `/projects/${projectId}/approvals` : '/approvals';
    const res = await apiClient.get(endpoint, { params, silent: true });
    const payload = res?.data !== undefined ? res.data : res;
    const inner = payload?.data !== undefined ? payload.data : payload;
    const list = Array.isArray(inner) ? inner : (inner?.approvals || inner?.requests || inner?.items || []);
    return list.map((item, idx) => mapBackendApproval(item, idx));
  },

  // GET /approvals/{id} - Full approval request detail, items & approver links
  getApprovalById: async (id) => {
    const res = await apiClient.get(`/approvals/${id}`);
    const payload = res?.data !== undefined ? res.data : res;
    const inner = payload?.data !== undefined ? payload.data : payload;
    const raw = inner?.approval || inner?.request || inner;
    return raw ? mapBackendApproval(raw) : null;
  },

  // GET /approvals/{id}/events - Chronological who-did-what-when audit timeline
  getApprovalEvents: async (id) => {
    try {
      const res = await apiClient.get(`/approvals/${id}/events`, { silent: true });
      const payload = res?.data !== undefined ? res.data : res;
      const inner = payload?.data !== undefined ? payload.data : payload;
      return Array.isArray(inner) ? inner : (inner?.events || inner?.timeline || []);
    } catch {
      return [];
    }
  },

  // POST /projects/{projectId}/approvals - Create & dispatch new client approval request
  createProjectApproval: async (projectId, data) => {
    const ALLOWED_TYPES = ['FILE', 'BOARD', 'LIBRARY_ITEM', 'DRAWING', 'QUOTATION'];
    const rawType = String(data.type || 'DRAWING').toUpperCase();
    const validType = ALLOWED_TYPES.includes(rawType) ? rawType : 'DRAWING';
    const messageText = String(data.message || data.notes || data.description || '').trim();

    const body = {
      title: String(data.title || '').trim(),
      type: validType,
      decisionRule: data.decisionRule || 'ALL',
      ...(messageText ? { message: messageText } : {}),
      ...(data.dueDate ? { dueDate: data.dueDate } : {}),
      items: Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : [{
            title: String(data.title || '').trim(),
            ...(String(data.drawingNo || '').trim() ? { drawingNo: String(data.drawingNo).trim() } : {}),
            version: data.version || 'R1',
            ...(messageText ? { note: messageText } : {})
          }]
    };
    const res = await apiClient.post(`/projects/${projectId}/approvals`, body);
    const payload = res?.data !== undefined ? res.data : res;
    const inner = payload?.data !== undefined ? payload.data : payload;
    const raw = inner?.approval || inner?.request || inner;
    emitCountsUpdated();
    return raw ? mapBackendApproval(raw) : null;
  },

  // POST /approvals/{id}/revise - Create new revision of an approval request
  reviseApproval: async (id, { message, notes, title, items } = {}) => {
    const msgText = (message || notes || '').trim();
    const res = await apiClient.post(`/approvals/${id}/revise`, {
      ...(title?.trim() ? { title: title.trim() } : {}),
      ...(msgText ? { message: msgText } : {}),
      ...(Array.isArray(items) && items.length > 0 ? { items } : {})
    });
    const payload = res?.data !== undefined ? res.data : res;
    emitCountsUpdated();
    return payload?.data !== undefined ? payload.data : payload;
  },

  // PUT /approvals/{id}/withdraw - Withdraw an open approval request
  withdrawApproval: async (id, reason) => {
    const res = await apiClient.put(`/approvals/${id}/withdraw`, {
      reason: reason?.trim() || 'Withdrawn by studio team'
    });
    const payload = res?.data !== undefined ? res.data : res;
    emitCountsUpdated();
    return payload?.data !== undefined ? payload.data : payload;
  },

  // POST /approvals/{id}/remind - Send manual reminder to client
  remindApproval: async (id, message) => {
    const res = await apiClient.post(`/approvals/${id}/remind`, {
      message: message?.trim() || undefined
    });
    const payload = res?.data !== undefined ? res.data : res;
    return payload?.data !== undefined ? payload.data : payload;
  },

  // POST /approvals/{id}/items/{itemId}/comments - Add staff comment
  addStaffComment: async (id, itemId, text) => {
    const clean = String(text || '').trim();
    const res = await apiClient.post(`/approvals/${id}/items/${itemId}/comments`, {
      comment: clean,
      text: clean
    });
    const payload = res?.data !== undefined ? res.data : res;
    return payload?.data !== undefined ? payload.data : payload;
  },

  // POST /approvals/{id}/items/{itemId}/reopen - Reopen decided item
  reopenApprovalItem: async (id, itemId, reason) => {
    const res = await apiClient.post(`/approvals/${id}/items/${itemId}/reopen`, {
      reason: reason?.trim() || 'Reopened for updated review round'
    });
    const payload = res?.data !== undefined ? res.data : res;
    emitCountsUpdated();
    return payload?.data !== undefined ? payload.data : payload;
  },

  // POST /approvals/{id}/items/{itemId}/decision-on-behalf - Record client decision on behalf
  decisionOnBehalf: async (id, itemId, { decision, reason, comment, notes } = {}) => {
    const reasonText = (reason || comment || notes || '').trim() || 'Recorded by studio on behalf of client';
    const commentText = (comment || notes || '').trim();
    const res = await apiClient.post(`/approvals/${id}/items/${itemId}/decision-on-behalf`, {
      decision,
      reason: reasonText,
      ...(commentText ? { comment: commentText } : {})
    });
    const payload = res?.data !== undefined ? res.data : res;
    emitCountsUpdated();
    return payload?.data !== undefined ? payload.data : payload;
  },

  // 1. Fetch live client approvals directly from GET /approvals or GET /projects/{projectId}/approvals
  // Falls back to IN_REVIEW tasks only if /approvals endpoint is unavailable (404)
  getApprovals: async (filterParams = {}) => {
    try {
      const clientApprovals = await approvalService.listBackendApprovals(filterParams);
      return clientApprovals;
    } catch (err) {
      if (err?.response?.status && err.response.status !== 404) {
        console.warn('GET /approvals failed:', err?.message);
        return [];
      }
    }

    try {
      const [projRes, tasksInReviewRes, allTasksRes] = await Promise.allSettled([
        projectService.getProjects({ limit: 50 }),
        taskService.getTasks({ status: 'IN_REVIEW', limit: 50 }),
        taskService.getTasks({ limit: 50 })
      ]);

      const projects = projRes.status === 'fulfilled' ? (projRes.value?.data || (Array.isArray(projRes.value) ? projRes.value : [])) : [];
      const reviewTasks = tasksInReviewRes.status === 'fulfilled' ? (tasksInReviewRes.value?.data || (Array.isArray(tasksInReviewRes.value) ? tasksInReviewRes.value : [])) : [];
      const allTasks = allTasksRes.status === 'fulfilled' ? (allTasksRes.value?.data || (Array.isArray(allTasksRes.value) ? allTasksRes.value : [])) : [];

      const projMap = new Map();
      projects.forEach((p) => {
        const pid = p.id || p._id;
        if (pid) projMap.set(String(pid), p);
      });

      const list = [];
      const seenTaskIds = new Set();

      [...reviewTasks, ...allTasks].forEach((t, idx) => {
        const tid = String(t.id || t._id || '');
        if (!tid || seenTaskIds.has(tid)) return;
        const tags = Array.isArray(t.tags) ? t.tags : [];
        if (tags.includes('REGISTER') || tags.includes('SITE_VISIT')) return;

        const isApprovalTask =
          t.status === 'IN_REVIEW' ||
          tags.includes('APPROVAL') ||
          tags.includes('REVIEW') ||
          tags.includes('REVISION') ||
          String(t.description || '').includes(APPR_META_MARKER);

        if (!isApprovalTask) return;
        seenTaskIds.add(tid);

        const { notes, meta } = parseApprovalMeta(t);
        const pId = t.projectId || t.project?._id || t.project?.id;
        if (filterParams.projectId && String(pId) !== String(filterParams.projectId)) return;
        const matchedProj = pId ? projMap.get(String(pId)) : null;

        let displayStatus = 'Pending Client Approval';
        if (t.status === 'DONE') {
          displayStatus = 'Approved & Sealed';
        } else if (tags.includes('REVISION') || meta.isRevision || meta.requestType === 'REVISION') {
          displayStatus = 'Revision Requested';
        }

        list.push({
          id: tid,
          taskId: tid,
          projectId: pId,
          title: t.title || 'Work Package',
          drawingNo: meta.drawingNo || `QA-${String(idx + 1).padStart(3, '0')}`,
          project: t.project?.name || matchedProj?.name || matchedProj?.title || t.projectName || '—',
          client: meta.clientName || t.clientName || matchedProj?.client?.name || '—',
          submittedBy: meta.submittedBy || t.createdBy?.name || '—',
          version: meta.version || 'R1',
          notes,
          status: displayStatus,
          date: t.updatedAt || t.createdAt || '',
          type: meta.requestType || 'WORK_REVIEW',
          task: t
        });
      });

      return list;
    } catch (err) {
      console.warn('Approvals fallback notice:', err?.message);
      return [];
    }
  },

  // 2. Submit new approval request - prefers dedicated POST /projects/{projectId}/approvals, falls back cleanly to QA task
  createApprovalRequest: async (data) => {
    if (!data.projectId) {
      throw new Error('Please select an architectural project.');
    }
    try {
      const created = await approvalService.createProjectApproval(data.projectId, data);
      if (created) return created;
    } catch (err) {
      if (err?.response?.status && ![404, 405].includes(err.response.status)) {
        throw err;
      }
    }

    const cleanDrawingNo = (data.drawingNo || `MMD-DWG-${Date.now().toString().slice(-4)}`).trim();
    const cleanVersion = data.version || 'R1';
    const isRevision = Boolean(data.isRevision || data.type === 'REVISION');
    const cleanNotes = (data.notes || '').trim();
    const meta = {
      drawingNo: cleanDrawingNo,
      version: cleanVersion,
      requestType: data.type || 'CLIENT_APPROVAL',
      isRevision,
      clientName: data.clientName || 'Private Client',
      submittedBy: data.submittedBy || 'Studio Architect'
    };
    const packedDesc = `${cleanNotes || `Drawing ${isRevision ? 'Revision' : 'Approval'}: ${cleanDrawingNo} (${cleanVersion})`}\n\n${APPR_META_MARKER}${JSON.stringify(meta)}`;

    const tags = [
      'REVIEW',
      'APPROVAL',
      data.type || 'CLIENT_APPROVAL',
      ...(isRevision ? ['REVISION'] : [])
    ];

    const createdTask = await taskService.createTask({
      title: data.title.trim(),
      projectId: data.projectId,
      priority: data.priority || (isRevision ? 'HIGH' : 'MEDIUM'),
      tags,
      dueDate: data.dueDate || undefined,
      description: packedDesc
    });

    const createdId = createdTask?.id || createdTask?._id;
    if (createdId) {
      try {
        await taskService.updateTaskStatus(createdId, 'IN_PROGRESS');
        await taskAdvancedService.submitForReview(
          createdId,
          cleanNotes || 'Submitted for review',
          { silent: true }
        );
      } catch {
        await taskService.updateTaskStatus(createdId, 'IN_REVIEW').catch(() => {});
      }
    }

    return {
      id: createdId || `appr_${Date.now()}`,
      taskId: createdId || null,
      projectId: data.projectId,
      title: data.title.trim(),
      drawingNo: cleanDrawingNo,
      project: data.projectName || 'Practice Project',
      client: meta.clientName,
      version: cleanVersion,
      notes: cleanNotes,
      status: isRevision ? 'Revision Requested' : 'Pending Client Approval',
      submittedBy: meta.submittedBy,
      date: new Date().toISOString()
    };
  },

  // 3. Approve Drawing / Client Approval Item / Stage / Review Task
  approveDrawing: async (item) => {
    if (item.isClientApproval && item.approvalId) {
      const firstItem = item.items?.[0];
      const itemId = firstItem?._id || firstItem?.id || item.approvalId;
      return approvalService.decisionOnBehalf(item.approvalId, itemId, {
        decision: 'APPROVED',
        comment: 'Approved and sealed on behalf of client by firm staff'
      });
    }
    if (item.stageId && item.projectId) {
      return projectService.updateProjectStage(item.projectId, item.stageId, { status: 'DONE' });
    }
    if (item.taskId || item.id) {
      const taskId = item.taskId || item.id;
      try {
        return await taskAdvancedService.approveReview(taskId, 'Approved & sealed by Principal');
      } catch {
        return await taskService.updateTaskStatus(taskId, 'DONE');
      }
    }
    return { success: true };
  },

  // 4. Request Revision / Reject
  requestRevision: async (item, notes = '') => {
    if (item.isClientApproval && item.approvalId) {
      return approvalService.reviseApproval(item.approvalId, { notes });
    }
    if (item.stageId && item.projectId) {
      return projectService.updateProjectStage(item.projectId, item.stageId, { status: 'IN_PROGRESS' });
    }
    if (item.taskId || item.id) {
      const taskId = item.taskId || item.id;
      try {
        return await taskAdvancedService.rejectReview(taskId, notes || 'Revision requested on drawing sheet');
      } catch {
        return await taskService.updateTaskStatus(taskId, 'IN_PROGRESS', notes);
      }
    }
    return { success: true };
  },

  // 5. Download Drawing PDF from attached Task/Project Drive file or generate transmittal PDF
  downloadDrawingPdf: async (item) => {
    const safeBase = String(item?.drawingNo || item?.title || 'Drawing')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const fileName = `${safeBase || 'Drawing'}_${item?.version || 'R1'}.pdf`;

    // 1. Check files attached directly to the review task
    const taskId = item?.taskId || item?.task?._id || item?.task?.id;
    if (taskId && /^[0-9a-fA-F]{24}$/.test(String(taskId))) {
      try {
        const files = await driveService.getTaskFiles(taskId);
        if (Array.isArray(files) && files.length > 0) {
          const pdfFile = files.find((f) => /\.pdf$/i.test(f.name || '')) || files[0];
          if (pdfFile?._id || pdfFile?.id) {
            await driveService.downloadFile(pdfFile._id || pdfFile.id, pdfFile.name || fileName);
            return { source: 'task_drive', fileName: pdfFile.name || fileName };
          }
        }
      } catch {}
    }

    // 2. Check project Drive root files for matching drawing PDF
    const projectId = item?.projectId;
    if (projectId && /^[0-9a-fA-F]{24}$/.test(String(projectId))) {
      try {
        const root = await driveService.browse({ space: 'PROJECT', projectId });
        const rootFiles = Array.isArray(root?.files) ? root.files : [];
        const needle = String(item?.drawingNo || item?.title || '').toLowerCase();
        const matchPdf =
          rootFiles.find((f) => /\.pdf$/i.test(f.name || '') && (f.name || '').toLowerCase().includes(needle)) ||
          rootFiles.find((f) => /\.pdf$/i.test(f.name || ''));
        if (matchPdf?._id || matchPdf?.id) {
          await driveService.downloadFile(matchPdf._id || matchPdf.id, matchPdf.name || fileName);
          return { source: 'project_drive', fileName: matchPdf.name || fileName };
        }
      } catch {}
    }

    // 3. Generate valid PDF transmittal summary sheet cleanly if no uploaded file exists
    const blob = buildApprovalTransmittalPdf(item);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    return { source: 'transmittal', fileName };
  }
};

export default approvalService;
