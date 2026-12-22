import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Download,
  RefreshCw,
  FileCheck2,
  AlertTriangle,
  Layers,
  History,
  GitCompare,
  Upload,
  CheckCircle2,
  Send,
  Trash2,
  RotateCcw,
  Eye,
  Edit,
  Ban,
  ShieldCheck,
  Archive,
  FileSpreadsheet,
  FolderArchive,
  Clock,
  FileText,
  MoreVertical,
  Share2,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Filter,
  X
} from 'lucide-react';
import { drawingService } from '../../services/drawingService';
import { teamService } from '../../services/teamService';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { Select } from '../../components/common/Select/Select';
import { Modal } from '../../components/common/Modal/Modal';
import { Toast } from '../../components/common/Toast/Toast';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatBytes } from '../../utils/formatBytes';
import './DrawingsWorkbench.css';

const DRAWING_STATUSES = ['DRAFT', 'WIP', 'ISSUED_FOR_REVIEW', 'APPROVED', 'REVISE', 'GFC', 'ARCHIVED'];

const STATUS_BADGE_MAP = {
  DRAFT: { label: 'Draft', variant: 'neutral' },
  WIP: { label: 'WIP', variant: 'neutral' },
  ISSUED_FOR_REVIEW: { label: 'Issued for Review', variant: 'warning' },
  APPROVED: { label: 'Approved', variant: 'success' },
  REVISE: { label: 'Revise', variant: 'danger' },
  GFC: { label: 'GFC Issued', variant: 'success' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' }
};

const DISCIPLINES = [
  'Architectural',
  'Interior Design',
  'Structural',
  'MEP / Services',
  'Electrical',
  'Plumbing',
  'HVAC',
  'Landscape',
  '3D / Presentation',
  'Working Drawing'
];

const SHEET_SIZES = ['A0', 'A1', 'A2', 'A3', 'A4', 'OTHER'];

function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getId(item) {
  return item?._id || item?.id || item?.fileId || item?.versionId || item?.drawingId || '';
}

function hasDrawingActiveGfc(d) {
  return Boolean(
    d?.gfcState === 'ACTIVE' ||
    d?.activeGfc ||
    d?.activeGfcVersion ||
    d?.isGfcActive ||
    d?.hasActiveGfc
  );
}

function getDrawingNumber(item) {
  return item?.drawingNo || item?.drawingNumber || item?.code || item?.sheetNo || item?.number || '—';
}

function getVersionLabel(v) {
  if (!v) return 'R0';
  return v.versionLabel || v.revision || v.rev || (v.versionNumber !== undefined ? `R${v.versionNumber}` : 'R0');
}

function getUserDisplay(u) {
  if (!u) return 'Studio Member';
  if (typeof u === 'string') return u;
  return u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Studio Member';
}

function getShortRevNumber(v) {
  if (!v) return '0';
  const lbl = v.versionLabel || v.revision || v.rev || (v.versionNumber !== undefined ? String(v.versionNumber) : '0');
  return String(lbl).replace(/^R/i, '') || '0';
}

function formatShortDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function parseDrawingDisplayMeta(d = {}) {
  const raw = String(d.description || '');
  let revMeta = null;
  const revIdx = raw.indexOf('__REV_META__:');
  let bodyBeforeMeta = raw;
  if (revIdx >= 0) {
    bodyBeforeMeta = raw.slice(0, revIdx).trim().replace(/\|$/, '').trim();
    try {
      revMeta = JSON.parse(raw.slice(revIdx + '__REV_META__:'.length).trim());
    } catch {
      revMeta = null;
    }
  }

  let discipline = d.discipline || '';
  let stage = d.stage || '';
  let area = d.area || '';
  const cleanTokens = [];
  bodyBeforeMeta
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((tok) => {
      if (/^Discipline:\s*/i.test(tok)) {
        if (!discipline) discipline = tok.replace(/^Discipline:\s*/i, '').trim();
      } else if (/^Stage:\s*/i.test(tok)) {
        if (!stage) stage = tok.replace(/^Stage:\s*/i, '').trim();
      } else if (/^Area:\s*/i.test(tok)) {
        if (!area) area = tok.replace(/^Area:\s*/i, '').trim();
      } else {
        cleanTokens.push(tok);
      }
    });

  const cleanDescription = cleanTokens.join(' | ');
  const fallbackActor = getUserDisplay(d.updatedBy || d.createdBy || '');
  const fallbackDate = formatShortDate(d.updatedAt || d.createdAt);

  if (!revMeta) {
    const st = String(d.status || 'WIP').toUpperCase();
    if (st === 'APPROVED') {
      revMeta = {
        office: { status: 'Approved', by: fallbackActor, date: fallbackDate, comment: '' },
        client: { status: 'Approved', by: fallbackActor, date: fallbackDate, comment: '' },
        final: { status: 'Approved', by: fallbackActor, date: fallbackDate }
      };
    } else if (st === 'ISSUED_FOR_REVIEW') {
      revMeta = {
        office: { status: 'Approved', by: fallbackActor, date: fallbackDate, comment: '' },
        client: { status: 'Pending', by: '', date: '', comment: '' },
        final: { status: 'Pending', by: '', date: '' }
      };
    } else if (st === 'REVISE') {
      revMeta = {
        office: { status: 'Revision', by: fallbackActor, date: fallbackDate, comment: '' },
        client: { status: '--', by: '', date: '', comment: '' },
        final: { status: '--', by: '', date: '' }
      };
    } else {
      revMeta = {
        office: { status: 'Pending', by: '', date: '', comment: '' },
        client: { status: '--', by: '', date: '', comment: '' },
        final: { status: '--', by: '', date: '' }
      };
    }
  }

  return {
    discipline: discipline || 'Architectural',
    stage: stage || '',
    area: area || '',
    cleanDescription,
    reviewMeta: revMeta
  };
}

const SHEET_PRIMARY_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp';
const MODEL_3D_PRIMARY_ACCEPT = '.zip,.glb,.gltf,.obj,.fbx,.skp,.stl,.rvt,.3ds';
const DRAWING_SOURCES_ACCEPT = '.zip,.dwg,.dxf,.pdf,.png,.jpg,.jpeg,.webp,.skp,.rvt,.glb,.gltf';
const IMAGE_OR_PDF_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp']);
const ARCHIVE_OR_3D_EXTS = new Set(['zip', 'dwg', 'dxf', 'glb', 'gltf', 'obj', 'fbx', 'skp', 'stl', 'rvt', '3ds', '3dm']);

function getFileExtension(file) {
  const name = String(file?.name || '');
  const idx = name.lastIndexOf('.');
  return idx !== -1 ? name.slice(idx + 1).toLowerCase() : '';
}

export function DrawingsWorkbench({
  projectId = null,
  projectName = '',
  mode = 'all', // 'all' | 'process' | 'gfc'
  projectStages = [],
  projectsList = [],
  onSelectProject = null
}) {
  const isProjectMode = Boolean(projectId);
  const { user } = useAuth();
  const isProcessRegister = mode === 'process';

  // Sub-tabs: 'drawings' | 'register' | 'attention' | 'gfc-issues'
  const [subTab, setSubTab] = useState(mode === 'gfc' ? 'gfc-issues' : 'drawings');

  // Data state
  const [summary, setSummary] = useState(null);
  const [drawings, setDrawings] = useState([]);
  const [registerRows, setRegisterRows] = useState([]);
  const [attentionRows, setAttentionRows] = useState([]);
  const [gfcIssues, setGfcIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Archezy Process Dwg. State
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [processFilter, setProcessFilter] = useState('ALL'); // 'ALL' | 'PENDING_OFFICE' | 'PENDING_CLIENT' | 'PENDING_FINAL' | 'APPROVED_OFFICE' | 'APPROVED_CLIENT'
  const [showExtraFilters, setShowExtraFilters] = useState(false);
  const [gfcFilter, setGfcFilter] = useState('ALL'); // 'ALL' | 'GFC_ACTIVE' | 'NOT_ISSUED'
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [selectedDrawingIds, setSelectedDrawingIds] = useState([]);
  const [tablePage, setTablePage] = useState(1);
  const [commentPrompt, setCommentPrompt] = useState(null); // { drawing, stageKey: 'office'|'client', text: '' }
  const [savingReviewId, setSavingReviewId] = useState('');

  // Create Drawing Modal (Two-pane Process / GFC Dwg Wizard)
  const [createOpen, setCreateOpen] = useState(false);
  const [createTargetProjectId, setCreateTargetProjectId] = useState(projectId || '');
  const [creating, setCreating] = useState(false);
  const [createProgress, setCreateProgress] = useState(0);
  const [createStep, setCreateStep] = useState('basic'); // 'basic' | 'members'
  const [createMode, setCreateMode] = useState('NEW'); // 'NEW' | 'REVISION'
  const [createErrors, setCreateErrors] = useState({});
  const [studioMembers, setStudioMembers] = useState([]);
  const [approvalMembers, setApprovalMembers] = useState({
    officeReviewer: '',
    clientReviewer: '',
    finalReviewer: ''
  });
  const [revisionForm, setRevisionForm] = useState({
    drawingId: '',
    revisionLabel: 'R1',
    notes: ''
  });
  const [createForm, setCreateForm] = useState({
    drawingNumber: '',
    title: '',
    kind: 'SHEET',
    discipline: DISCIPLINES[0],
    stage: projectStages[0]?.name || '',
    area: '',
    sheetSize: 'A1',
    scale: '1:50',
    description: ''
  });
  const [createPrimaryFile, setCreatePrimaryFile] = useState(null);
  const [createSourceFiles, setCreateSourceFiles] = useState([]);

  useEffect(() => {
    if (!createOpen) return;
    setCreateStep('basic');
    setCreateErrors({});
    if (studioMembers.length === 0) {
      teamService.getDirectory({ limit: 60 })
        .then((list) => {
          if (Array.isArray(list)) setStudioMembers(list);
        })
        .catch(() => { });
    }
  }, [createOpen]);

  useEffect(() => {
    if (projectStages.length > 0 && !createForm.stage) {
      setCreateForm((p) => ({ ...p, stage: projectStages[0]?.name || '' }));
    }
  }, [projectStages]);

  // Inspector Modal (single drawing full lifecycle)
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('overview'); // 'overview' | 'versions' | 'gfc-history' | 'events'
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [selectedDrawing, setSelectedDrawing] = useState(null);
  const [versions, setVersions] = useState([]);
  const [gfcHistory, setGfcHistory] = useState([]);
  const [events, setEvents] = useState([]);

  // Edit Drawing Metadata state inside Inspector Overview
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({});
  const [savingMeta, setSavingMeta] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  // Version Upload Form inside Inspector
  const [uploadVerOpen, setUploadVerOpen] = useState(false);
  const [uploadingVer, setUploadingVer] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [verForm, setVerForm] = useState({
    versionLabel: '',
    notes: '',
    changeSummary: ''
  });
  const [verMainSheet, setVerMainSheet] = useState(null);
  const [verSourceFiles, setVerSourceFiles] = useState([]);

  // Version Detail / Edit / Compare / Acks / Action Prompts
  const [activeVersionDetail, setActiveVersionDetail] = useState(null);
  const [editingVersion, setEditingVersion] = useState(null);
  const [editVerNotes, setEditVerNotes] = useState('');
  const [editVerLabel, setEditVerLabel] = useState('');
  const [compareIds, setCompareIds] = useState({ v1: '', v2: '' });
  const [compareResult, setCompareResult] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [versionAcksModal, setVersionAcksModal] = useState({ open: false, version: null, acks: [], loading: false });
  const [lightbox, setLightbox] = useState({
    open: false,
    drawing: null,
    versions: [],
    files: [],
    activeIndex: 0,
    checkedIds: [],
    previewCache: {},
    showDetails: false,
    showReviewBar: false,
    showReRevision: false,
    loading: false
  });
  const lightboxCacheRef = React.useRef({});

  // Inline Action Modal (Issue GFC, Withdraw GFC, Acknowledge, Request Approval, Void Version)
  const [actionPrompt, setActionPrompt] = useState(null);
  const [actionNote, setActionNote] = useState('');
  const [actionExtra, setActionExtra] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (projectId) setCreateTargetProjectId(projectId);
  }, [projectId]);

  useEffect(() => {
    setSubTab('drawings');
    setGfcFilter(mode === 'gfc' ? 'ALL' : 'ALL');
  }, [mode, projectId]);

  // Fetch all workbench data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const searchClean = search.trim();
      const projectListParams = {
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(gfcFilter === 'GFC_ACTIVE' ? { gfcState: 'ACTIVE' } : {}),
        ...(searchClean ? { search: searchClean } : {})
      };

      if (isProjectMode) {
        const [sumRes, dwgRes, regRes, attRes, gfcRes] = await Promise.allSettled([
          drawingService.getProjectDrawingsSummary(projectId),
          subTab === 'drawings' ? drawingService.getProjectDrawings(projectId, projectListParams) : Promise.resolve(null),
          subTab === 'register' ? drawingService.getProjectDrawingRegister(projectId, searchClean ? { search: searchClean } : {}) : Promise.resolve(null),
          subTab === 'attention' ? drawingService.getProjectAttentionDrawings(projectId) : Promise.resolve(null),
          subTab === 'gfc-issues' ? drawingService.getProjectGfcIssues(projectId) : Promise.resolve(null)
        ]);

        if (sumRes.status === 'fulfilled') setSummary(sumRes.value || null);
        if (subTab === 'drawings') {
          if (dwgRes.status === 'fulfilled' && dwgRes.value) {
            const allItems = dwgRes.value?.items || [];
            setDrawings(includeDeleted ? allItems.filter((x) => x.deletedAt || x.isDeleted) : allItems);
          } else if (dwgRes.status === 'rejected') {
            showToast(extractErrorMessage(dwgRes.reason, 'Failed to load project drawings'), 'error');
          }
        }
        if (subTab === 'register' && regRes.status === 'fulfilled' && regRes.value) setRegisterRows(regRes.value?.items || []);
        if (subTab === 'attention' && attRes.status === 'fulfilled' && attRes.value) setAttentionRows(attRes.value?.items || []);
        if (subTab === 'gfc-issues' && gfcRes.status === 'fulfilled' && gfcRes.value) setGfcIssues(gfcRes.value?.items || []);
      } else {
        const allRes = await drawingService.getAllDrawings({
          limit: 100,
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
          ...(searchClean ? { search: searchClean } : {})
        });
        const allItems = allRes?.items || [];
        setDrawings(includeDeleted ? allItems.filter((x) => x.deletedAt || x.isDeleted) : allItems);
        setSummary(null);
        setRegisterRows([]);
        setAttentionRows([]);
        setGfcIssues([]);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load drawings data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [isProjectMode, projectId, statusFilter, search, includeDeleted, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Computed KPI fallbacks from drawings array if summary keys vary
  const kpis = useMemo(() => {
    const byStatus = summary?.byStatus || summary?.statusCounts || {};
    const total = summary?.total ?? summary?.totalDrawings ?? drawings.length;
    const wip = byStatus.WIP ?? drawings.filter((d) => d.status === 'WIP').length;
    const review = byStatus.ISSUED_FOR_REVIEW ?? drawings.filter((d) => d.status === 'ISSUED_FOR_REVIEW').length;
    const approved = byStatus.APPROVED ?? drawings.filter((d) => d.status === 'APPROVED').length;
    const revise = byStatus.REVISE ?? drawings.filter((d) => d.status === 'REVISE').length;
    const gfcActive =
      summary?.activeGfcCount ??
      summary?.gfcActive ??
      drawings.filter((d) => hasDrawingActiveGfc(d)).length;
    const attentionCount = summary?.attentionCount ?? attentionRows.length;
    return { total, wip, review, approved, revise, gfcActive, attentionCount };
  }, [summary, drawings, attentionRows]);

  const processReviewCounts = useMemo(() => {
    const counts = {
      pendingOffice: 0,
      pendingClient: 0,
      pendingFinal: 0,
      approvedOffice: 0,
      approvedClient: 0
    };
    drawings.forEach((d) => {
      const { reviewMeta } = parseDrawingDisplayMeta(d);
      if (reviewMeta.office?.status === 'Pending') counts.pendingOffice += 1;
      if (reviewMeta.client?.status === 'Pending') counts.pendingClient += 1;
      if (reviewMeta.final?.status === 'Pending') counts.pendingFinal += 1;
      if (reviewMeta.office?.status === 'Approved') counts.approvedOffice += 1;
      if (reviewMeta.client?.status === 'Approved') counts.approvedClient += 1;
    });
    return counts;
  }, [drawings]);

  const filteredDrawings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drawings.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      const hasGfc = hasDrawingActiveGfc(d);
      if (gfcFilter === 'GFC_ACTIVE' && !hasGfc) return false;
      if (gfcFilter === 'NOT_ISSUED' && hasGfc) return false;
      const meta = parseDrawingDisplayMeta(d);
      if (isProcessRegister && processFilter !== 'ALL') {
        if (processFilter === 'PENDING_OFFICE' && meta.reviewMeta.office?.status !== 'Pending') return false;
        if (processFilter === 'PENDING_CLIENT' && meta.reviewMeta.client?.status !== 'Pending') return false;
        if (processFilter === 'PENDING_FINAL' && meta.reviewMeta.final?.status !== 'Pending') return false;
        if (processFilter === 'APPROVED_OFFICE' && meta.reviewMeta.office?.status !== 'Approved') return false;
        if (processFilter === 'APPROVED_CLIENT' && meta.reviewMeta.client?.status !== 'Approved') return false;
      }
      if (!q) return true;
      const hay = [
        getDrawingNumber(d),
        d.title,
        meta.discipline,
        d.area,
        meta.stage,
        meta.cleanDescription,
        d.project?.name || d.projectName
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [drawings, statusFilter, gfcFilter, search, isProcessRegister, processFilter]);

  const PAGE_SIZE = 10;
  const totalPages = Math.max(1, Math.ceil(filteredDrawings.length / PAGE_SIZE));
  const safePage = Math.min(tablePage, totalPages);
  const paginatedDrawings = useMemo(() => {
    if (!isProcessRegister) return filteredDrawings;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDrawings.slice(start, start + PAGE_SIZE);
  }, [filteredDrawings, isProcessRegister, safePage]);

  // Open Inspector for a single drawing
  const openInspector = async (drawingOrId, initialTab = 'overview', autoOpenUpload = false) => {
    const id = typeof drawingOrId === 'string' ? drawingOrId : getId(drawingOrId);
    if (!id) return;

    setInspectorOpen(true);
    setInspectorTab(initialTab);
    setInspectorLoading(true);
    setEditingMeta(false);
    setUploadVerOpen(Boolean(autoOpenUpload));
    setActiveVersionDetail(null);
    setCompareResult(null);

    try {
      const [detailRes, verRes, gfcHistRes, evRes] = await Promise.allSettled([
        drawingService.getDrawingById(id),
        drawingService.getDrawingVersions(id),
        drawingService.getDrawingGfcHistory(id),
        drawingService.getDrawingEvents(id)
      ]);

      const detail = detailRes.status === 'fulfilled' && detailRes.value ? detailRes.value : (typeof drawingOrId === 'object' ? drawingOrId : null);
      setSelectedDrawing(detail);
      if (detail) {
        const parsedMeta = parseDrawingDisplayMeta(detail);
        setMetaForm({
          drawingNumber: getDrawingNumber(detail) === '—' ? '' : getDrawingNumber(detail),
          title: detail.title || '',
          kind: detail.kind || 'SHEET',
          discipline: parsedMeta.discipline || 'Architectural',
          stage: parsedMeta.stage || '',
          area: detail.area || '',
          sheetSize: detail.sheetSize || 'A1',
          scale: detail.scale || '1:50',
          description: parsedMeta.cleanDescription || '',
          reviewMeta: parsedMeta.reviewMeta
        });
      }

      const verList = verRes.status === 'fulfilled' ? verRes.value?.items || [] : [];
      setVersions(verList);
      if (verList.length >= 2) {
        setCompareIds({ v1: getId(verList[1]), v2: getId(verList[0]) });
      } else if (verList.length === 1) {
        setCompareIds({ v1: getId(verList[0]), v2: getId(verList[0]) });
      } else {
        setCompareIds({ v1: '', v2: '' });
      }

      setGfcHistory(gfcHistRes.status === 'fulfilled' ? gfcHistRes.value?.items || [] : []);
      setEvents(evRes.status === 'fulfilled' ? evRes.value?.items || [] : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load drawing details'), 'error');
    } finally {
      setInspectorLoading(false);
    }
  };

  const refreshInspector = () => {
    if (selectedDrawing) openInspector(getId(selectedDrawing), inspectorTab);
  };

  const validateBasicStep = () => {
    const errs = {};
    const targetPid = projectId || createTargetProjectId;
    if (createMode === 'REVISION') {
      if (!revisionForm.drawingId) errs.revisionDrawingId = 'Required';
      if (!revisionForm.revisionLabel.trim()) errs.revisionLabel = 'Required';
      if (!createPrimaryFile) errs.primaryFile = 'Required';
    } else {
      if (!isProjectMode && !targetPid) errs.projectId = 'Required';
      if (!createForm.stage.trim()) errs.stage = 'Required';
      if (!createForm.title.trim()) errs.title = 'Required';
      if (!createForm.drawingNumber.trim()) errs.drawingNumber = 'Required';
      if (!createForm.area.trim()) errs.area = 'Required';
      if (!createPrimaryFile) errs.primaryFile = 'Required';
    }
    setCreateErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Create Drawing handler (POST /projects/{projectId}/drawings or POST /drawings/{id}/versions)
  const handleCreateDrawing = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!validateBasicStep()) {
      setCreateStep('basic');
      return;
    }

    const targetPid = projectId || createTargetProjectId;
    const chosenKind = createForm.kind || 'SHEET';
    if (createPrimaryFile) {
      const ext = getFileExtension(createPrimaryFile);
      if (chosenKind === 'SHEET' && ARCHIVE_OR_3D_EXTS.has(ext)) {
        showToast(
          `"${createPrimaryFile.name}" cannot be the 2D Sheet primary file (.${ext}). Select PDF/Image as Primary Sheet and put .${ext} under CAD / Source Files.`,
          'error'
        );
        return;
      }
      if (chosenKind === 'MODEL_3D' && IMAGE_OR_PDF_EXTS.has(ext)) {
        showToast(
          `JPG/PNG/PDF files cannot be the MODEL_3D primary file. Switch Type to "2D Sheet / Working Drawing" or put images under Supporting / Source Files.`,
          'error'
        );
        return;
      }
    }

    setCreating(true);
    setCreateProgress(0);
    try {
      if (createMode === 'REVISION') {
        await drawingService.uploadDrawingVersion(
          revisionForm.drawingId,
          {
            revisionLabel: revisionForm.revisionLabel.trim(),
            notes: revisionForm.notes.trim(),
            primary: createPrimaryFile ? [createPrimaryFile] : [],
            sources: createSourceFiles
          },
          setCreateProgress
        );
        showToast('New drawing revision uploaded cleanly.');
      } else {
        const reviewerNotes = [
          approvalMembers.officeReviewer ? `Office Reviewer: ${approvalMembers.officeReviewer}` : '',
          approvalMembers.clientReviewer ? `Client Reviewer: ${approvalMembers.clientReviewer}` : '',
          approvalMembers.finalReviewer ? `Final Reviewer: ${approvalMembers.finalReviewer}` : ''
        ].filter(Boolean).join(' | ');
        const fullDesc = [createForm.description.trim(), reviewerNotes].filter(Boolean).join('\n');

        await drawingService.createProjectDrawing(
          targetPid,
          {
            ...createForm,
            description: fullDesc,
            drawingNo: createForm.drawingNumber.trim(),
            kind: chosenKind,
            title: createForm.title.trim(),
            primary: createPrimaryFile ? [createPrimaryFile] : [],
            sources: createSourceFiles
          },
          setCreateProgress
        );
        showToast('Drawing record created cleanly.');
      }

      setCreateOpen(false);
      setCreateStep('basic');
      setCreateErrors({});
      setCreateForm({
        drawingNumber: '',
        title: '',
        kind: 'SHEET',
        discipline: 'Architectural',
        stage: projectStages[0]?.name || '',
        area: '',
        sheetSize: 'A1',
        scale: '1:50',
        description: ''
      });
      setRevisionForm({ drawingId: '', revisionLabel: 'R1', notes: '' });
      setApprovalMembers({ officeReviewer: '', clientReviewer: '', finalReviewer: '' });
      setCreatePrimaryFile(null);
      setCreateSourceFiles([]);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save drawing record'), 'error');
    } finally {
      setCreating(false);
      setCreateProgress(0);
    }
  };

  // Cycle Office / Client / Final Review status and persist to MongoDB drawing metadata + workflow status
  const handlePersistReviewUpdate = async (drawing, nextReviewMeta, customToastMsg = null) => {
    const id = getId(drawing);
    const parsed = parseDrawingDisplayMeta(drawing);
    setSavingReviewId(id);
    try {
      await drawingService.updateDrawing(id, {
        drawingNo: getDrawingNumber(drawing) === '—' ? '' : getDrawingNumber(drawing),
        title: drawing.title,
        kind: drawing.kind || 'SHEET',
        area: drawing.area,
        sheetSize: drawing.sheetSize,
        scale: drawing.scale,
        discipline: parsed.discipline,
        stage: parsed.stage,
        description: parsed.cleanDescription,
        reviewMeta: nextReviewMeta
      });

      let backendStatus = drawing.status || 'WIP';
      if (nextReviewMeta.final?.status === 'Approved') {
        backendStatus = 'APPROVED';
      } else if (
        nextReviewMeta.office?.status === 'Revision' ||
        nextReviewMeta.client?.status === 'Revision' ||
        nextReviewMeta.final?.status === 'Revision'
      ) {
        backendStatus = 'REVISE';
      } else if (nextReviewMeta.office?.status === 'Approved' && nextReviewMeta.client?.status === 'Pending') {
        backendStatus = 'ISSUED_FOR_REVIEW';
      } else if (nextReviewMeta.office?.status === 'Pending') {
        backendStatus = 'WIP';
      }
      if (backendStatus !== drawing.status) {
        await drawingService.updateDrawingStatus(id, { status: backendStatus }).catch(() => { });
      }
      showToast(customToastMsg || 'Review stage updated.');
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update review stage'), 'error');
    } finally {
      setSavingReviewId('');
    }
  };

  const handleCycleProcessReview = (drawing, fieldKey) => {
    const parsed = parseDrawingDisplayMeta(drawing);
    const current = parsed.reviewMeta[fieldKey]?.status || 'Pending';
    const order = ['Pending', 'Approved', 'Revision'];
    const curIdx = order.indexOf(current);
    const nextStatus = order[(curIdx + 1) % order.length];
    const actorName = user?.name || 'Studio Member';
    const todayStr = formatShortDate(new Date());

    const nextReviewMeta = {
      ...parsed.reviewMeta,
      [fieldKey]: {
        ...(parsed.reviewMeta[fieldKey] || {}),
        status: nextStatus,
        by: nextStatus === 'Pending' ? '' : actorName,
        date: nextStatus === 'Pending' ? '' : todayStr
      }
    };
    if (fieldKey === 'office' && nextStatus === 'Approved' && nextReviewMeta.client?.status === '--') {
      nextReviewMeta.client = { status: 'Pending', by: '', date: '', comment: '' };
    }
    if (fieldKey === 'client' && nextStatus === 'Approved' && nextReviewMeta.final?.status === '--') {
      nextReviewMeta.final = { status: 'Pending', by: '', date: '' };
    }

    handlePersistReviewUpdate(drawing, nextReviewMeta, `${fieldKey.toUpperCase()} Review marked ${nextStatus}.`);
  };

  const handleSaveReviewComment = async (e) => {
    e.preventDefault();
    if (!commentPrompt?.drawing) return;
    const { drawing, stageKey, text } = commentPrompt;
    const parsed = parseDrawingDisplayMeta(drawing);
    const nextReviewMeta = {
      ...parsed.reviewMeta,
      [stageKey]: {
        ...(parsed.reviewMeta[stageKey] || { status: 'Pending', by: '', date: '' }),
        comment: text.trim()
      }
    };
    await handlePersistReviewUpdate(drawing, nextReviewMeta, 'Review remark saved.');
    setCommentPrompt(null);
  };

  const handleShareSelectedDrawings = async () => {
    const targets = selectedDrawingIds.length > 0
      ? filteredDrawings.filter((d) => selectedDrawingIds.includes(getId(d)))
      : filteredDrawings;
    if (targets.length === 0) {
      showToast('Select or add drawings first to share.', 'error');
      return;
    }
    const summaryText = [
      `${projectName || 'Project'} — Process Drawings (${targets.length}):`,
      ...targets.slice(0, 15).map((d) => {
        const meta = parseDrawingDisplayMeta(d);
        return `• ${getDrawingNumber(d)} | ${d.title} | Office: ${meta.reviewMeta.office?.status || 'Pending'} | Client: ${meta.reviewMeta.client?.status || '--'}`;
      }),
      `Link: ${window.location.href}`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summaryText);
      showToast(`Copied share summary for ${targets.length} drawing(s) to clipboard.`);
    } catch {
      showToast(`Ready to share ${targets.length} drawing(s).`);
    }
  };

  // Update metadata (PATCH /drawings/{id})
  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!selectedDrawing) return;
    setSavingMeta(true);
    try {
      await drawingService.updateDrawing(getId(selectedDrawing), metaForm);
      showToast('Drawing metadata updated.');
      setEditingMeta(false);
      refreshInspector();
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update drawing metadata'), 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  // Update drawing status (PUT /drawings/{id}/status)
  const handleStatusChange = async (drawingId, newStatus) => {
    try {
      await drawingService.updateDrawingStatus(drawingId, {
        status: newStatus,
        ...(statusNote.trim() ? { note: statusNote.trim() } : {})
      });
      showToast(`Status updated to ${newStatus.replace(/_/g, ' ')}.`);
      setStatusNote('');
      if (inspectorOpen && getId(selectedDrawing) === drawingId) refreshInspector();
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update drawing status'), 'error');
    }
  };

  // Soft delete / Restore drawing
  const handleDeleteDrawing = async (drawing) => {
    const id = getId(drawing);
    try {
      await drawingService.deleteDrawing(id);
      showToast('Drawing moved to trash.');
      if (inspectorOpen && getId(selectedDrawing) === id) setInspectorOpen(false);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete drawing'), 'error');
    }
  };

  const handleRestoreDrawing = async (drawing) => {
    const id = getId(drawing);
    try {
      await drawingService.restoreDrawing(id);
      showToast('Drawing restored from trash.');
      if (inspectorOpen && getId(selectedDrawing) === id) refreshInspector();
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore drawing'), 'error');
    }
  };

  // Upload new version (POST /drawings/{id}/versions)
  const handleUploadVersion = async (e) => {
    e.preventDefault();
    if (!selectedDrawing) return;
    if (!verMainSheet && verSourceFiles.length === 0) {
      showToast('Attach at least a main sheet file to upload a version.', 'error');
      return;
    }

    setUploadingVer(true);
    setUploadProgress(0);
    try {
      await drawingService.uploadDrawingVersion(
        getId(selectedDrawing),
        {
          versionLabel: verForm.versionLabel.trim() || undefined,
          notes: verForm.notes.trim() || undefined,
          changeSummary: verForm.changeSummary.trim() || undefined,
          mainSheet: verMainSheet ? [verMainSheet] : [],
          sourceFiles: verSourceFiles
        },
        setUploadProgress
      );
      showToast('New drawing version uploaded.');
      setUploadVerOpen(false);
      setVerForm({ versionLabel: '', notes: '', changeSummary: '' });
      setVerMainSheet(null);
      setVerSourceFiles([]);
      refreshInspector();
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to upload drawing version'), 'error');
    } finally {
      setUploadingVer(false);
      setUploadProgress(0);
    }
  };

  // Fetch single version detail (GET /drawings/{id}/versions/{versionId})
  const handleInspectVersion = async (ver) => {
    if (!selectedDrawing) return;
    try {
      const detail = await drawingService.getDrawingVersionById(getId(selectedDrawing), getId(ver));
      setActiveVersionDetail(detail || ver);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to fetch version details'), 'error');
    }
  };

  // Save edited version notes/metadata (PATCH /drawings/{id}/versions/{versionId})
  const handleSaveVersionEdit = async (e) => {
    e.preventDefault();
    if (!selectedDrawing || !editingVersion) return;
    try {
      await drawingService.updateDrawingVersion(getId(selectedDrawing), getId(editingVersion), {
        versionLabel: editVerLabel.trim() || undefined,
        notes: editVerNotes.trim()
      });
      showToast('Version notes updated.');
      setEditingVersion(null);
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update version metadata'), 'error');
    }
  };

  // Restore older version as latest (POST /drawings/{id}/versions/{versionId}/restore)
  const handleRestoreVersion = async (ver) => {
    if (!selectedDrawing) return;
    try {
      await drawingService.restoreDrawingVersion(getId(selectedDrawing), getId(ver), {});
      showToast(`Version ${getVersionLabel(ver)} promoted as latest.`);
      refreshInspector();
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore version'), 'error');
    }
  };

  // Compare two versions (GET /drawings/{id}/versions/compare)
  const handleCompareVersions = async () => {
    if (!selectedDrawing || !compareIds.v1 || !compareIds.v2) {
      showToast('Select two versions to compare.', 'warning');
      return;
    }
    setComparing(true);
    try {
      const res = await drawingService.compareDrawingVersions(getId(selectedDrawing), {
        v1: compareIds.v1,
        v2: compareIds.v2
      });
      setCompareResult(res || { v1: compareIds.v1, v2: compareIds.v2 });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to compare versions'), 'error');
    } finally {
      setComparing(false);
    }
  };

  // View version digital acknowledgements (GET /drawings/{id}/versions/{versionId}/acks)
  const handleViewVersionAcks = async (ver) => {
    if (!selectedDrawing) return;
    setVersionAcksModal({ open: true, version: ver, acks: [], loading: true });
    try {
      const res = await drawingService.getVersionAcks(getId(selectedDrawing), getId(ver));
      setVersionAcksModal({ open: true, version: ver, acks: res?.items || [], loading: false });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load acknowledgements'), 'error');
      setVersionAcksModal((prev) => ({ ...prev, loading: false }));
    }
  };

  // Unified handler for GFC Issue, GFC Withdraw, Void Version, Acknowledge GFC, Request Approval
  const handleSubmitActionPrompt = async (e) => {
    e.preventDefault();
    if (!actionPrompt || !selectedDrawing) return;
    const drawingId = getId(selectedDrawing);
    const versionId = actionPrompt.version ? getId(actionPrompt.version) : '';

    setSubmittingAction(true);
    try {
      if (actionPrompt.type === 'issue-gfc') {
        const transmittal = [actionExtra.trim() ? `Issued To: ${actionExtra.trim()}` : '', actionNote.trim()]
          .filter(Boolean)
          .join(' — ');
        await drawingService.issueGfcVersion(drawingId, versionId, {
          ...(transmittal ? { transmittalNote: transmittal } : {})
        });
        showToast('Version issued as Good For Construction (GFC) with transmittal.');
      } else if (actionPrompt.type === 'withdraw-gfc') {
        await drawingService.withdrawGfc(drawingId, {
          reason: actionNote.trim() || 'Withdrawn by studio'
        });
        showToast('Active GFC status withdrawn.');
      } else if (actionPrompt.type === 'void-version') {
        await drawingService.voidDrawingVersion(drawingId, versionId, {
          reason: actionNote.trim() || 'Marked VOID'
        });
        showToast('Drawing version marked VOID.');
      } else if (actionPrompt.type === 'acknowledge') {
        const ackNote = [actionExtra.trim() ? `Role: ${actionExtra.trim()}` : '', actionNote.trim()]
          .filter(Boolean)
          .join(' — ');
        await drawingService.acknowledgeGfcVersion(drawingId, versionId, {
          ...(ackNote ? { note: ackNote } : {})
        });
        showToast('Digital GFC acknowledgement recorded.');
      } else if (actionPrompt.type === 'request-approval') {
        await drawingService.requestVersionApproval(drawingId, versionId, {
          title: actionExtra.trim() || `${getDrawingNumber(selectedDrawing)} — ${selectedDrawing.title}`,
          ...(actionNote.trim() ? { message: actionNote.trim() } : {})
        });
        showToast('Sent to M2.7 Client Approvals engine.');
      }

      setActionPrompt(null);
      setActionNote('');
      setActionExtra('');
      if (inspectorOpen) refreshInspector();
      if (lightbox.open) openDrawingLightbox(drawingId);
      loadData();
    } catch (err) {
      const code = err?.response?.data?.error?.code;
      if (code === 'CLIENT_NOT_LINKED') {
        showToast('Project has no linked Directory Client. Link a client in Directory → Clients or Approvals first.', 'error');
      } else {
        showToast(extractErrorMessage(err, 'Action failed'), 'error');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  // Exports
  const handleExportRegisterCsv = async () => {
    if (!projectId) return;
    try {
      await drawingService.exportProjectRegisterCsv(projectId, {}, projectName || 'Project');
      showToast('Drawing register CSV downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to export drawing register CSV'), 'error');
    }
  };

  const handleDownloadGfcZip = async () => {
    if (!projectId) return;
    try {
      await drawingService.downloadProjectGfcZip(projectId, {}, projectName || 'Project');
      showToast('Active GFC ZIP archive downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to download GFC ZIP set'), 'error');
    }
  };

  // Drawings - Files handlers
  const handleDownloadLatestSheet = async (d) => {
    const id = getId(d);
    const base = `${getDrawingNumber(d)}_${d.title || 'Drawing'}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
    try {
      await drawingService.downloadLatestSheet(id, `${base}_Latest.pdf`);
      showToast('Latest drawing sheet downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to download latest sheet'), 'error');
    }
  };

  const handleDownloadGfcSheet = async (d) => {
    const id = getId(d);
    const base = `${getDrawingNumber(d)}_${d.title || 'Drawing'}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
    try {
      await drawingService.downloadGfcSheet(id, `${base}_GFC.pdf`);
      showToast('Active GFC primary sheet downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'No active GFC sheet available or download failed'), 'error');
    }
  };

  const isFilePreviewable = (fileItem) => {
    const ext = getFileExtension(fileItem);
    const mime = String(fileItem?.mimeType || '').toLowerCase();
    if (mime.startsWith('image/') || mime === 'application/pdf') return true;
    if (['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return true;
    const nonPreviewableExts = new Set([
      'dwg', 'dxf', 'rvt', 'rfa', 'skp', 'glb', 'gltf', 'obj', 'fbx', '3ds', 'step', 'stp', 'iges',
      'zip', 'rar', '7z', 'tar', 'gz', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv'
    ]);
    if (ext && nonPreviewableExts.has(ext)) return false;
    // If metadata has no extension or mimeType (e.g. fallback name like CODE_V1), let /preview endpoint resolve the real blob type
    return !ext || !mime || fileItem?.role === 'PRIMARY';
  };

  const extractDrawingVersionFiles = (versionsList = [], fallbackDrawing = null) => {
    const entries = [];
    const seen = new Set();
    const pushFile = (fObj, ver, role) => {
      if (!fObj) return;
      const vid = getId(ver);
      const fid = getId(fObj);
      if (!fid && !fObj.name && !fObj.filename && !fObj.originalName) return;
      const key = `${vid}:${fid || fObj.name || fObj.filename || fObj.originalName}`;
      if (seen.has(key)) return;
      seen.add(key);
      entries.push({
        key,
        fileId: fid,
        versionId: vid,
        versionLabel: getVersionLabel(ver),
        name: fObj.name || fObj.originalName || fObj.filename || fObj.fileName || `${getDrawingNumber(fallbackDrawing)}_${getVersionLabel(ver)}`,
        mimeType: fObj.mimeType || fObj.contentType || fObj.mime || '',
        sizeBytes: fObj.sizeBytes || fObj.size || 0,
        role,
        versionObj: ver,
        rawFile: fObj
      });
    };

    const list = Array.isArray(versionsList) && versionsList.length > 0
      ? versionsList
      : (fallbackDrawing?.latestVersion ? [fallbackDrawing.latestVersion] : []);

    list.forEach((v) => {
      pushFile(v.mainFile || v.primaryFile || v.primary, v, 'PRIMARY');
      const extraSources = [
        ...(Array.isArray(v.sourceFiles) ? v.sourceFiles : []),
        ...(Array.isArray(v.sources) ? v.sources : []),
        ...(Array.isArray(v.files) ? v.files : [])
      ];
      extraSources.forEach((sf) => pushFile(sf, v, 'SOURCE'));
    });

    return entries;
  };

  const loadLightboxPreviewForItem = useCallback(async (drawingId, item) => {
    if (!drawingId || !item?.versionId || !item?.fileId) return;
    const key = item.key;
    const existing = lightboxCacheRef.current[key];
    if (existing && (existing.url || existing.loading || existing.unsupported)) return;

    if (!isFilePreviewable(item)) {
      const nextEntry = { url: '', mimeType: item.mimeType || '', loading: false, unsupported: true };
      lightboxCacheRef.current[key] = nextEntry;
      setLightbox((prev) => ({
        ...prev,
        previewCache: { ...prev.previewCache, [key]: nextEntry }
      }));
      return;
    }

    const pendingEntry = { url: '', mimeType: item.mimeType || '', loading: true, unsupported: false };
    lightboxCacheRef.current[key] = pendingEntry;
    setLightbox((prev) => ({
      ...prev,
      previewCache: { ...prev.previewCache, [key]: pendingEntry }
    }));

    try {
      const { url, mimeType } = await drawingService.fetchVersionFilePreviewUrl(drawingId, item.versionId, item.fileId);
      const readyEntry = { url, mimeType: mimeType || item.mimeType || '', loading: false, unsupported: false };
      lightboxCacheRef.current[key] = readyEntry;
      setLightbox((prev) => ({
        ...prev,
        previewCache: { ...prev.previewCache, [key]: readyEntry }
      }));
    } catch {
      const errEntry = { url: '', mimeType: item.mimeType || '', loading: false, unsupported: true };
      lightboxCacheRef.current[key] = errEntry;
      setLightbox((prev) => ({
        ...prev,
        previewCache: { ...prev.previewCache, [key]: errEntry }
      }));
    }
  }, []);

  const revokeLightboxUrls = () => {
    Object.values(lightboxCacheRef.current || {}).forEach((entry) => {
      if (entry?.url) window.URL.revokeObjectURL(entry.url);
    });
    lightboxCacheRef.current = {};
  };

  const closeLightbox = useCallback(() => {
    revokeLightboxUrls();
    setLightbox({
      open: false,
      drawing: null,
      versions: [],
      files: [],
      activeIndex: 0,
      checkedIds: [],
      previewCache: {},
      showDetails: false,
      showReviewBar: false,
      showReRevision: false,
      loading: false
    });
  }, []);

  const openDrawingLightbox = async (drawingOrId, focusVersionId = '', focusFileId = '') => {
    const drawingId = typeof drawingOrId === 'string' ? drawingOrId : getId(drawingOrId);
    if (!drawingId) return;
    revokeLightboxUrls();

    const baseDrawing = typeof drawingOrId === 'object' ? drawingOrId : null;
    setLightbox({
      open: true,
      drawing: baseDrawing,
      versions: [],
      files: [],
      activeIndex: 0,
      checkedIds: [],
      previewCache: {},
      showDetails: false,
      showReviewBar: false,
      showReRevision: false,
      loading: true
    });

    try {
      const [detailRes, verRes] = await Promise.allSettled([
        drawingService.getDrawingById(drawingId),
        drawingService.getDrawingVersions(drawingId)
      ]);
      const fullDrawing = (detailRes.status === 'fulfilled' && detailRes.value) ? detailRes.value : baseDrawing;
      const verList = verRes.status === 'fulfilled' ? (verRes.value?.items || []) : [];
      const entries = extractDrawingVersionFiles(verList, fullDrawing);

      let initialIdx = 0;
      if (focusFileId || focusVersionId) {
        const foundIdx = entries.findIndex((it) =>
          (focusFileId && it.fileId === focusFileId) || (focusVersionId && it.versionId === focusVersionId)
        );
        if (foundIdx >= 0) initialIdx = foundIdx;
      }

      setLightbox((prev) => ({
        ...prev,
        drawing: fullDrawing,
        versions: verList,
        files: entries,
        activeIndex: initialIdx,
        loading: false
      }));

      if (entries[initialIdx]) {
        loadLightboxPreviewForItem(drawingId, entries[initialIdx]);
      }
      // Preload image thumbnails cleanly for strip cards
      entries.slice(0, 12).forEach((item, idx) => {
        if (idx !== initialIdx) {
          const ext = getFileExtension(item);
          if (String(item.mimeType || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
            loadLightboxPreviewForItem(drawingId, item);
          }
        }
      });
    } catch (err) {
      setLightbox((prev) => ({ ...prev, loading: false }));
      showToast(extractErrorMessage(err, 'Failed to load drawing viewer'), 'error');
    }
  };

  // Fetch preview whenever user switches active thumbnail via arrow or click
  useEffect(() => {
    if (!lightbox.open || !lightbox.drawing) return;
    const active = lightbox.files[lightbox.activeIndex];
    if (active) {
      loadLightboxPreviewForItem(getId(lightbox.drawing), active);
    }
  }, [lightbox.open, lightbox.activeIndex, lightbox.files, lightbox.drawing, loadLightboxPreviewForItem]);

  // Quick Preview latest main sheet from row -> Opens full-screen Archezy Lightbox Viewer
  const handleQuickPreviewLatest = (d) => {
    openDrawingLightbox(d);
  };

  // Preview a specific version file -> Opens Lightbox focused on that exact version file
  const handlePreviewVersionFile = (versionId, fileObj) => {
    const drawingId = getId(selectedDrawing);
    const fileId = getId(fileObj);
    if (!drawingId) return;
    openDrawingLightbox(selectedDrawing, versionId, fileId);
  };

  // One-click Issue GFC directly from table row
  const handleQuickIssueGfc = async (d) => {
    const id = getId(d);
    if (!id) return;
    try {
      let targetVer = d.latestVersion;
      if (!getId(targetVer)) {
        const res = await drawingService.getDrawingVersions(id);
        targetVer = res?.items?.[0] || null;
      }
      if (!getId(targetVer)) {
        showToast('Upload a drawing sheet version first before issuing GFC.', 'info');
        openInspector(d, 'versions', true);
        return;
      }
      setSelectedDrawing(d);
      setActionNote('');
      setActionExtra('');
      setActionPrompt({
        type: 'issue-gfc',
        version: targetVer,
        title: `Issue ${getDrawingNumber(d)} (${getVersionLabel(targetVer)}) as GFC`
      });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not load drawing versions'), 'error');
    }
  };

  const handleDownloadVersionFile = async (versionId, fileObj) => {
    const drawingId = getId(selectedDrawing);
    const fileId = getId(fileObj);
    if (!drawingId || !versionId || !fileId) return;
    try {
      await drawingService.downloadVersionFile(drawingId, versionId, fileId, fileObj.name || fileObj.filename || 'drawing_file');
      showToast('Drawing file downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to download version file'), 'error');
    }
  };

  const closePreviewModal = closeLightbox;

  const renderStatusBadge = (status) => {
    const cfg = STATUS_BADGE_MAP[status] || { label: status || 'WIP', variant: 'neutral' };
    return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
  };

  return (
    <div className="dwg-workbench">
      {toast && (
        <div className="toast-container">
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      {/* Project-Level KPI Strip (Only in full Drawings/GFC mode; hidden in clean Process Dwg. register) */}
      {isProjectMode && !isProcessRegister && (
        <div className="dwg-kpi-strip">
          <div
            className="dwg-kpi-card is-highlight"
            style={{ cursor: 'pointer' }}
            onClick={() => { setSubTab('drawings'); setStatusFilter('ALL'); setGfcFilter('ALL'); }}
          >
            <span className="dwg-kpi-label">Total Sheets</span>
            <span className="dwg-kpi-value">{kpis.total}</span>
            <span className="dwg-kpi-sub">All project drawings</span>
          </div>
          <div
            className="dwg-kpi-card"
            style={{ cursor: 'pointer' }}
            onClick={() => { setSubTab('drawings'); setStatusFilter('WIP'); setGfcFilter('ALL'); }}
          >
            <span className="dwg-kpi-label">WIP</span>
            <span className="dwg-kpi-value">{kpis.wip}</span>
            <span className="dwg-kpi-sub">In studio drafting</span>
          </div>
          <div
            className="dwg-kpi-card"
            style={{ cursor: 'pointer' }}
            onClick={() => { setSubTab('drawings'); setStatusFilter('ISSUED_FOR_REVIEW'); setGfcFilter('ALL'); }}
          >
            <span className="dwg-kpi-label">In Review</span>
            <span className="dwg-kpi-value">{kpis.review}</span>
            <span className="dwg-kpi-sub">Issued for approval</span>
          </div>
          <div
            className="dwg-kpi-card is-success"
            style={{ cursor: 'pointer' }}
            onClick={() => { setSubTab('drawings'); setStatusFilter('ALL'); setGfcFilter('GFC_ACTIVE'); }}
          >
            <span className="dwg-kpi-label">Active GFC</span>
            <span className="dwg-kpi-value">{kpis.gfcActive}</span>
            <span className="dwg-kpi-sub">Good for construction</span>
          </div>
          <div
            className={`dwg-kpi-card ${kpis.attentionCount > 0 ? 'is-warning' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setSubTab('attention')}
          >
            <span className="dwg-kpi-label">
              Attention <AlertTriangle size={13} color="#C87B2D" />
            </span>
            <span className="dwg-kpi-value">{kpis.attentionCount}</span>
            <span className="dwg-kpi-sub">Revise / Unacked GFC</span>
          </div>
        </div>
      )}

      {/* Clean Single-Row Toolbar for Process Drawings vs Full Sub-Tabs for Drawings/GFC */}
      {isProcessRegister ? (
        <div className="dwg-compact-shell">
          <div className="dwg-compact-toolbar">
            <div className="dwg-compact-left">
              <button
                type="button"
                className={`dwg-icon-action-btn ${showExtraFilters || statusFilter !== 'ALL' || gfcFilter !== 'ALL' || includeDeleted ? 'is-active' : ''}`}
                onClick={() => setShowExtraFilters((v) => !v)}
                title="Toggle status & trash filters"
                aria-label="Toggle filters"
              >
                <Filter size={15} />
              </button>

              <div className="dwg-compact-search">
                <input
                  type="text"
                  placeholder="Search Area / Dwg. Title / Dwg. Description"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setTablePage(1); }}
                />
              </div>

              {subTab === 'drawings' && (
                <div className="dwg-inline-review-filters">
                  <div className="dwg-inline-review-group">
                    <span className="dwg-inline-group-label">Pending</span>
                    {[
                      { id: 'PENDING_OFFICE', label: 'Office', count: processReviewCounts.pendingOffice },
                      { id: 'PENDING_CLIENT', label: 'Client', count: processReviewCounts.pendingClient },
                      { id: 'PENDING_FINAL', label: 'Final', count: processReviewCounts.pendingFinal }
                    ].map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className={`dwg-inline-pill ${processFilter === ch.id ? 'is-active' : ''}`}
                        onClick={() => { setProcessFilter((v) => (v === ch.id ? 'ALL' : ch.id)); setTablePage(1); }}
                      >
                        <span>{ch.label}</span>
                        <span className="dwg-inline-pill-count">{ch.count}</span>
                      </button>
                    ))}
                  </div>

                  <div className="dwg-inline-review-group">
                    <span className="dwg-inline-group-label">Approved</span>
                    {[
                      { id: 'APPROVED_OFFICE', label: 'Office', count: processReviewCounts.approvedOffice },
                      { id: 'APPROVED_CLIENT', label: 'Client', count: processReviewCounts.approvedClient }
                    ].map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className={`dwg-inline-pill ${processFilter === ch.id ? 'is-active' : ''}`}
                        onClick={() => { setProcessFilter((v) => (v === ch.id ? 'ALL' : ch.id)); setTablePage(1); }}
                      >
                        <span>{ch.label}</span>
                        <span className="dwg-inline-pill-count">{ch.count}</span>
                      </button>
                    ))}
                  </div>

                  {(processFilter !== 'ALL' || statusFilter !== 'ALL' || gfcFilter !== 'ALL' || search.trim() || includeDeleted) && (
                    <button
                      type="button"
                      className="dwg-inline-pill dwg-inline-reset"
                      title="Reset filters"
                      onClick={() => {
                        setProcessFilter('ALL');
                        setStatusFilter('ALL');
                        setGfcFilter('ALL');
                        setIncludeDeleted(false);
                        setSearch('');
                        setTablePage(1);
                      }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="dwg-compact-right">
              {(isProjectMode || projectsList.length > 0) && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={Plus}
                  onClick={() => {
                    setCreateTargetProjectId(projectId || getId(projectsList[0]) || '');
                    setCreateOpen(true);
                  }}
                >
                  Process Dwg.
                </Button>
              )}

              <button
                type="button"
                className="dwg-icon-action-btn"
                onClick={handleShareSelectedDrawings}
                title="Share selected or listed Process Drawings"
                aria-label="Share drawings"
              >
                <Share2 size={15} />
              </button>

              <Dropdown
                align="right"
                trigger={
                  <button
                    type="button"
                    className="dwg-icon-action-btn"
                    title="More views & exports"
                    aria-label="More options"
                  >
                    <MoreVertical size={15} />
                  </button>
                }
              >
                <button type="button" className="dropdown-item" onClick={() => setSubTab('drawings')}>
                  <Layers size={14} className="dropdown-item-icon" />
                  <span>Process Drawings ({filteredDrawings.length})</span>
                </button>
                <button type="button" className="dropdown-item" onClick={() => setSubTab('register')}>
                  <FileSpreadsheet size={14} className="dropdown-item-icon" />
                  <span>Drawing Register ({registerRows.length})</span>
                </button>
                <button type="button" className="dropdown-item" onClick={() => setSubTab('attention')}>
                  <AlertTriangle size={14} className="dropdown-item-icon" />
                  <span>Attention Queue ({attentionRows.length})</span>
                </button>
                <button type="button" className="dropdown-item" onClick={() => setSubTab('gfc-issues')}>
                  <ShieldCheck size={14} className="dropdown-item-icon" />
                  <span>GFC Transmittals ({gfcIssues.length})</span>
                </button>
                <div className="dropdown-divider" />
                <button type="button" className="dropdown-item" onClick={handleExportRegisterCsv}>
                  <Download size={14} className="dropdown-item-icon" />
                  <span>Export Register CSV</span>
                </button>
                <button type="button" className="dropdown-item" onClick={handleDownloadGfcZip}>
                  <FolderArchive size={14} className="dropdown-item-icon" />
                  <span>Active GFC Set (.zip)</span>
                </button>
                <button type="button" className="dropdown-item" onClick={loadData}>
                  <RefreshCw size={14} className="dropdown-item-icon" />
                  <span>Refresh</span>
                </button>
              </Dropdown>
            </div>
          </div>

          {showExtraFilters && (
            <div className="dwg-extra-filters-bar">
              <Select
                size="sm"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setTablePage(1); }}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  ...DRAWING_STATUSES.map((st) => ({
                    value: st,
                    label: STATUS_BADGE_MAP[st]?.label || st
                  }))
                ]}
                style={{ width: 'auto', minWidth: '170px' }}
              />
              <button
                type="button"
                className={`dwg-chip ${gfcFilter === 'GFC_ACTIVE' ? 'is-active' : ''}`}
                onClick={() => { setGfcFilter((v) => (v === 'GFC_ACTIVE' ? 'ALL' : 'GFC_ACTIVE')); setTablePage(1); }}
              >
                Active GFC Only
              </button>
              <button
                type="button"
                className={`dwg-chip ${includeDeleted ? 'is-active' : ''}`}
                onClick={() => setIncludeDeleted((v) => !v)}
              >
                Trash View
              </button>
              {subTab !== 'drawings' && (
                <button
                  type="button"
                  className="dwg-chip"
                  onClick={() => setSubTab('drawings')}
                >
                  ← Back to Process Drawings
                </button>
              )}
            </div>
          )}

          {subTab !== 'drawings' && !showExtraFilters && (
            <div className="dwg-extra-filters-bar">
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#6B5F53' }}>
                Viewing: {subTab === 'register' ? 'Drawing Register' : subTab === 'attention' ? 'Attention Queue' : 'GFC Transmittals'}
              </span>
              <button type="button" className="dwg-chip" onClick={() => setSubTab('drawings')}>
                ← Back to Process Drawings
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="dwg-toolbar-card">
          <div className="dwg-subtabs-row">
            <div className="dwg-subtabs">
              <button
                type="button"
                className={`dwg-subtab-btn ${subTab === 'drawings' ? 'is-active' : ''}`}
                onClick={() => setSubTab('drawings')}
              >
                <Layers size={14} /> Drawings List
                <span className="dwg-count-pill">{filteredDrawings.length}</span>
              </button>

              {isProjectMode && (
                <>
                  <button
                    type="button"
                    className={`dwg-subtab-btn ${subTab === 'register' ? 'is-active' : ''}`}
                    onClick={() => setSubTab('register')}
                  >
                    <FileSpreadsheet size={14} /> Drawing Register
                    <span className="dwg-count-pill">{registerRows.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`dwg-subtab-btn ${subTab === 'attention' ? 'is-active' : ''}`}
                    onClick={() => setSubTab('attention')}
                  >
                    <AlertTriangle size={14} /> Attention Queue
                    <span className="dwg-count-pill">{attentionRows.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`dwg-subtab-btn ${subTab === 'gfc-issues' ? 'is-active' : ''}`}
                    onClick={() => setSubTab('gfc-issues')}
                  >
                    <ShieldCheck size={14} /> GFC Transmittals
                    <span className="dwg-count-pill">{gfcIssues.length}</span>
                  </button>
                </>
              )}
            </div>

            <div className="dwg-actions-cluster">
              {isProjectMode && (
                <Dropdown
                  align="right"
                  trigger={
                    <Button size="sm" variant="secondary" icon={Download}>
                      Export
                    </Button>
                  }
                >
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={handleExportRegisterCsv}
                  >
                    <FileSpreadsheet size={14} className="dropdown-item-icon" />
                    <span>Register CSV</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={handleDownloadGfcZip}
                  >
                    <FolderArchive size={14} className="dropdown-item-icon" />
                    <span>Active GFC Set (.zip)</span>
                  </button>
                </Dropdown>
              )}
              <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadData}>
                Refresh
              </Button>
              {(isProjectMode || projectsList.length > 0) && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={Plus}
                  onClick={() => {
                    setCreateTargetProjectId(projectId || getId(projectsList[0]) || '');
                    setCreateOpen(true);
                  }}
                >
                  New Drawing
                </Button>
              )}
            </div>
          </div>

          {/* Search + Status Filter Row */}
          <div className="dwg-filter-row">
            <div className="dwg-search-box">
              <Search size={14} color="#7B6F62" />
              <input
                type="text"
                placeholder="Search Code / Area / Stage / Title / Description..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setTablePage(1); }}
              />
            </div>

            <div className="dwg-status-chips">
              <Select
                size="sm"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setTablePage(1); }}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  ...DRAWING_STATUSES.map((st) => ({
                    value: st,
                    label: STATUS_BADGE_MAP[st]?.label || st
                  }))
                ]}
                style={{ width: 'auto', minWidth: '170px' }}
              />
              <button
                type="button"
                className={`dwg-chip ${gfcFilter === 'GFC_ACTIVE' ? 'is-active' : ''}`}
                onClick={() => { setGfcFilter((v) => (v === 'GFC_ACTIVE' ? 'ALL' : 'GFC_ACTIVE')); setTablePage(1); }}
              >
                Active GFC Only
              </button>
              <button
                type="button"
                className={`dwg-chip ${includeDeleted ? 'is-active' : ''}`}
                onClick={() => setIncludeDeleted((v) => !v)}
                title="Toggle deleted drawings to restore from trash"
              >
                Trash View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record count & pagination bar sits cleanly above the table card in Process Drawings */}
      {isProcessRegister && subTab === 'drawings' && !loading && filteredDrawings.length > 0 && (
        <div className="dwg-meta-pager-bar is-detached">
          <div>
            Total Record: <strong>{drawings.length}</strong> | Current Records: <strong>{filteredDrawings.length}</strong>
            {selectedDrawingIds.length > 0 && (
              <span style={{ marginLeft: '10px', color: '#1E1A17', fontWeight: 600 }}>
                ({selectedDrawingIds.length} selected)
              </span>
            )}
          </div>
          <div className="dwg-pager-controls">
            <span className="dwg-page-pill">{safePage} / {totalPages} Pages</span>
            <button
              type="button"
              className="dwg-pager-btn"
              disabled={safePage <= 1}
              onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              aria-label="Previous Page"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="dwg-pager-btn"
              disabled={safePage >= totalPages}
              onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next Page"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area by SubTab */}
      <div className="dwg-table-card">
        {loading ? (
          <div className="dwg-empty-state">Loading drawings and GFC records...</div>
        ) : subTab === 'drawings' ? (
          filteredDrawings.length === 0 ? (
            <div className="dwg-empty-state">
              <Layers size={34} color="#C7B69E" />
              <div style={{ fontWeight: 700, color: '#1E1A17' }}>No drawings matched your view</div>
              <div style={{ fontSize: '12.5px' }}>
                Create a drawing record with sheets/CAD source files or clear active filters.
              </div>
            </div>
          ) : isProcessRegister ? (
            <>
              <div className="dwg-table-scroll">
                <table className="dwg-table dwg-table-dark-head">
                  <thead>
                    <tr>
                      <th style={{ width: '36px' }}>
                        <input
                          type="checkbox"
                          checked={paginatedDrawings.length > 0 && paginatedDrawings.every((d) => selectedDrawingIds.includes(getId(d)))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedDrawingIds(paginatedDrawings.map((d) => getId(d)));
                            } else {
                              setSelectedDrawingIds([]);
                            }
                          }}
                          aria-label="Select all process drawings"
                        />
                      </th>
                      <th>Code</th>
                      <th>Rev.</th>
                      <th>Area</th>
                      <th>Stage</th>
                      <th>Title</th>
                      <th>Description</th>
                      <th>Office Review</th>
                      <th>Client Review</th>
                      <th>Final Review</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedDrawings.map((d) => {
                      const id = getId(d);
                      const isDeleted = Boolean(d.deletedAt || d.isDeleted);
                      const hasGfc = hasDrawingActiveGfc(d);
                      const meta = parseDrawingDisplayMeta(d);
                      const revNum = getShortRevNumber(d.latestVersion || { versionLabel: d.latestVersionLabel || d.currentRevision });
                      const renderReviewPill = (stageObj, stageKey, withComment = true) => {
                        const st = stageObj?.status || '--';
                        const pillCls = st === 'Approved'
                          ? 'is-approved'
                          : st === 'Revision'
                            ? 'is-revision'
                            : st === 'Pending'
                              ? 'is-pending'
                              : '';
                        return (
                          <div className="dwg-review-cell">
                            {withComment && (
                              <button
                                type="button"
                                className={`dwg-comment-btn ${stageObj?.comment ? 'has-comment' : ''}`}
                                title={stageObj?.comment ? `Remark: ${stageObj.comment}` : 'Add review remark'}
                                onClick={() => setCommentPrompt({ drawing: d, stageKey, text: stageObj?.comment || '' })}
                              >
                                <MessageSquare size={14} />
                              </button>
                            )}
                            <div className="dwg-review-stack">
                              <button
                                type="button"
                                className={`dwg-review-pill ${pillCls}`}
                                disabled={savingReviewId === id || isDeleted}
                                title="Click to cycle Pending -> Approved -> Revision"
                                onClick={() => handleCycleProcessReview(d, stageKey)}
                              >
                                {st}
                              </button>
                              {(stageObj?.by || stageObj?.date) && (
                                <span className="dwg-reviewer-meta">
                                  {[stageObj.by, stageObj.date].filter(Boolean).join(' · ')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      };

                      return (
                        <tr key={id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedDrawingIds.includes(id)}
                              onChange={() =>
                                setSelectedDrawingIds((prev) =>
                                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                                )
                              }
                              aria-label={`Select ${getDrawingNumber(d)}`}
                            />
                          </td>
                          <td>
                            <span
                              className="dwg-code-tag"
                              style={{ cursor: 'pointer' }}
                              title="Click to open Drawing Viewer"
                              onClick={() => openDrawingLightbox(d)}
                            >
                              {getDrawingNumber(d)}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{revNum}</td>
                          <td>{meta.area || '—'}</td>
                          <td style={{ maxWidth: '170px' }}>{meta.stage || meta.discipline || '—'}</td>
                          <td>
                            <div
                              style={{ fontWeight: 600, color: '#1E1A17', cursor: 'pointer' }}
                              onClick={() => openDrawingLightbox(d)}
                            >
                              {d.title || 'Untitled Drawing'}
                            </div>
                          </td>
                          <td style={{ maxWidth: '180px', color: '#5C5248' }}>
                            {meta.cleanDescription || '—'}
                          </td>
                          <td>{renderReviewPill(meta.reviewMeta.office, 'office', true)}</td>
                          <td>{renderReviewPill(meta.reviewMeta.client, 'client', true)}</td>
                          <td>{renderReviewPill(meta.reviewMeta.final, 'final', false)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="dwg-row-actions">
                              <button
                                type="button"
                                className="dwg-icon-btn"
                                title="View Revisions & Audit History"
                                onClick={() => openInspector(d, 'versions')}
                              >
                                <RotateCcw size={14} />
                              </button>
                              <Dropdown
                                align="right"
                                trigger={
                                  <button
                                    type="button"
                                    className="dwg-icon-btn"
                                    title="More drawing actions"
                                    aria-label="More drawing actions"
                                  >
                                    <MoreVertical size={14} />
                                  </button>
                                }
                              >
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => handleQuickPreviewLatest(d)}
                                >
                                  <FileText size={14} className="dropdown-item-icon" />
                                  <span>Preview Latest Sheet</span>
                                </button>
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => handleDownloadLatestSheet(d)}
                                >
                                  <Download size={14} className="dropdown-item-icon" />
                                  <span>Download Latest Sheet</span>
                                </button>
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => openInspector(d, 'versions', true)}
                                >
                                  <Upload size={14} className="dropdown-item-icon" />
                                  <span>Upload New Version</span>
                                </button>
                                {!hasGfc ? (
                                  <button
                                    type="button"
                                    className="dropdown-item"
                                    onClick={() => handleQuickIssueGfc(d)}
                                  >
                                    <ShieldCheck size={14} className="dropdown-item-icon" />
                                    <span>Issue as GFC</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="dropdown-item"
                                    onClick={() => handleDownloadGfcSheet(d)}
                                  >
                                    <ShieldCheck size={14} className="dropdown-item-icon" />
                                    <span>Download Active GFC</span>
                                  </button>
                                )}
                                {isDeleted ? (
                                  <button
                                    type="button"
                                    className="dropdown-item"
                                    onClick={() => handleRestoreDrawing(d)}
                                  >
                                    <RotateCcw size={14} className="dropdown-item-icon" />
                                    <span>Restore Drawing</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="dropdown-item"
                                    onClick={() => handleDeleteDrawing(d)}
                                  >
                                    <Trash2 size={14} className="dropdown-item-icon" />
                                    <span>Move to Trash</span>
                                  </button>
                                )}
                              </Dropdown>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="dwg-table-scroll">
              <table className="dwg-table">
                <thead>
                  <tr>
                    <th>Drawing No.</th>
                    {!isProjectMode && <th>Project</th>}
                    <th>Title</th>
                    <th>Discipline / Stage</th>
                    <th>Latest Rev</th>
                    <th>Status</th>
                    <th>GFC State</th>
                    <th>Updated</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrawings.map((d) => {
                    const id = getId(d);
                    const isDeleted = Boolean(d.deletedAt || d.isDeleted);
                    const hasGfc = hasDrawingActiveGfc(d);
                    return (
                      <tr key={id}>
                        <td>
                          <span
                            className="dwg-code-tag"
                            style={{ cursor: 'pointer' }}
                            title="Click to open Drawing Viewer"
                            onClick={() => openDrawingLightbox(d)}
                          >
                            {getDrawingNumber(d)}
                          </span>
                        </td>
                        {!isProjectMode && (
                          <td>
                            <button
                              type="button"
                              className="dwg-chip"
                              onClick={() => onSelectProject?.(getId(d.project) || d.projectId)}
                            >
                              {d.project?.name || d.projectName || 'Open Project'}
                            </button>
                          </td>
                        )}
                        <td>
                          <div style={{ fontWeight: 600, color: '#1E1A17', cursor: 'pointer' }} onClick={() => openDrawingLightbox(d)}>
                            {d.title || 'Untitled Drawing'}
                          </div>
                          {d.area && <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>Area: {d.area}</div>}
                        </td>
                        <td>
                          <div>{d.discipline || '—'}</div>
                          {d.stage && <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{d.stage}</div>}
                        </td>
                        <td>
                          <span className="dwg-rev-badge">
                            {getVersionLabel(d.latestVersion || { versionLabel: d.latestVersionLabel || d.currentRevision })}
                          </span>
                        </td>
                        <td>
                          {isDeleted ? (
                            <Badge variant="danger">Deleted</Badge>
                          ) : (
                            <select
                              className="dwg-select"
                              style={{ width: 'auto', minWidth: '132px', padding: '4px 8px', fontSize: '12px', fontWeight: 600 }}
                              value={d.status || 'WIP'}
                              onChange={(e) => handleStatusChange(id, e.target.value)}
                              title="Change drawing workflow status"
                            >
                              {DRAWING_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {STATUS_BADGE_MAP[st]?.label || st}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td>
                          {hasGfc ? (
                            <span className="dwg-gfc-pill">
                              <ShieldCheck size={12} /> Active GFC
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="dwg-chip"
                              style={{ fontSize: '11.5px', padding: '3px 9px' }}
                              onClick={() => handleQuickIssueGfc(d)}
                              title="Issue latest version as Good For Construction"
                            >
                              Issue GFC
                            </button>
                          )}
                        </td>
                        <td style={{ fontSize: '12px', color: '#7B6F62' }}>
                          {formatDateTime(d.updatedAt || d.createdAt)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="dwg-row-actions">
                            <button
                              type="button"
                              className="dwg-icon-btn"
                              title="Preview Latest Sheet"
                              onClick={() => handleQuickPreviewLatest(d)}
                            >
                              <FileText size={14} />
                            </button>
                            <button
                              type="button"
                              className="dwg-icon-btn"
                              title="Inspect, Versions & GFC"
                              onClick={() => openInspector(d, 'overview')}
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              className="dwg-icon-btn"
                              title="Download Latest Sheet"
                              onClick={() => handleDownloadLatestSheet(d)}
                            >
                              <Download size={14} />
                            </button>
                            <Dropdown
                              align="right"
                              trigger={
                                <button
                                  type="button"
                                  className="dwg-icon-btn"
                                  title="More drawing actions"
                                  aria-label="More drawing actions"
                                >
                                  <MoreVertical size={14} />
                                </button>
                              }
                            >
                              <button
                                type="button"
                                className="dropdown-item"
                                onClick={() => openInspector(d, 'versions', true)}
                              >
                                <Upload size={14} className="dropdown-item-icon" />
                                <span>Upload New Version</span>
                              </button>
                              {hasGfc && (
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => handleDownloadGfcSheet(d)}
                                >
                                  <ShieldCheck size={14} className="dropdown-item-icon" />
                                  <span>Download Active GFC</span>
                                </button>
                              )}
                              {isDeleted ? (
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => handleRestoreDrawing(d)}
                                >
                                  <RotateCcw size={14} className="dropdown-item-icon" />
                                  <span>Restore Drawing</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => handleDeleteDrawing(d)}
                                >
                                  <Trash2 size={14} className="dropdown-item-icon" />
                                  <span>Move to Trash</span>
                                </button>
                              )}
                            </Dropdown>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : subTab === 'register' ? (
          registerRows.length === 0 ? (
            <div className="dwg-empty-state">
              <FileSpreadsheet size={34} color="#C7B69E" />
              <div style={{ fontWeight: 700, color: '#1E1A17' }}>Drawing register is empty</div>
              <div style={{ fontSize: '12.5px' }}>Add drawings to generate the structured register.</div>
            </div>
          ) : (
            <div className="dwg-table-scroll">
              <table className="dwg-table">
                <thead>
                  <tr>
                    <th>Sheet No.</th>
                    <th>Title</th>
                    <th>Discipline</th>
                    <th>Stage / Area</th>
                    <th>Size / Scale</th>
                    <th>Latest Rev</th>
                    <th>Status</th>
                    <th>Active GFC</th>
                    <th>Acks</th>
                    <th style={{ textAlign: 'right' }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {registerRows.map((r, idx) => (
                    <tr key={getId(r) || idx}>
                      <td><span className="dwg-code-tag">{getDrawingNumber(r)}</span></td>
                      <td style={{ fontWeight: 600 }}>{r.title || '—'}</td>
                      <td>{r.discipline || '—'}</td>
                      <td>{[r.stage, r.area].filter(Boolean).join(' · ') || '—'}</td>
                      <td>{[r.sheetSize, r.scale].filter(Boolean).join(' · ') || '—'}</td>
                      <td><span className="dwg-rev-badge">{r.latestRevision || r.latestVersionLabel || getVersionLabel(r.latestVersion)}</span></td>
                      <td>{renderStatusBadge(r.status)}</td>
                      <td>
                        {r.gfcStatus || r.activeGfc || r.isGfcActive ? (
                          <span className="dwg-gfc-pill">{r.gfcVersionLabel || r.gfcStatus || 'Active'}</span>
                        ) : '—'}
                      </td>
                      <td>{r.ackCount ?? r.acksCount ?? 0}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Button size="sm" variant="secondary" onClick={() => openInspector(r, 'versions')}>
                          Versions
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : subTab === 'attention' ? (
          attentionRows.length === 0 ? (
            <div className="dwg-empty-state">
              <CheckCircle2 size={34} color="#18794E" />
              <div style={{ fontWeight: 700, color: '#1E1A17' }}>All sheets clear</div>
              <div style={{ fontSize: '12.5px' }}>No REVISE drawings, pending reviews, or unacknowledged GFCs.</div>
            </div>
          ) : (
            <div className="dwg-attention-grid">
              {attentionRows.map((item, idx) => (
                <div key={getId(item) || idx} className="dwg-attention-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span className="dwg-code-tag">{getDrawingNumber(item)}</span>
                    {renderStatusBadge(item.status)}
                  </div>
                  <div style={{ fontWeight: 700, color: '#1E1A17' }}>{item.title || 'Drawing Attention Item'}</div>
                  <div style={{ fontSize: '12px', color: '#8C3710' }}>
                    {item.attentionReason || item.reason || 'Requires revision, review decision, or GFC acknowledgement'}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                    <Button size="sm" variant="secondary" onClick={() => openInspector(item, 'versions')}>
                      Open Drawing
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          /* GFC Transmittals / Issues */
          gfcIssues.length === 0 ? (
            <div className="dwg-empty-state">
              <ShieldCheck size={34} color="#C7B69E" />
              <div style={{ fontWeight: 700, color: '#1E1A17' }}>No GFC transmittals recorded yet</div>
              <div style={{ fontSize: '12.5px' }}>Open any drawing &rarr; Versions tab to issue a sheet as Good For Construction.</div>
            </div>
          ) : (
            <div className="dwg-table-scroll">
              <table className="dwg-table">
                <thead>
                  <tr>
                    <th>Transmittal No.</th>
                    <th>Drawing</th>
                    <th>Version</th>
                    <th>Issued By</th>
                    <th>Issued To</th>
                    <th>Notes</th>
                    <th>Issued At</th>
                    <th style={{ textAlign: 'right' }}>Open</th>
                  </tr>
                </thead>
                <tbody>
                  {gfcIssues.map((iss, idx) => (
                    <tr key={getId(iss) || idx}>
                      <td><span className="dwg-code-tag">{iss.transmittalNumber || iss.code || `GFC-${idx + 1}`}</span></td>
                      <td style={{ fontWeight: 600 }}>
                        {iss.drawing?.drawingNo || iss.drawing?.drawingNumber || iss.drawingNo || iss.drawingNumber || ''} {iss.drawing?.title || iss.drawingTitle || 'Drawing'}
                      </td>
                      <td><span className="dwg-rev-badge">{iss.versionLabel || iss.version?.versionLabel || 'R0'}</span></td>
                      <td>{getUserDisplay(iss.issuedBy)}</td>
                      <td>{iss.issuedTo || iss.recipient || 'Site / Contractor'}</td>
                      <td style={{ maxWidth: '240px' }}>{iss.notes || iss.transmittalNote || '—'}</td>
                      <td style={{ fontSize: '12px', color: '#7B6F62' }}>{formatDateTime(iss.issuedAt || iss.createdAt)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openInspector(getId(iss.drawing) || iss.drawingId, 'gfc-history')}
                        >
                          History
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* ADD PROCESS / GFC DRAWING WIZARD MODAL */}
      {createOpen && (
        <div className="dwg-wizard-backdrop" onClick={() => !creating && setCreateOpen(false)}>
          <div className="dwg-wizard-shell is-modern" onClick={(e) => e.stopPropagation()}>
            {/* Clean Modal Header */}
            <div className="dwg-wizard-top">
              <div className="dwg-wizard-top-row">
                <div className="dwg-wizard-title-group">
                  <h3 className="dwg-wizard-title">
                    {mode === 'gfc' ? 'Add GFC Drawing' : 'Add Process Drawing'}
                  </h3>
                  <p className="dwg-wizard-subtitle">
                    {createStep === 'basic'
                      ? 'Fill in drawing details and attach your sheet or model file.'
                      : 'Optionally assign reviewers for the approval workflow.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="dwg-wizard-close"
                  onClick={() => !creating && setCreateOpen(false)}
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Horizontal Stepper */}
              <div className="dwg-wizard-stepper">
                <button
                  type="button"
                  className={`dwg-wizard-step-btn ${createStep === 'basic' ? 'is-active' : 'is-done'}`}
                  onClick={() => setCreateStep('basic')}
                >
                  <span className="dwg-wizard-step-num">1</span>
                  <span>Basic Details</span>
                </button>
                <span className="dwg-wizard-step-sep" />
                <button
                  type="button"
                  className={`dwg-wizard-step-btn ${createStep === 'members' ? 'is-active' : ''}`}
                  onClick={() => {
                    if (validateBasicStep()) setCreateStep('members');
                  }}
                >
                  <span className="dwg-wizard-step-num">2</span>
                  <span>Approval Members</span>
                </button>
              </div>
            </div>

            <div className="dwg-wizard-main">
              <div className="dwg-wizard-body is-modern">
                {createStep === 'basic' ? (
                  <>
                    {/* Type Segmented Toggle */}
                    <div className="dwg-wizard-field-group">
                      <label className="dwg-wizard-label-top">Drawing Type</label>
                      <div className="dwg-wizard-seg">
                        <button
                          type="button"
                          className={`dwg-wizard-seg-btn ${createMode === 'NEW' ? 'is-active' : ''}`}
                          onClick={() => {
                            setCreateMode('NEW');
                            setCreateErrors({});
                          }}
                        >
                          New Drawing
                        </button>
                        <button
                          type="button"
                          className={`dwg-wizard-seg-btn ${createMode === 'REVISION' ? 'is-active' : ''}`}
                          onClick={() => {
                            setCreateMode('REVISION');
                            setCreateErrors({});
                          }}
                        >
                          Revision
                        </button>
                      </div>
                    </div>

                    {!isProjectMode && createMode === 'NEW' && (
                      <div className="dwg-wizard-field-group">
                        <label className="dwg-wizard-label-top">
                          Project<span className="dwg-wizard-req-star">*</span>
                        </label>
                        <Select
                          value={createTargetProjectId}
                          onChange={(e) => {
                            setCreateTargetProjectId(e.target.value);
                            setCreateErrors((p) => ({ ...p, projectId: '' }));
                          }}
                          placeholder="Select Project"
                          options={[
                            { value: '', label: 'Select Project' },
                            ...projectsList.map((p) => ({
                              value: getId(p),
                              label: p.name || p.code
                            }))
                          ]}
                        />
                        {createErrors.projectId && <span className="dwg-wizard-err">{createErrors.projectId}</span>}
                      </div>
                    )}

                    {createMode === 'REVISION' ? (
                      <>
                        <div className="dwg-wizard-grid-2">
                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Drawing<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <Select
                              value={revisionForm.drawingId}
                              onChange={(e) => {
                                setRevisionForm((p) => ({ ...p, drawingId: e.target.value }));
                                setCreateErrors((p) => ({ ...p, revisionDrawingId: '' }));
                              }}
                              placeholder="Select Existing Drawing"
                              options={[
                                { value: '', label: 'Select Existing Drawing' },
                                ...drawings.map((d) => ({
                                  value: getId(d),
                                  label: `${getDrawingNumber(d)} — ${d.title}`
                                }))
                              ]}
                            />
                            {createErrors.revisionDrawingId && (
                              <span className="dwg-wizard-err">{createErrors.revisionDrawingId}</span>
                            )}
                          </div>

                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Revision<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <input
                              className="dwg-input"
                              placeholder="e.g. R1, R2"
                              value={revisionForm.revisionLabel}
                              onChange={(e) => {
                                setRevisionForm((p) => ({ ...p, revisionLabel: e.target.value }));
                                setCreateErrors((p) => ({ ...p, revisionLabel: '' }));
                              }}
                            />
                            {createErrors.revisionLabel && (
                              <span className="dwg-wizard-err">{createErrors.revisionLabel}</span>
                            )}
                          </div>
                        </div>

                        <div className="dwg-wizard-field-group">
                          <label className="dwg-wizard-label-top">Revision Notes</label>
                          <textarea
                            className="dwg-textarea"
                            rows={3}
                            placeholder="Enter Revision Change Notes"
                            value={revisionForm.notes}
                            onChange={(e) => setRevisionForm((p) => ({ ...p, notes: e.target.value }))}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Row 1: Stage & Area */}
                        <div className="dwg-wizard-grid-2">
                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Stage<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <input
                              className="dwg-input"
                              list="dwg-project-stages-list"
                              placeholder="Select Drawing Stage"
                              value={createForm.stage}
                              onChange={(e) => {
                                setCreateForm((p) => ({ ...p, stage: e.target.value }));
                                setCreateErrors((p) => ({ ...p, stage: '' }));
                              }}
                            />
                            <datalist id="dwg-project-stages-list">
                              {projectStages.map((st, idx) => (
                                <option key={getId(st) || idx} value={st.name || st.stageName || ''} />
                              ))}
                              <option value="01_Site Survey" />
                              <option value="02_Conceptualisation & Presentation" />
                              <option value="03_Design Development" />
                              <option value="04_Working Drawing" />
                              <option value="05_GFC" />
                            </datalist>
                            {createErrors.stage && <span className="dwg-wizard-err">{createErrors.stage}</span>}
                          </div>

                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Area<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <input
                              className="dwg-input"
                              list="dwg-area-suggestions"
                              placeholder="Select or Enter Area"
                              value={createForm.area}
                              onChange={(e) => {
                                setCreateForm((p) => ({ ...p, area: e.target.value }));
                                setCreateErrors((p) => ({ ...p, area: '' }));
                              }}
                            />
                            <datalist id="dwg-area-suggestions">
                              <option value="Ground Floor" />
                              <option value="First Floor" />
                              <option value="Second Floor" />
                              <option value="Basement" />
                              <option value="Terrace" />
                              <option value="Exterior / Elevation" />
                            </datalist>
                            {createErrors.area && <span className="dwg-wizard-err">{createErrors.area}</span>}
                          </div>
                        </div>

                        {/* Row 2: Title & Code */}
                        <div className="dwg-wizard-grid-2">
                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Drawing Title<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <input
                              className="dwg-input"
                              placeholder="Enter Drawing Title"
                              value={createForm.title}
                              onChange={(e) => {
                                setCreateForm((p) => ({ ...p, title: e.target.value }));
                                setCreateErrors((p) => ({ ...p, title: '' }));
                              }}
                            />
                            {createErrors.title && <span className="dwg-wizard-err">{createErrors.title}</span>}
                          </div>

                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">
                              Drawing Code<span className="dwg-wizard-req-star">*</span>
                            </label>
                            <input
                              className="dwg-input"
                              placeholder="e.g. CP_DWD_001"
                              value={createForm.drawingNumber}
                              onChange={(e) => {
                                setCreateForm((p) => ({ ...p, drawingNumber: e.target.value }));
                                setCreateErrors((p) => ({ ...p, drawingNumber: '' }));
                              }}
                            />
                            {createErrors.drawingNumber && (
                              <span className="dwg-wizard-err">{createErrors.drawingNumber}</span>
                            )}
                          </div>
                        </div>

                        {/* Row 3: Format & Discipline */}
                        <div className="dwg-wizard-grid-2">
                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">Format</label>
                            <Select
                              value={createForm.kind || 'SHEET'}
                              onChange={(e) => setCreateForm((p) => ({ ...p, kind: e.target.value }))}
                              options={[
                                { value: 'SHEET', label: '2D Sheet / Drawing' },
                                { value: 'MODEL_3D', label: '3D Model / Render' }
                              ]}
                            />
                          </div>

                          <div className="dwg-wizard-field-group">
                            <label className="dwg-wizard-label-top">Discipline</label>
                            <Select
                              value={createForm.discipline}
                              onChange={(e) => setCreateForm((p) => ({ ...p, discipline: e.target.value }))}
                              options={DISCIPLINES.map((disc) => ({ value: disc, label: disc }))}
                            />
                          </div>
                        </div>

                        {/* Description */}
                        <div className="dwg-wizard-field-group">
                          <label className="dwg-wizard-label-top">Description</label>
                          <textarea
                            className="dwg-textarea"
                            rows={2}
                            placeholder="Enter Drawing Description (optional)"
                            value={createForm.description}
                            onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
                          />
                        </div>
                      </>
                    )}

                    {/* Media * */}
                    <div className="dwg-wizard-field-group">
                      <label className="dwg-wizard-label-top">
                        Media File<span className="dwg-wizard-req-star">*</span>
                      </label>
                      <div className={`dwg-wizard-dropzone ${createErrors.primaryFile ? 'has-error' : ''} ${createPrimaryFile ? 'has-file' : ''}`}>
                        <input
                          type="file"
                          accept={createForm.kind === 'MODEL_3D' ? MODEL_3D_PRIMARY_ACCEPT : SHEET_PRIMARY_ACCEPT}
                          onChange={(e) => {
                            setCreatePrimaryFile(e.target.files?.[0] || null);
                            setCreateErrors((p) => ({ ...p, primaryFile: '' }));
                          }}
                        />
                        <div className="dwg-wizard-dropzone-icon">
                          {createPrimaryFile ? <FileCheck2 size={20} /> : <Upload size={20} />}
                        </div>
                        {createPrimaryFile ? (
                          <div className="dwg-wizard-dropzone-selected">
                            <span className="dwg-wizard-dropzone-filename">{createPrimaryFile.name}</span>
                            <span className="dwg-wizard-dropzone-hint">
                              {formatBytes(createPrimaryFile.size)} • Click or drop to replace
                            </span>
                          </div>
                        ) : (
                          <div className="dwg-wizard-dropzone-copy">
                            <div className="dwg-wizard-dropzone-title">
                              Drag &amp; drop your file here, or{' '}
                              <span className="dwg-wizard-dropzone-link">Choose File</span>
                            </div>
                            <div className="dwg-wizard-dropzone-hint">
                              {createForm.kind === 'MODEL_3D'
                                ? 'Supports 3D models & renders'
                                : 'Supports PDF, PNG, JPG, DWG sheets'}
                            </div>
                          </div>
                        )}
                      </div>
                      {createErrors.primaryFile && <span className="dwg-wizard-err">{createErrors.primaryFile}</span>}

                      <div className="dwg-wizard-sources-row">
                        <label className="dwg-wizard-sources-btn">
                          <Plus size={13} />
                          <span>Attach CAD / Source Files (optional, max 3)</span>
                          <input
                            type="file"
                            multiple
                            accept={DRAWING_SOURCES_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={(e) => setCreateSourceFiles(Array.from(e.target.files || []).slice(0, 3))}
                          />
                        </label>
                        {createSourceFiles.length > 0 && (
                          <span className="dwg-wizard-sources-count">
                            {createSourceFiles.length} attached
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="dwg-wizard-field-group">
                      <label className="dwg-wizard-label-top">Office Reviewer</label>
                      <Select
                        value={approvalMembers.officeReviewer}
                        onChange={(e) => setApprovalMembers((p) => ({ ...p, officeReviewer: e.target.value }))}
                        placeholder="Select Office Reviewer (Optional)"
                        options={[
                          { value: '', label: 'Select Office Reviewer (Optional)' },
                          ...studioMembers.map((m) => ({
                            value: m.name || m.email,
                            label: `${m.name || m.email}${m.designation ? ` (${m.designation})` : ''}`
                          }))
                        ]}
                      />
                    </div>

                    <div className="dwg-wizard-field-group">
                      <label className="dwg-wizard-label-top">Client Reviewer</label>
                      <input
                        className="dwg-input"
                        placeholder="Enter Client Reviewer Name (Optional)"
                        value={approvalMembers.clientReviewer}
                        onChange={(e) => setApprovalMembers((p) => ({ ...p, clientReviewer: e.target.value }))}
                      />
                    </div>

                    <div className="dwg-wizard-field-group">
                      <label className="dwg-wizard-label-top">Final Reviewer</label>
                      <Select
                        value={approvalMembers.finalReviewer}
                        onChange={(e) => setApprovalMembers((p) => ({ ...p, finalReviewer: e.target.value }))}
                        placeholder="Select Final Reviewer (Optional)"
                        options={[
                          { value: '', label: 'Select Final Reviewer (Optional)' },
                          ...studioMembers.map((m) => ({
                            value: m.name || m.email,
                            label: `${m.name || m.email}${m.designation ? ` (${m.designation})` : ''}`
                          }))
                        ]}
                      />
                    </div>

                    {creating && createProgress > 0 && (
                      <div style={{ fontSize: '12px', color: '#7B6F62', fontWeight: 600 }}>
                        Uploading drawing files... {createProgress}%
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Split Bottom Action Bar */}
              <div className="dwg-wizard-footer">
                <button
                  type="button"
                  className="dwg-wizard-btn-close"
                  disabled={creating}
                  onClick={() => {
                    if (createStep === 'members') setCreateStep('basic');
                    else setCreateOpen(false);
                  }}
                >
                  {createStep === 'members' ? 'Back' : 'Close'}
                </button>
                {createStep === 'basic' ? (
                  <button
                    type="button"
                    className="dwg-wizard-btn-next"
                    onClick={() => {
                      if (validateBasicStep()) setCreateStep('members');
                    }}
                  >
                    Select Approval Members
                  </button>
                ) : (
                  <button
                    type="button"
                    className="dwg-wizard-btn-next"
                    disabled={creating}
                    onClick={handleCreateDrawing}
                  >
                    {creating
                      ? 'Saving...'
                      : createMode === 'REVISION'
                        ? 'Upload Revision'
                        : mode === 'gfc'
                          ? 'Save GFC Dwg'
                          : 'Save Process Dwg'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DRAWING INSPECTOR & VERSION COMMAND MODAL */}
      <Modal
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title={
          selectedDrawing
            ? `${getDrawingNumber(selectedDrawing)} · ${selectedDrawing.title || 'Drawing Inspector'}`
            : 'Drawing Inspector'
        }
        size="xl"
      >
        {inspectorLoading && !selectedDrawing ? (
          <div className="dwg-empty-state">Loading drawing record...</div>
        ) : !selectedDrawing ? (
          <div className="dwg-empty-state">Drawing record unavailable.</div>
        ) : (
          <div>
            {/* Inspector Modal Tabs */}
            <div className="dwg-modal-tabs">
              {[
                { id: 'overview', label: 'Overview & Status', icon: FileText },
                { id: 'versions', label: `Versions (${versions.length})`, icon: Layers },
                { id: 'gfc-history', label: `GFC History (${gfcHistory.length})`, icon: ShieldCheck },
                { id: 'events', label: `Audit Timeline (${events.length})`, icon: History }
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`dwg-subtab-btn ${inspectorTab === t.id ? 'is-active' : ''}`}
                    onClick={() => setInspectorTab(t.id)}
                  >
                    <Icon size={14} /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & STATUS */}
            {inspectorTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="dwg-inspector-grid">
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Drawing Number</span>
                    <span className="dwg-field-value">{getDrawingNumber(selectedDrawing)}</span>
                  </div>
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Status</span>
                    <span className="dwg-field-value">{renderStatusBadge(selectedDrawing.status)}</span>
                  </div>
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Discipline</span>
                    <span className="dwg-field-value">{selectedDrawing.discipline || '—'}</span>
                  </div>
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Stage / Area</span>
                    <span className="dwg-field-value">
                      {[selectedDrawing.stage, selectedDrawing.area].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </div>
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Sheet Size / Scale</span>
                    <span className="dwg-field-value">
                      {[selectedDrawing.sheetSize, selectedDrawing.scale].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </div>
                  <div className="dwg-field-item">
                    <span className="dwg-field-label">Active GFC</span>
                    <span className="dwg-field-value">
                      {hasDrawingActiveGfc(selectedDrawing) ? (
                        <span className="dwg-gfc-pill">
                          Active ({getVersionLabel(selectedDrawing.activeGfcVersion || selectedDrawing.activeGfc)})
                        </span>
                      ) : (
                        'None'
                      )}
                    </span>
                  </div>
                </div>

                {/* Status Transitions */}
                <div className="dwg-upload-box">
                  <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>
                    Workflow Status Transition
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="dwg-input"
                      style={{ flex: 1, minWidth: '200px' }}
                      placeholder="Optional transition comment..."
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                    />
                    {DRAWING_STATUSES.map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={selectedDrawing.status === st ? 'primary' : 'secondary'}
                        onClick={() => handleStatusChange(getId(selectedDrawing), st)}
                      >
                        {STATUS_BADGE_MAP[st]?.label || st}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Metadata Editor */}
                {editingMeta ? (
                  <form onSubmit={handleSaveMeta} className="dwg-upload-box">
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>Edit Drawing Metadata</div>
                    <div className="dwg-form-grid">
                      <div className="dwg-input-group">
                        <label>Drawing Number</label>
                        <input
                          className="dwg-input"
                          value={metaForm.drawingNumber || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, drawingNumber: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Drawing Type / Kind</label>
                        <select
                          className="dwg-select"
                          value={metaForm.kind || 'SHEET'}
                          onChange={(e) => setMetaForm((p) => ({ ...p, kind: e.target.value }))}
                        >
                          <option value="SHEET">2D Sheet / Working Drawing</option>
                          <option value="MODEL_3D">3D Model / Render</option>
                        </select>
                      </div>
                      <div className="dwg-input-group">
                        <label>Title</label>
                        <input
                          className="dwg-input"
                          value={metaForm.title || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, title: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Discipline</label>
                        <input
                          className="dwg-input"
                          value={metaForm.discipline || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, discipline: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Stage</label>
                        <input
                          className="dwg-input"
                          value={metaForm.stage || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, stage: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Area / Floor</label>
                        <input
                          className="dwg-input"
                          value={metaForm.area || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, area: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Size & Scale</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            className="dwg-input"
                            placeholder="Size"
                            value={metaForm.sheetSize || ''}
                            onChange={(e) => setMetaForm((p) => ({ ...p, sheetSize: e.target.value }))}
                          />
                          <input
                            className="dwg-input"
                            placeholder="Scale"
                            value={metaForm.scale || ''}
                            onChange={(e) => setMetaForm((p) => ({ ...p, scale: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div className="dwg-input-group dwg-form-full">
                        <label>Description</label>
                        <textarea
                          className="dwg-textarea"
                          rows={2}
                          value={metaForm.description || ''}
                          onChange={(e) => setMetaForm((p) => ({ ...p, description: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setEditingMeta(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" variant="primary" disabled={savingMeta}>
                        {savingMeta ? 'Saving...' : 'Save Metadata'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '13px', color: '#4A4036' }}>
                      <strong>Notes:</strong> {selectedDrawing.description || 'No description added.'}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button size="sm" variant="secondary" icon={Edit} onClick={() => setEditingMeta(true)}>
                        Edit Metadata
                      </Button>
                      {hasDrawingActiveGfc(selectedDrawing) && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Ban}
                          onClick={() => setActionPrompt({ type: 'withdraw-gfc', title: 'Withdraw Active GFC Status' })}
                        >
                          Withdraw GFC
                        </Button>
                      )}
                      {selectedDrawing.deletedAt || selectedDrawing.isDeleted ? (
                        <Button size="sm" variant="primary" icon={RotateCcw} onClick={() => handleRestoreDrawing(selectedDrawing)}>
                          Restore Drawing
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" icon={Trash2} onClick={() => handleDeleteDrawing(selectedDrawing)}>
                          Move to Trash
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: VERSIONS & REVISION CONTROL (All 8 Version Endpoints + GFC + Acks) */}
            {inspectorTab === 'versions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {versions.length >= 2 && (
                      <>
                        <select
                          className="dwg-select"
                          style={{ width: 'auto', minWidth: '130px' }}
                          value={compareIds.v1}
                          onChange={(e) => setCompareIds((p) => ({ ...p, v1: e.target.value }))}
                        >
                          {versions.map((v) => (
                            <option key={getId(v)} value={getId(v)}>{getVersionLabel(v)}</option>
                          ))}
                        </select>
                        <span style={{ fontSize: '12px', color: '#7B6F62' }}>vs</span>
                        <select
                          className="dwg-select"
                          style={{ width: 'auto', minWidth: '130px' }}
                          value={compareIds.v2}
                          onChange={(e) => setCompareIds((p) => ({ ...p, v2: e.target.value }))}
                        >
                          {versions.map((v) => (
                            <option key={getId(v)} value={getId(v)}>{getVersionLabel(v)}</option>
                          ))}
                        </select>
                        <Button size="sm" variant="secondary" icon={GitCompare} onClick={handleCompareVersions} disabled={comparing}>
                          {comparing ? 'Comparing...' : 'Compare'}
                        </Button>
                      </>
                    )}
                  </div>

                  <Button size="sm" variant="primary" icon={Upload} onClick={() => setUploadVerOpen((v) => !v)}>
                    {uploadVerOpen ? 'Close Uploader' : 'Upload New Version'}
                  </Button>
                </div>

                {/* Upload New Version Inline Panel */}
                {uploadVerOpen && (
                  <form onSubmit={handleUploadVersion} className="dwg-upload-box">
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>
                      Upload Drawing Version (Main Sheet + Optional CAD/3D Source)
                    </div>
                    <div className="dwg-form-grid">
                      <div className="dwg-input-group">
                        <label>Version / Revision Label</label>
                        <input
                          className="dwg-input"
                          placeholder="Enter revision label"
                          value={verForm.versionLabel}
                          onChange={(e) => setVerForm((p) => ({ ...p, versionLabel: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Change Summary</label>
                        <input
                          className="dwg-input"
                          placeholder="Enter revision summary"
                          value={verForm.changeSummary}
                          onChange={(e) => setVerForm((p) => ({ ...p, changeSummary: e.target.value }))}
                        />
                      </div>
                      <div className="dwg-input-group">
                        <label>Main Sheet (PDF / Image) *</label>
                        <div className="dwg-rerev-file-group">
                          <label
                            className={`dwg-rerev-file-btn is-full ${verMainSheet ? 'is-selected' : ''}`}
                            title={verMainSheet ? verMainSheet.name : 'Choose primary sheet file'}
                          >
                            <Upload size={14} />
                            <span className="dwg-rerev-file-name">
                              {verMainSheet ? verMainSheet.name : 'Choose Main Sheet file...'}
                            </span>
                            <input
                              type="file"
                              hidden
                              onChange={(e) => {
                                const picked = e.target.files?.[0] || null;
                                setVerMainSheet(picked);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {verMainSheet && (
                            <button
                              type="button"
                              className="dwg-rerev-file-clear"
                              title="Remove primary file"
                              onClick={() => setVerMainSheet(null)}
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="dwg-input-group">
                        <label>Optional CAD / 3D Source Files (Max 3)</label>
                        <div className="dwg-rerev-file-group">
                          <label
                            className={`dwg-rerev-file-btn is-full ${verSourceFiles.length > 0 ? 'is-selected' : ''}`}
                            title={
                              verSourceFiles.length > 0
                                ? verSourceFiles.map((f) => f.name).join(', ')
                                : 'Choose source files (max 3)'
                            }
                          >
                            <Layers size={14} />
                            <span className="dwg-rerev-file-name">
                              {verSourceFiles.length > 0
                                ? `${verSourceFiles.length} file${verSourceFiles.length > 1 ? 's' : ''} (${verSourceFiles.map((f) => f.name).join(', ')})`
                                : 'Choose source files...'}
                            </span>
                            <input
                              type="file"
                              multiple
                              hidden
                              onChange={(e) => {
                                const picked = Array.from(e.target.files || []).slice(0, 3);
                                setVerSourceFiles(picked);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {verSourceFiles.length > 0 && (
                            <button
                              type="button"
                              className="dwg-rerev-file-clear"
                              title="Clear source files"
                              onClick={() => setVerSourceFiles([])}
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="dwg-input-group dwg-form-full">
                        <label>Version Notes</label>
                        <textarea
                          className="dwg-textarea"
                          rows={2}
                          placeholder="Revision notes or release comments..."
                          value={verForm.notes}
                          onChange={(e) => setVerForm((p) => ({ ...p, notes: e.target.value }))}
                        />
                      </div>
                    </div>
                    {uploadingVer && uploadProgress > 0 && (
                      <div style={{ fontSize: '12px', color: '#7B6F62' }}>Uploading files... {uploadProgress}%</div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setUploadVerOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" variant="primary" disabled={uploadingVer}>
                        {uploadingVer ? 'Uploading...' : 'Save Version'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Side-by-Side Comparison View */}
                {compareResult && (
                  <div className="dwg-compare-grid">
                    {['from', 'to', 'v1', 'v2', 'left', 'right'].filter((k) => compareResult[k]).length >= 2 ? (
                      ['from', 'to', 'v1', 'v2', 'left', 'right']
                        .filter((k) => compareResult[k])
                        .slice(0, 2)
                        .map((k, idx) => {
                          const side = compareResult[k];
                          return (
                            <div key={k} className="dwg-compare-col">
                              <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                                {idx === 0 ? 'Base Version:' : 'Compared Version:'} {getVersionLabel(side)}
                              </div>
                              <div style={{ fontSize: '12px', color: '#6B5F53' }}>
                                Status: <strong>{side.status || 'ACTIVE'}</strong> · Date: {formatDateTime(side.createdAt)}
                              </div>
                              <div style={{ fontSize: '12.5px', marginTop: '6px' }}>
                                {side.notes || side.changeSummary || 'No revision notes'}
                              </div>
                            </div>
                          );
                        })
                    ) : (
                      <div className="dwg-form-full" style={{ fontSize: '12.5px', color: '#4A4036' }}>
                        <strong>Version Comparison Result:</strong>
                        <pre style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
                          {JSON.stringify(compareResult, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Version List */}
                {versions.length === 0 ? (
                  <div className="dwg-empty-state">
                    No versions uploaded yet. Click &ldquo;Upload New Version&rdquo; above to add the first sheet.
                  </div>
                ) : (
                  <div className="dwg-version-list">
                    {versions.map((v, idx) => {
                      const vid = getId(v);
                      const isVoid = v.isVoid || v.status === 'VOID';
                      const isGfc = v.isGfc || v.isActiveGfc || v.gfcIssued;
                      return (
                        <div key={vid || idx} className={`dwg-version-card ${isGfc ? 'is-gfc' : ''} ${isVoid ? 'is-void' : ''}`}>
                          <div className="dwg-version-top">
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span className="dwg-code-tag">{getVersionLabel(v)}</span>
                                {idx === 0 && <Badge variant="success">Latest</Badge>}
                                {isGfc && <span className="dwg-gfc-pill"><ShieldCheck size={12} /> GFC</span>}
                                {isVoid && <Badge variant="danger">VOID</Badge>}
                                <span style={{ fontSize: '12px', color: '#7B6F62' }}>
                                  by {getUserDisplay(v.uploadedBy || v.createdBy)} · {formatDateTime(v.createdAt)}
                                </span>
                              </div>
                              <div style={{ fontSize: '13px', color: '#1E1A17', marginTop: '6px' }}>
                                {v.notes || v.changeSummary || 'No version notes recorded.'}
                              </div>
                              {v.mainFile?.name && (
                                <div style={{ fontSize: '12px', color: '#6B5F53', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span>
                                    Main Sheet: <strong>{v.mainFile.name}</strong>{' '}
                                    {v.mainFile.sizeBytes ? `(${formatBytes(v.mainFile.sizeBytes)})` : ''}
                                  </span>
                                  {getId(v.mainFile) && (
                                    <>
                                      <button type="button" className="dwg-chip" onClick={() => handlePreviewVersionFile(vid, v.mainFile)}>
                                        Preview
                                      </button>
                                      <button type="button" className="dwg-chip" onClick={() => handleDownloadVersionFile(vid, v.mainFile)}>
                                        Download
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="dwg-version-actions">
                              <Button size="sm" variant="secondary" icon={Eye} onClick={() => handleInspectVersion(v)}>
                                Details
                              </Button>
                              {!isVoid && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  icon={ShieldCheck}
                                  onClick={() =>
                                    setActionPrompt({
                                      type: 'issue-gfc',
                                      version: v,
                                      title: `Issue ${getVersionLabel(v)} as GFC`
                                    })
                                  }
                                >
                                  Issue GFC
                                </Button>
                              )}
                              <Dropdown
                                align="right"
                                trigger={
                                  <Button size="sm" variant="secondary" icon={MoreVertical}>
                                    Actions
                                  </Button>
                                }
                              >
                                <button
                                  type="button"
                                  className="dropdown-item"
                                  onClick={() => {
                                    setEditingVersion(v);
                                    setEditVerLabel(getVersionLabel(v));
                                    setEditVerNotes(v.notes || '');
                                  }}
                                >
                                  <Edit size={14} className="dropdown-item-icon" />
                                  <span>Edit Version Info</span>
                                </button>
                                {!isVoid && (
                                  <>
                                    <button
                                      type="button"
                                      className="dropdown-item"
                                      onClick={() =>
                                        setActionPrompt({
                                          type: 'request-approval',
                                          version: v,
                                          title: `Send ${getVersionLabel(v)} for Client Approval`
                                        })
                                      }
                                    >
                                      <Send size={14} className="dropdown-item-icon" />
                                      <span>Send for Client Approval</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="dropdown-item"
                                      onClick={() =>
                                        setActionPrompt({
                                          type: 'acknowledge',
                                          version: v,
                                          title: `Acknowledge GFC (${getVersionLabel(v)})`
                                        })
                                      }
                                    >
                                      <CheckCircle2 size={14} className="dropdown-item-icon" />
                                      <span>Acknowledge GFC</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="dropdown-item"
                                      onClick={() => handleViewVersionAcks(v)}
                                    >
                                      <History size={14} className="dropdown-item-icon" />
                                      <span>View Acknowledgements</span>
                                    </button>
                                    {idx > 0 && (
                                      <button
                                        type="button"
                                        className="dropdown-item"
                                        onClick={() => handleRestoreVersion(v)}
                                      >
                                        <RotateCcw size={14} className="dropdown-item-icon" />
                                        <span>Promote as Latest</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="dropdown-item"
                                      onClick={() =>
                                        setActionPrompt({
                                          type: 'void-version',
                                          version: v,
                                          title: `Mark ${getVersionLabel(v)} as VOID`
                                        })
                                      }
                                    >
                                      <Ban size={14} className="dropdown-item-icon" />
                                      <span>Mark Version Void</span>
                                    </button>
                                  </>
                                )}
                              </Dropdown>
                            </div>
                          </div>

                          {/* Inline Version Detail Drawer */}
                          {activeVersionDetail && getId(activeVersionDetail) === vid && (
                            <div className="dwg-upload-box" style={{ background: '#FAF8F5' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <strong style={{ fontSize: '12.5px' }}>Version Details — {getVersionLabel(activeVersionDetail)}</strong>
                                <button
                                  type="button"
                                  className="dwg-chip"
                                  onClick={() => setActiveVersionDetail(null)}
                                >
                                  Close
                                </button>
                              </div>
                              <div style={{ fontSize: '12.5px', color: '#4A4036' }}>
                                Checksum / Hash: {activeVersionDetail.checksum || activeVersionDetail.sha256 || '—'} ·{' '}
                                Files attached: {(activeVersionDetail.files?.length || (activeVersionDetail.mainFile ? 1 : 0)) + (activeVersionDetail.sourceFiles?.length || 0)}
                              </div>
                              {Array.isArray(activeVersionDetail.sourceFiles) && activeVersionDetail.sourceFiles.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>CAD/3D Source Files:</div>
                                  {activeVersionDetail.sourceFiles.map((f, fIdx) => (
                                    <div key={getId(f) || fIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#6B5F53' }}>
                                      <span>{f.name || f.filename}</span>
                                      {getId(f) && (
                                        <span style={{ display: 'inline-flex', gap: '6px' }}>
                                          <button type="button" className="dwg-chip" onClick={() => handlePreviewVersionFile(vid, f)}>
                                            Preview
                                          </button>
                                          <button type="button" className="dwg-chip" onClick={() => handleDownloadVersionFile(vid, f)}>
                                            Download
                                          </button>
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {Array.isArray(activeVersionDetail.files) && activeVersionDetail.files.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>Attached Version Files:</div>
                                  {activeVersionDetail.files.map((f, fIdx) => (
                                    <div key={getId(f) || fIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#6B5F53' }}>
                                      <span>{f.name || f.filename}</span>
                                      {getId(f) && (
                                        <span style={{ display: 'inline-flex', gap: '6px' }}>
                                          <button type="button" className="dwg-chip" onClick={() => handlePreviewVersionFile(vid, f)}>
                                            Preview
                                          </button>
                                          <button type="button" className="dwg-chip" onClick={() => handleDownloadVersionFile(vid, f)}>
                                            Download
                                          </button>
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Inline Version Notes Editor */}
                          {editingVersion && getId(editingVersion) === vid && (
                            <form onSubmit={handleSaveVersionEdit} className="dwg-upload-box">
                              <div className="dwg-form-grid">
                                <div className="dwg-input-group">
                                  <label>Version Label</label>
                                  <input
                                    className="dwg-input"
                                    value={editVerLabel}
                                    onChange={(e) => setEditVerLabel(e.target.value)}
                                  />
                                </div>
                                <div className="dwg-input-group">
                                  <label>Notes</label>
                                  <input
                                    className="dwg-input"
                                    value={editVerNotes}
                                    onChange={(e) => setEditVerNotes(e.target.value)}
                                  />
                                </div>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                <Button type="button" size="sm" variant="secondary" onClick={() => setEditingVersion(null)}>
                                  Cancel
                                </Button>
                                <Button type="submit" size="sm" variant="primary">
                                  Save Version
                                </Button>
                              </div>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: GFC HISTORY */}
            {inspectorTab === 'gfc-history' && (
              gfcHistory.length === 0 ? (
                <div className="dwg-empty-state">No GFC issuances or superseding revisions recorded for this drawing yet.</div>
              ) : (
                <div className="dwg-timeline">
                  {gfcHistory.map((item, idx) => (
                    <div key={getId(item) || idx} className="dwg-timeline-event">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>
                          {item.action || item.status || 'GFC Issued'} · {item.versionLabel || getVersionLabel(item.version)}
                        </strong>
                        <span style={{ fontSize: '12px', color: '#7B6F62' }}>{formatDateTime(item.issuedAt || item.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4A4036', marginTop: '4px' }}>
                        {item.transmittalNumber ? `Transmittal: ${item.transmittalNumber} · ` : ''}
                        By {getUserDisplay(item.issuedBy || item.actor)}
                      </div>
                      {(item.notes || item.reason) && (
                        <div style={{ fontSize: '12px', color: '#6B5F53', marginTop: '4px' }}>
                          {item.notes || item.reason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}

            {/* TAB 4: AUDIT EVENTS TIMELINE */}
            {inspectorTab === 'events' && (
              events.length === 0 ? (
                <div className="dwg-empty-state">No audit timeline events recorded yet.</div>
              ) : (
                <div className="dwg-timeline">
                  {events.map((ev, idx) => (
                    <div key={getId(ev) || idx} className="dwg-timeline-event">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>{String(ev.eventType || ev.type || ev.action || 'EVENT').replace(/_/g, ' ')}</strong>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#7B6F62', whiteSpace: 'nowrap', flexShrink: 0 }}>
                          <Clock size={12} style={{ flexShrink: 0 }} />
                          <span>{formatDateTime(ev.createdAt || ev.timestamp)}</span>
                        </span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4A4036', marginTop: '4px' }}>
                        Actor: {getUserDisplay(ev.actor || ev.user || ev.performedBy)}
                      </div>
                      {(ev.message || ev.note || ev.summary) && (
                        <div style={{ fontSize: '12px', color: '#6B5F53', marginTop: '4px' }}>
                          {ev.message || ev.note || ev.summary}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}
      </Modal>

      {/* ACKNOWLEDGEMENTS MODAL */}
      <Modal
        isOpen={versionAcksModal.open}
        onClose={() => setVersionAcksModal({ open: false, version: null, acks: [], loading: false })}
        title={`Digital Acknowledgements · ${getVersionLabel(versionAcksModal.version)}`}
        size="md"
      >
        {versionAcksModal.loading ? (
          <div className="dwg-empty-state">Loading acknowledgements...</div>
        ) : versionAcksModal.acks.length === 0 ? (
          <div className="dwg-empty-state">No digital acknowledgements recorded on this version yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {versionAcksModal.acks.map((ack, idx) => (
              <div key={getId(ack) || idx} className="dwg-timeline-event">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <strong>{getUserDisplay(ack.user || ack.acknowledgedBy || ack.actor)}</strong>
                  <span style={{ fontSize: '12px', color: '#7B6F62' }}>
                    {formatDateTime(ack.acknowledgedAt || ack.createdAt)}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#4A4036', marginTop: '3px' }}>
                  {ack.role ? `Role: ${ack.role} · ` : ''}
                  {ack.notes || 'Confirmed receipt of GFC drawing'}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* ACTION PROMPT MODAL (Issue GFC, Withdraw GFC, Void, Acknowledge, Request Approval) */}
      <Modal
        isOpen={Boolean(actionPrompt)}
        onClose={() => !submittingAction && setActionPrompt(null)}
        title={actionPrompt?.title || 'Confirm Drawing Action'}
        maxWidth="540px"
      >
        <form onSubmit={handleSubmitActionPrompt} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {(actionPrompt?.type === 'issue-gfc' || actionPrompt?.type === 'acknowledge' || actionPrompt?.type === 'request-approval') && (
            <div className="dwg-input-group">
              <label>
                {actionPrompt.type === 'issue-gfc'
                  ? 'Issued To / Contractor'
                  : actionPrompt.type === 'acknowledge'
                    ? 'Acknowledging Role'
                    : 'Approval Request Title'}
              </label>
              <input
                className="dwg-input"
                placeholder={
                  actionPrompt.type === 'issue-gfc'
                    ? 'e.g. Site Execution Team / ABC Contractors'
                    : actionPrompt.type === 'acknowledge'
                      ? 'e.g. Site Engineer'
                      : 'Approval package title'
                }
                value={actionExtra}
                onChange={(e) => setActionExtra(e.target.value)}
              />
            </div>
          )}

          <div className="dwg-input-group">
            <label>
              {actionPrompt?.type === 'withdraw-gfc' || actionPrompt?.type === 'void-version'
                ? 'Reason *'
                : 'Notes / Transmittal Message'}
            </label>
            <textarea
              className="dwg-textarea"
              rows={3}
              required={actionPrompt?.type === 'withdraw-gfc' || actionPrompt?.type === 'void-version'}
              placeholder="Enter details for the drawing audit trail..."
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setActionPrompt(null)} disabled={submittingAction}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submittingAction}>
              {submittingAction ? 'Submitting...' : 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* FULL-SCREEN ARCHEZY DARK DRAWING LIGHTBOX VIEWER (Real Backend APIs Only) */}
      {lightbox.open && (() => {
        const d = lightbox.drawing;
        const drawingId = getId(d);
        const activeItem = lightbox.files[lightbox.activeIndex] || null;
        const activeEntry = activeItem ? (lightbox.previewCache[activeItem.key] || {}) : {};
        const parsedMeta = d ? parseDrawingDisplayMeta(d) : null;
        const latestVer = lightbox.versions[0] || d?.latestVersion || null;
        const targetVerId = activeItem?.versionId || getId(latestVer);
        const extColorMap = {
          pdf: '#B5483A',
          doc: '#195280',
          docx: '#195280',
          xls: '#145E36',
          xlsx: '#145E36',
          csv: '#145E36',
          dwg: '#7B6F62',
          dxf: '#7B6F62',
          zip: '#8C3710',
          skp: '#B08D57',
          rvt: '#B08D57',
          glb: '#B08D57',
          gltf: '#B08D57'
        };

        return (
          <div className="dwg-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Drawing File Viewer">
            {/* TOP ACTION BAR */}
            <div className="dwg-lightbox-topbar">
              <div className="dwg-lightbox-left">
                <span className="dwg-lightbox-filename" title={activeItem?.name || d?.title}>
                  {activeItem?.name || `${getDrawingNumber(d)} — ${d?.title || 'Drawing'}`}
                </span>
                <button
                  type="button"
                  className="dwg-lightbox-details-btn"
                  onClick={() => setLightbox((prev) => ({ ...prev, showDetails: !prev.showDetails }))}
                >
                  {lightbox.showDetails ? 'Hide Details' : 'Show Details'}
                </button>
              </div>

              <div className="dwg-lightbox-actions">
                <button
                  type="button"
                  className={`dwg-lightbox-action-btn ${lightbox.showReviewBar ? 'is-active' : ''}`}
                  onClick={() => setLightbox((prev) => ({ ...prev, showReviewBar: !prev.showReviewBar, showReRevision: false }))}
                >
                  Review
                </button>
                <button
                  type="button"
                  className="dwg-lightbox-action-btn"
                  onClick={() => {
                    if (activeItem?.versionId && activeItem?.fileId) {
                      drawingService.downloadVersionFile(drawingId, activeItem.versionId, activeItem.fileId, activeItem.name);
                    } else if (d) {
                      handleDownloadLatestSheet(d);
                    }
                  }}
                >
                  Download
                </button>
                <button
                  type="button"
                  className="dwg-lightbox-action-btn"
                  onClick={async () => {
                    const shareUrl = `${window.location.origin}${window.location.pathname}?drawing=${encodeURIComponent(getDrawingNumber(d))}`;
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      showToast('Drawing URL copied to clipboard.');
                    } catch {
                      showToast(shareUrl, 'info');
                    }
                  }}
                >
                  Copy File URL
                </button>
                <button
                  type="button"
                  className={`dwg-lightbox-action-btn ${lightbox.showReRevision ? 'is-active' : ''}`}
                  onClick={() => {
                    setVerForm({ versionLabel: '', notes: '', changeSummary: '' });
                    setVerMainSheet(null);
                    setVerSourceFiles([]);
                    setLightbox((prev) => ({ ...prev, showReRevision: !prev.showReRevision, showReviewBar: false }));
                  }}
                >
                  Re-Revision
                </button>
                <button
                  type="button"
                  className="dwg-lightbox-action-btn"
                  disabled={!targetVerId}
                  onClick={() => {
                    const targetVerObj = activeItem?.versionObj || latestVer;
                    if (!targetVerObj) return;
                    setSelectedDrawing(d);
                    setActionNote('');
                    setActionExtra('');
                    setActionPrompt({
                      type: 'issue-gfc',
                      version: targetVerObj,
                      title: `Transfer to Release (Issue GFC) — ${getDrawingNumber(d)} (${getVersionLabel(targetVerObj)})`
                    });
                  }}
                >
                  Transfer To Release
                </button>
                <button
                  type="button"
                  className="dwg-lightbox-close"
                  onClick={closePreviewModal}
                  aria-label="Close Viewer"
                  title="Close Viewer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* OPTIONAL REVIEW BAR (Real APIs: PATCH /drawings/:id, PUT /drawings/:id/status, POST /versions/:vid/request-approval) */}
            {lightbox.showReviewBar && parsedMeta && (
              <div className="dwg-lightbox-review-strip">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '12px' }}>
                  {[
                    { key: 'office', label: 'Office Review' },
                    { key: 'client', label: 'Client Review' },
                    { key: 'final', label: 'Final Review' }
                  ].map((stItem) => {
                    const stVal = parsedMeta.reviewMeta?.[stItem.key]?.status || '--';
                    const norm = String(stVal).toLowerCase();
                    const pillStyle = norm.includes('approv')
                      ? { background: '#ECFDF5', color: '#1F6B41', borderColor: '#A7F3D0' }
                      : norm.includes('pend')
                        ? { background: '#FFF7ED', color: '#9A5B13', borderColor: '#FED7AA' }
                        : norm.includes('rej') || norm.includes('rev')
                          ? { background: '#FEF2F2', color: '#B42318', borderColor: '#FECACA' }
                          : { background: '#FAF8F5', color: '#6E6459', borderColor: '#E5DFD5' };
                    return (
                      <div
                        key={stItem.key}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '4px 6px 4px 10px',
                          background: '#FFFFFF',
                          border: '1px solid #EAE3D9',
                          borderRadius: '9px'
                        }}
                      >
                        <span style={{ color: '#5A524A', fontWeight: 600, fontSize: '11.5px' }}>{stItem.label}</span>
                        <button
                          type="button"
                          className="dwg-lightbox-action-btn"
                          title="Click to cycle review status"
                          style={{
                            ...pillStyle,
                            padding: '2px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                            borderRadius: '6px',
                            borderWidth: '1px',
                            borderStyle: 'solid'
                          }}
                          disabled={savingReviewId === drawingId}
                          onClick={async () => {
                            await handleCycleProcessReview(d, stItem.key);
                            const fresh = await drawingService.getDrawingById(drawingId).catch(() => null);
                            if (fresh) setLightbox((prev) => ({ ...prev, drawing: fresh }));
                          }}
                        >
                          {stVal === '--' ? 'Not Set' : stVal}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {targetVerId && (
                  <button
                    type="button"
                    className="dwg-lightbox-action-btn is-active"
                    onClick={() => {
                      const targetVerObj = activeItem?.versionObj || latestVer;
                      setSelectedDrawing(d);
                      setActionNote('');
                      setActionExtra(`${getDrawingNumber(d)} — ${d?.title || 'Drawing Approval'}`);
                      setActionPrompt({
                        type: 'request-approval',
                        version: targetVerObj,
                        title: `Request Client Approval (${getVersionLabel(targetVerObj)})`
                      });
                    }}
                  >
                    Send Client Approval Request
                  </button>
                )}
              </div>
            )}

            {/* OPTIONAL INLINE RE-REVISION UPLOAD BAR (Real API: POST /drawings/:id/versions) */}
            {lightbox.showReRevision && (
              <form
                className="dwg-lightbox-review-strip dwg-lightbox-rerev-strip"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!verMainSheet && verSourceFiles.length === 0) {
                    showToast('Select a main sheet or supporting file for the new revision.', 'error');
                    return;
                  }
                  setUploadingVer(true);
                  try {
                    await drawingService.uploadDrawingVersion(drawingId, {
                      versionLabel: verForm.versionLabel.trim() || undefined,
                      changeSummary: verForm.changeSummary.trim() || undefined,
                      notes: verForm.notes.trim() || undefined,
                      mainSheet: verMainSheet ? [verMainSheet] : [],
                      sourceFiles: verSourceFiles
                    });
                    showToast('New revision uploaded.');
                    setVerForm({ versionLabel: '', notes: '', changeSummary: '' });
                    setVerMainSheet(null);
                    setVerSourceFiles([]);
                    setLightbox((prev) => ({ ...prev, showReRevision: false }));
                    loadData();
                    openDrawingLightbox(drawingId);
                  } catch (err) {
                    showToast(extractErrorMessage(err, 'Failed to upload revision'), 'error');
                  } finally {
                    setUploadingVer(false);
                  }
                }}
              >
                <div className="dwg-rerev-fields">
                  <input
                    type="text"
                    className="dwg-rerev-input"
                    placeholder="Enter revision label"
                    value={verForm.versionLabel}
                    onChange={(e) => setVerForm((p) => ({ ...p, versionLabel: e.target.value }))}
                  />
                  <input
                    type="text"
                    className="dwg-rerev-input is-notes"
                    placeholder="Revision notes..."
                    value={verForm.notes}
                    onChange={(e) => setVerForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                  <div className="dwg-rerev-file-group">
                    <label
                      className={`dwg-rerev-file-btn ${verMainSheet ? 'is-selected' : ''}`}
                      title={verMainSheet ? verMainSheet.name : 'Choose primary sheet file'}
                    >
                      <Upload size={13} />
                      <span className="dwg-rerev-file-role">Primary:</span>
                      <span className="dwg-rerev-file-name">
                        {verMainSheet ? verMainSheet.name : 'Choose file'}
                      </span>
                      <input
                        type="file"
                        hidden
                        onChange={(e) => {
                          const picked = e.target.files?.[0] || null;
                          setVerMainSheet(picked);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {verMainSheet && (
                      <button
                        type="button"
                        className="dwg-rerev-file-clear"
                        title="Remove primary file"
                        onClick={() => setVerMainSheet(null)}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <div className="dwg-rerev-file-group">
                    <label
                      className={`dwg-rerev-file-btn ${verSourceFiles.length > 0 ? 'is-selected' : ''}`}
                      title={
                        verSourceFiles.length > 0
                          ? verSourceFiles.map((f) => f.name).join(', ')
                          : 'Choose supporting source files (max 3)'
                      }
                    >
                      <Layers size={13} />
                      <span className="dwg-rerev-file-role">Sources:</span>
                      <span className="dwg-rerev-file-name">
                        {verSourceFiles.length > 0
                          ? `${verSourceFiles.length} file${verSourceFiles.length > 1 ? 's' : ''} selected`
                          : 'Choose files'}
                      </span>
                      <input
                        type="file"
                        multiple
                        hidden
                        onChange={(e) => {
                          const picked = Array.from(e.target.files || []).slice(0, 3);
                          setVerSourceFiles(picked);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {verSourceFiles.length > 0 && (
                      <button
                        type="button"
                        className="dwg-rerev-file-clear"
                        title="Clear source files"
                        onClick={() => setVerSourceFiles([])}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="dwg-rerev-actions">
                  <button
                    type="button"
                    className="dwg-lightbox-action-btn"
                    onClick={() => setLightbox((prev) => ({ ...prev, showReRevision: false }))}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="dwg-lightbox-action-btn is-active"
                    disabled={uploadingVer}
                  >
                    <Upload size={13} />
                    {uploadingVer ? 'Uploading...' : 'Upload Revision'}
                  </button>
                </div>
              </form>
            )}

            {/* THUMBNAIL STRIP */}
            {lightbox.files.length > 0 && (
              <div className="dwg-lightbox-thumbs-bar">
                {lightbox.files.map((item, idx) => {
                  const cached = lightbox.previewCache[item.key];
                  const ext = getFileExtension(item);
                  const isImg = String(cached?.mimeType || item.mimeType || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
                  const isSelected = idx === lightbox.activeIndex;
                  const isChecked = lightbox.checkedIds.includes(item.key);
                  const badgeBg = extColorMap[ext] || '#52525B';
                  const shortTag = ext === 'docx' || ext === 'doc' ? 'W' : ext === 'xlsx' || ext === 'xls' ? 'X' : (ext ? ext.toUpperCase().slice(0, 4) : 'FILE');

                  return (
                    <div
                      key={item.key}
                      className={`dwg-lightbox-thumb-card ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setLightbox((prev) => ({ ...prev, activeIndex: idx }))}
                      title={`${item.name} (${item.versionLabel} · ${item.role})`}
                    >
                      <button
                        type="button"
                        className="dwg-lightbox-thumb-check"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightbox((prev) => ({
                            ...prev,
                            checkedIds: isChecked
                              ? prev.checkedIds.filter((k) => k !== item.key)
                              : [...prev.checkedIds, item.key]
                          }));
                        }}
                        aria-label={`Select ${item.name}`}
                      >
                        {isChecked && <CheckCircle2 size={12} color="#7B6F62" />}
                      </button>

                      {isImg && cached?.url ? (
                        <img src={cached.url} alt={item.name} className="dwg-lightbox-thumb-img" />
                      ) : (
                        <div className="dwg-lightbox-thumb-ext" style={{ background: badgeBg }}>
                          {shortTag}
                        </div>
                      )}

                      <div className="dwg-lightbox-thumb-label">
                        {item.versionLabel} · {item.name}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* CENTRAL PREVIEW STAGE + PREV/NEXT + OPTIONAL DETAILS DRAWER */}
            <div className="dwg-lightbox-stage-wrap">
              <button
                type="button"
                className="dwg-lightbox-nav-btn is-prev"
                disabled={lightbox.activeIndex <= 0}
                onClick={() => setLightbox((prev) => ({ ...prev, activeIndex: Math.max(0, prev.activeIndex - 1) }))}
                aria-label="Previous file"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="dwg-lightbox-canvas">
                {lightbox.loading || activeEntry.loading ? (
                  <div style={{ color: '#52525B', fontSize: '18px', fontWeight: 500 }}>Loading...</div>
                ) : lightbox.files.length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#4A4036', padding: '24px' }}>
                    <FileText size={36} color="#7B6F62" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontSize: '15px', fontWeight: 700, color: '#1E1A17' }}>No files uploaded for this drawing yet</div>
                    <div style={{ fontSize: '13px', color: '#7B6F62', margin: '6px 0 14px' }}>
                      Click &ldquo;Re-Revision&rdquo; in the top bar to attach the primary sheet or CAD source files.
                    </div>
                  </div>
                ) : activeEntry.url ? (
                  String(activeEntry.mimeType || activeItem?.mimeType || '').startsWith('image/') ? (
                    <img
                      src={activeEntry.url}
                      alt={activeItem?.name}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <iframe
                      title={activeItem?.name || 'Drawing Preview'}
                      src={activeEntry.url}
                      style={{ width: '100%', height: '100%', border: 'none', background: '#FFFFFF' }}
                    />
                  )
                ) : (
                  <div style={{ textAlign: 'center', color: '#4A4036', padding: '24px' }}>
                    <FileText size={40} color="#7B6F62" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontSize: '15px', fontWeight: 700, color: '#1E1A17' }}>{activeItem?.name}</div>
                    <div style={{ fontSize: '12.5px', color: '#7B6F62', margin: '6px 0 14px' }}>
                      Inline browser preview is not supported for this format
                      {activeItem?.sizeBytes ? ` (${formatBytes(activeItem.sizeBytes)})` : ''}.
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={Download}
                      onClick={() =>
                        drawingService.downloadVersionFile(drawingId, activeItem.versionId, activeItem.fileId, activeItem.name)
                      }
                    >
                      Download {activeItem?.name}
                    </Button>
                  </div>
                )}
              </div>

              {lightbox.showDetails && d && (
                <aside className="dwg-lightbox-drawer">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #EDE7DE', paddingBottom: '8px' }}>
                    <strong style={{ fontSize: '13.5px', color: '#1E1A17' }}>Drawing Details</strong>
                    <button
                      type="button"
                      className="dwg-lightbox-details-btn"
                      onClick={() => {
                        closePreviewModal();
                        openInspector(d, 'overview');
                      }}
                    >
                      Full Inspector
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px', color: '#3D352E' }}>
                    <div><span style={{ color: '#7B6F62' }}>Code:</span> <strong>{getDrawingNumber(d)}</strong></div>
                    <div><span style={{ color: '#7B6F62' }}>Title:</span> <strong>{d.title || '—'}</strong></div>
                    <div><span style={{ color: '#7B6F62' }}>Kind:</span> {d.kind || 'SHEET'}</div>
                    <div><span style={{ color: '#7B6F62' }}>Area:</span> {parsedMeta?.area || d.area || '—'}</div>
                    <div><span style={{ color: '#7B6F62' }}>Stage:</span> {parsedMeta?.stage || parsedMeta?.discipline || '—'}</div>
                    <div><span style={{ color: '#7B6F62' }}>Size / Scale:</span> {[d.sheetSize, d.scale].filter(Boolean).join(' · ') || '—'}</div>
                    <div><span style={{ color: '#7B6F62' }}>Status:</span> {d.status || 'WIP'}</div>
                    <div><span style={{ color: '#7B6F62' }}>Active Version:</span> {activeItem?.versionLabel || getVersionLabel(latestVer)}</div>
                    <div><span style={{ color: '#7B6F62' }}>Updated:</span> {formatDateTime(d.updatedAt || d.createdAt)}</div>
                    <div><span style={{ color: '#7B6F62' }}>Description:</span> {parsedMeta?.cleanDescription || '—'}</div>
                  </div>
                </aside>
              )}

              <button
                type="button"
                className="dwg-lightbox-nav-btn is-next"
                disabled={lightbox.activeIndex >= lightbox.files.length - 1}
                onClick={() => setLightbox((prev) => ({ ...prev, activeIndex: Math.min(lightbox.files.length - 1, prev.activeIndex + 1) }))}
                aria-label="Next file"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        );
      })()}

      {/* PROCESS DWG REVIEW REMARK MODAL */}
      <Modal
        isOpen={Boolean(commentPrompt)}
        onClose={() => setCommentPrompt(null)}
        title={`${commentPrompt?.stageKey === 'client' ? 'Client Review' : 'Office Review'} Remark — ${commentPrompt?.drawing ? getDrawingNumber(commentPrompt.drawing) : ''}`}
        size="sm"
      >
        <form onSubmit={handleSaveReviewComment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="dwg-input-group">
            <label>Remark / Comment</label>
            <textarea
              className="dwg-textarea"
              rows={3}
              placeholder="Write approval note or revision feedback..."
              value={commentPrompt?.text || ''}
              onChange={(e) => setCommentPrompt((p) => (p ? { ...p, text: e.target.value } : p))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setCommentPrompt(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={Boolean(savingReviewId)}>
              Save Remark
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default DrawingsWorkbench;
