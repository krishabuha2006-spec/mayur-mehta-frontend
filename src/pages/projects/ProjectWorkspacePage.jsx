import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  Edit,
  Folder,
  FileText,
  Upload,
  Download,
  Eye,
  Trash2,
  Send,
  CheckCircle2,
  Clock,
  Users,
  Building2,
  MapPin,
  Share2,
  Sparkles,
  RefreshCw,
  Layers,
  Search,
  RotateCcw,
  ArrowRight,
  ExternalLink,
  FileCheck2,
  FolderOpen
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import { driveService } from '../../services/driveService';
import { chatService } from '../../services/chatService';
import { libraryService } from '../../services/libraryService';
import { directoryService } from '../../services/directoryService';
import { timeService } from '../../services/timeService';
import { drawingService } from '../../services/drawingService';
import { rfqService } from '../../services/rfqService';
import { approvalService } from '../../services/approvalService';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Drawer } from '../../components/common/Drawer/Drawer';
import { Modal } from '../../components/common/Modal/Modal';
import { Select } from '../../components/common/Select/Select';
import { TaskModal } from '../../components/tasks/TaskModal/TaskModal';
import { ProjectModal } from '../../components/projects/ProjectModal/ProjectModal';
import { Toast } from '../../components/common/Toast/Toast';
import { LoadingScreen } from '../../components/common/LoadingScreen/LoadingScreen';
import { DrawingsWorkbench } from '../drawings/DrawingsWorkbench';
import { ProcurementWorkbench } from '../procurement/ProcurementWorkbench';
import { extractErrorMessage } from '../../utils/errorHandler';
import { normalizeFileForUpload } from '../../utils/fileSignature';
import { formatBytes } from '../../utils/formatBytes';
import { ROUTES } from '../../constants/routes';
import './ProjectWorkspacePage.css';

const WORKSPACE_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'task', label: 'Task' },
  { id: 'process_dwg', label: 'Process Dwg.', folderHint: 'process' },
  { id: 'gfc_dwg', label: 'GFC Dwg.', folderHint: 'gfc' },
  { id: 'aom_mom', label: 'AOM/MOM', folderHint: 'mom' },
  { id: 'site', label: 'Site', folderHint: 'site' },
  { id: 'quotations', label: 'Quotations', folderHint: 'quotation' },
  { id: 'materials', label: 'Materials', folderHint: 'material' },
  { id: 'references', label: 'References', folderHint: 'reference' },
  { id: '3d', label: '3D', folderHint: '3d' },
  { id: 'chat', label: 'Chat' },
  { id: 'directory', label: 'Directory' }
];

const REVIEW_ROWS = [
  { key: 'process', tabId: 'process_dwg', label: 'Process Drawing', keywords: ['process', 'drawing', 'dwg'] },
  { key: 'references', tabId: 'references', label: 'References', keywords: ['reference', 'ref'] },
  { key: '3d', tabId: '3d', label: '3D', keywords: ['3d', 'render', 'model'] },
  { key: 'quotation', tabId: 'quotations', label: 'Quotation', keywords: ['quotation', 'boq', 'quote'] },
  { key: 'materials', tabId: 'materials', label: 'Materials', keywords: ['material', 'finish', 'sample'] }
];

const REG_META_MARKER = '__REG_META__:';

const toLocalYmd = (input) => {
  if (!input) return '';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const isTaskUnassigned = (t) => {
  if (Array.isArray(t?.assignees) && t.assignees.length > 0) return false;
  if (t?.assigneeId || t?.assignee?.id || t?.assignee?._id || t?.assigneeName) return false;
  return true;
};

const formatTaskAssignees = (t, membersList = []) => {
  if (Array.isArray(t?.assignees) && t.assignees.length > 0) {
    const names = t.assignees
      .map((a) => {
        if (!a) return '';
        if (typeof a === 'object') {
          return a.name || [a.firstName, a.lastName].filter(Boolean).join(' ') || a.email || '';
        }
        const matched = membersList.find((m) => (m.userId?._id || m.userId?.id || m.userId || m._id || m.id) === a);
        const u = matched?.userId || matched?.user || matched;
        return u?.name || [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.email || '';
      })
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }
  return t?.assignee?.name || t?.assigneeName || 'Unassigned';
};

const parseRegisterFromTask = (t) => {
  const tags = Array.isArray(t?.tags) ? t.tags.map((tg) => String(tg).trim().toLowerCase()) : [];
  if (!tags.includes('register')) return null;

  const rawDesc = String(t?.description || '');
  const markerIdx = rawDesc.indexOf(REG_META_MARKER);
  let plainNote = rawDesc;
  let meta = {};
  if (markerIdx >= 0) {
    plainNote = rawDesc.slice(0, markerIdx).trim();
    try {
      meta = JSON.parse(rawDesc.slice(markerIdx + REG_META_MARKER.length).trim()) || {};
    } catch {
      meta = {};
    }
  }

  const tabTag = tags.find((tg) => tg.startsWith('tab_'));
  const tab = meta.tab || (tabTag ? tabTag.slice(4) : 'process_dwg');
  const revVal = meta.rev ?? '0';

  return {
    id: t._id || t.id,
    _taskId: t._id || t.id,
    tab,
    code: meta.code || '',
    rev: String(revVal),
    area: meta.area || 'Ground Floor',
    stage: meta.stage || '',
    title: t.title || meta.code || 'Untitled',
    description: plainNote,
    kind: meta.kind || 'MOM',
    linked: meta.linked || '',
    place: meta.place || 'Office',
    date: meta.date || (t.dueDate ? toLocalYmd(t.dueDate) : toLocalYmd(t.createdAt)) || '',
    officeReview: meta.officeReview || 'Pending',
    clientReview: meta.clientReview || 'Pending',
    finalReview: meta.finalReview || 'Pending',
    workStatus: meta.workStatus || 'Started',
    qcStatus: meta.qcStatus || 'Pending',
    status: meta.status || (t.status === 'DONE' ? 'Approved' : 'Not Approved'),
    remarks: meta.remarks || plainNote,
    taskStatus: t.status || 'IN_PROGRESS',
    updatedAt: t.updatedAt ? new Date(t.updatedAt).toLocaleDateString('en-IN') : ''
  };
};

const computeRegisterTaskStatus = (entry) => {
  if (entry.tab === 'aom_mom' || entry.tab === 'quotations') {
    return entry.status === 'Approved' ? 'DONE' : 'IN_REVIEW';
  }
  if (entry.tab === 'gfc_dwg') {
    if (entry.qcStatus === 'Completed' && entry.workStatus === 'Completed') return 'DONE';
    if (entry.qcStatus === 'Pending' || entry.qcStatus === 'Query' || entry.workStatus === 'Pending') return 'IN_REVIEW';
    return 'IN_PROGRESS';
  }
  if (entry.finalReview === 'Approved') return 'DONE';
  if (
    [entry.officeReview, entry.clientReview, entry.finalReview].some(
      (v) => v === 'Pending' || v === 'Revision'
    )
  ) {
    return 'IN_REVIEW';
  }
  return 'IN_PROGRESS';
};

const buildRegisterTaskPayload = (entry, stagesList = []) => {
  const meta = {
    tab: entry.tab,
    code: entry.code || '',
    rev: String(entry.rev ?? '0'),
    area: entry.area || '',
    stage: entry.stage || '',
    kind: entry.kind || 'MOM',
    linked: entry.linked || '',
    place: entry.place || '',
    date: entry.date || '',
    officeReview: entry.officeReview || 'Pending',
    clientReview: entry.clientReview || 'Pending',
    finalReview: entry.finalReview || 'Pending',
    workStatus: entry.workStatus || 'Started',
    qcStatus: entry.qcStatus || 'Pending',
    status: entry.status || 'Approved',
    remarks: entry.remarks || ''
  };
  const plainNote = (entry.description || '').trim();
  const packedDesc = `${plainNote}${plainNote ? '\n\n' : ''}${REG_META_MARKER}${JSON.stringify(meta)}`;

  const hasRevision =
    Number(entry.rev || 0) > 0 ||
    entry.officeReview === 'Revision' ||
    entry.clientReview === 'Revision' ||
    entry.finalReview === 'Revision';

  const tags = [
    'REGISTER',
    `TAB_${entry.tab}`,
    ...(hasRevision ? ['REVISION'] : [])
  ].map((s) => s.slice(0, 30));

  const matchedStage = stagesList.find((s) => s.name === entry.stage);
  const payload = {
    title: (entry.title || entry.code || 'Register Entry').trim(),
    description: packedDesc,
    priority: hasRevision ? 'HIGH' : 'MEDIUM',
    tags
  };
  if (entry.date && !Number.isNaN(new Date(entry.date).getTime())) {
    payload.dueDate = new Date(entry.date).toISOString();
  }
  if (matchedStage?._id || matchedStage?.id) {
    payload.stageId = matchedStage._id || matchedStage.id;
  }
  return payload;
};

function SitePhotoThumb({ file }) {
  const fileId = file._id || file.id;
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (!fileId) return undefined;
    driveService.getPreviewUrl(fileId)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  return (
    <div style={{ padding: '10px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden', background: '#EFECE6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {src ? (
          <img src={src} alt={file.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <FileText size={24} color="#9A8F83" />
        )}
      </div>
      <div style={{ fontWeight: 600, fontSize: '12.5px', color: '#1E1A17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>
        {file.name}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#7B6F62' }}>
        <span>{formatBytes(file.sizeBytes || file.size || 0)}</span>
        <Button size="sm" variant="secondary" icon={Download} onClick={() => driveService.downloadFile(fileId, file.name)}>
          Download
        </Button>
      </div>
    </div>
  );
}

export function ProjectWorkspacePage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const initialTab = searchParams.get('tab') || 'dashboard';
  const [activeTab, setActiveTab] = useState(
    WORKSPACE_TABS.some((t) => t.id === initialTab) ? initialTab : 'dashboard'
  );

  const [loading, setLoading] = useState(true);
  const [allProjects, setAllProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [stages, setStages] = useState([]);
  const [members, setMembers] = useState([]);
  const [partners, setPartners] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [taskSummary, setTaskSummary] = useState(null);
  const [projectTime, setProjectTime] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [projectDrawings, setProjectDrawings] = useState([]);
  const [drawingSummary, setDrawingSummary] = useState(null);
  const [drawingAttention, setDrawingAttention] = useState([]);
  const [projectRfqs, setProjectRfqs] = useState([]);
  const [projectApprovals, setProjectApprovals] = useState([]);
  const [projectQuotations, setProjectQuotations] = useState([]);
  const [projectBoards, setProjectBoards] = useState([]);

  // Drive state for drawing/document tabs
  const [driveFolders, setDriveFolders] = useState([]);
  const [driveFiles, setDriveFiles] = useState([]);
  const [activeDriveFolderId, setActiveDriveFolderId] = useState(null);
  const [driveBreadcrumbs, setDriveBreadcrumbs] = useState([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Library state (Materials / References)
  const [libraryItems, setLibraryItems] = useState([]);
  const [libraryBoards, setLibraryBoards] = useState([]);

  // Chat state (Studio Internal vs Client Portal)
  const [chatMode, setChatMode] = useState('studio');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Dashboard filters & UI
  const [taskStatusChip, setTaskStatusChip] = useState('ALL');
  const [chartRange, setChartRange] = useState('all');
  const [siteSubTab, setSiteSubTab] = useState('visit-logs');

  // Register + Drive state for Process Dwg., GFC Dwg., AOM/MOM, Quotations, 3D (persisted in MongoDB Tasks)
  const registerStorageKey = `mm_proj_register_${projectId}`;
  const [registerItems, setRegisterItems] = useState([]);
  const [savingReg, setSavingReg] = useState(false);
  const [regSearch, setRegSearch] = useState('');
  const [regFilter, setRegFilter] = useState('ALL');
  const [regQcFilter, setRegQcFilter] = useState('ALL');
  const [driveSearch, setDriveSearch] = useState('');
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [pendingModal, setPendingModal] = useState(null);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [directoryPartners, setDirectoryPartners] = useState([]);
  const [partnerLinkForm, setPartnerLinkForm] = useState({ partnerId: '', role: 'Consultant', note: '' });
  const [linkingPartner, setLinkingPartner] = useState(false);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [visitForm, setVisitForm] = useState({ date: toLocalYmd(new Date()), title: '', remarks: '' });
  const [savingVisit, setSavingVisit] = useState(false);
  const [regForm, setRegForm] = useState({
    code: '',
    rev: '0',
    area: 'Ground Floor',
    stage: '01_Site Survey',
    title: '',
    description: '',
    kind: 'MOM',
    linked: '',
    place: 'Office',
    date: toLocalYmd(new Date())
  });
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setRegFilter('ALL');
    setRegQcFilter('ALL');
    setRegSearch('');
    setDriveSearch('');
    setSearchParams({ tab: tabId });
  };

  // Load core project workspace data + only the APIs needed for the activeTab
  const loadWorkspace = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    const needTasks = ['dashboard', 'task', 'aom_mom', 'site', 'materials', 'references', '3d'].includes(activeTab);
    const needMembers = ['dashboard', 'task', 'directory'].includes(activeTab);
    const needPartners = ['dashboard', 'directory'].includes(activeTab);
    const needDashboardWidgets = activeTab === 'dashboard';
    const needBoards = ['dashboard', 'materials'].includes(activeTab);
    const needApprovals = ['dashboard', 'directory'].includes(activeTab);

    try {
      const [projRes, listRes, tasksRes, summaryRes, stagesRes, membersRes, partnersRes, timeRes, actRes, dwgSumRes, dwgListRes, dwgAttRes, rfqRes, appRes, quotRes, boardRes] =
        await Promise.allSettled([
          projectService.getProjectById(projectId),
          allProjects.length === 0 ? projectService.getProjects({ limit: 50 }) : Promise.resolve(null),
          needTasks ? taskService.getProjectTasks(projectId, { limit: 100 }) : Promise.resolve(null),
          needDashboardWidgets ? taskService.getProjectTasksSummary(projectId) : Promise.resolve(null),
          projectService.getProjectStages(projectId),
          needMembers ? projectService.getProjectMembers(projectId) : Promise.resolve(null),
          needPartners ? projectService.getPartners(projectId) : Promise.resolve(null),
          needDashboardWidgets || activeTab === 'task' ? timeService.getProjectTimeReport(projectId, { groupBy: 'day' }) : Promise.resolve(null),
          needDashboardWidgets ? projectService.getProjectActivity(projectId, { limit: 30 }) : Promise.resolve(null),
          needDashboardWidgets ? drawingService.getProjectDrawingsSummary(projectId) : Promise.resolve(null),
          needDashboardWidgets ? drawingService.getProjectDrawings(projectId, { limit: 100 }) : Promise.resolve(null),
          needDashboardWidgets ? drawingService.getProjectAttentionDrawings(projectId) : Promise.resolve(null),
          needDashboardWidgets ? rfqService.getRfqs({ projectId, limit: 100 }) : Promise.resolve(null),
          needApprovals ? approvalService.listBackendApprovals({ projectId }) : Promise.resolve(null),
          needDashboardWidgets ? rfqService.getClientQuotations({ projectId }) : Promise.resolve(null),
          needBoards ? libraryService.getBoards({ projectId }) : Promise.resolve(null)
        ]);

      if (projRes.status === 'fulfilled' && projRes.value) setProject(projRes.value);
      if (listRes.status === 'fulfilled' && listRes.value) {
        const list = Array.isArray(listRes.value) ? listRes.value : (listRes.value?.data || []);
        setAllProjects(list);
      }

      const stagesList = stagesRes.status === 'fulfilled' && Array.isArray(stagesRes.value) ? stagesRes.value : [];
      if (stagesRes.status === 'fulfilled') setStages(stagesList);

      if (needTasks && tasksRes.status === 'fulfilled' && tasksRes.value) {
        const rawList = Array.isArray(tasksRes.value)
          ? tasksRes.value
          : (tasksRes.value?.data || tasksRes.value?.items || []);
        const registerRaw = [];
        const regularTasks = [];
        rawList.forEach((t) => {
          const tags = Array.isArray(t?.tags) ? t.tags.map((tg) => String(tg).trim().toLowerCase()) : [];
          if (tags.includes('register')) registerRaw.push(t);
          else regularTasks.push(t);
        });

        // List endpoint omits `description`; hydrate REGISTER tasks so full metadata persists across tab switches
        const hydratedRegisterTasks = await Promise.all(
          registerRaw.map(async (t) => {
            if (typeof t?.description === 'string' && t.description.includes(REG_META_MARKER)) {
              return t;
            }
            const tid = t?._id || t?.id;
            if (!tid) return t;
            try {
              const full = await taskService.getTaskById(tid);
              return full ? { ...t, ...full } : t;
            } catch {
              return t;
            }
          })
        );

        const parsedRegs = hydratedRegisterTasks
          .map((t) => parseRegisterFromTask(t))
          .filter(Boolean);

        // One-time migration of any legacy localStorage register entries into MongoDB
        try {
          const legacyRaw = localStorage.getItem(registerStorageKey);
          if (legacyRaw) {
            const legacyItems = JSON.parse(legacyRaw);
            if (Array.isArray(legacyItems) && legacyItems.length > 0) {
              const existingKeys = new Set(parsedRegs.map((r) => `${r.tab}|${r.code}|${r.title}`));
              const toMigrate = legacyItems.filter((item) => !existingKeys.has(`${item.tab}|${item.code}|${item.title}`));
              for (const item of toMigrate) {
                try {
                  const created = await taskService.createProjectTask(projectId, buildRegisterTaskPayload(item, stagesList));
                  const status = computeRegisterTaskStatus(item);
                  if (created?._id || created?.id) {
                    if (status !== 'TODO') {
                      await taskService.updateTaskStatus(created._id || created.id, 'IN_PROGRESS').catch(() => {});
                      if (status !== 'IN_PROGRESS') {
                        await taskService.updateTaskStatus(created._id || created.id, status).catch(() => {});
                      }
                    }
                    const parsedMigrated = parseRegisterFromTask({ ...created, status });
                    if (parsedMigrated) parsedRegs.push(parsedMigrated);
                  }
                } catch {}
              }
            }
            localStorage.removeItem(registerStorageKey);
          }
        } catch {}

        setTasks(regularTasks);
        setRegisterItems(parsedRegs);
      }
      if (summaryRes.status === 'fulfilled' && summaryRes.value) setTaskSummary(summaryRes.value || null);
      if (membersRes.status === 'fulfilled' && membersRes.value) setMembers(Array.isArray(membersRes.value) ? membersRes.value : []);
      if (partnersRes.status === 'fulfilled' && partnersRes.value) setPartners(Array.isArray(partnersRes.value) ? partnersRes.value : []);
      if (timeRes.status === 'fulfilled' && timeRes.value) setProjectTime(timeRes.value || null);
      if (actRes.status === 'fulfilled' && actRes.value) setActivityLogs(Array.isArray(actRes.value) ? actRes.value : []);
      if (dwgSumRes.status === 'fulfilled' && dwgSumRes.value) setDrawingSummary(dwgSumRes.value || null);
      if (dwgListRes.status === 'fulfilled' && dwgListRes.value) {
        const dwgVal = dwgListRes.value;
        setProjectDrawings(Array.isArray(dwgVal) ? dwgVal : (dwgVal?.items || []));
      }
      if (dwgAttRes.status === 'fulfilled' && dwgAttRes.value) {
        const attVal = dwgAttRes.value;
        setDrawingAttention(Array.isArray(attVal) ? attVal : (attVal?.items || []));
      }
      if (rfqRes.status === 'fulfilled' && rfqRes.value) {
        const rfqVal = rfqRes.value;
        setProjectRfqs(Array.isArray(rfqVal) ? rfqVal : (rfqVal?.items || []));
      }
      if (appRes.status === 'fulfilled' && appRes.value) {
        setProjectApprovals(Array.isArray(appRes.value) ? appRes.value : []);
      }
      if (quotRes.status === 'fulfilled' && quotRes.value) {
        const qVal = quotRes.value;
        setProjectQuotations(Array.isArray(qVal) ? qVal : (qVal?.items || []));
      }
      if (boardRes.status === 'fulfilled' && boardRes.value) {
        const bVal = boardRes.value;
        setProjectBoards(Array.isArray(bVal) ? bVal : (bVal?.boards || bVal?.items || []));
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load project workspace'), 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId, activeTab, registerStorageKey]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Prev / Next project switcher
  const currentProjIdx = allProjects.findIndex((p) => (p._id || p.id) === projectId);
  const prevProject = currentProjIdx > 0 ? allProjects[currentProjIdx - 1] : null;
  const nextProject = currentProjIdx >= 0 && currentProjIdx < allProjects.length - 1 ? allProjects[currentProjIdx + 1] : null;

  // Load Drive folder contents for drawing/doc tabs
  const loadDriveTab = useCallback(async (folderHint = '') => {
    if (!projectId) return;
    setDriveLoading(true);
    try {
      const rootData = await driveService.browse({ space: 'PROJECT', projectId });
      const rootFolders = rootData?.folders || [];
      let targetFolder = null;
      if (folderHint) {
        targetFolder = rootFolders.find((f) =>
          (f.name || '').toLowerCase().includes(folderHint.toLowerCase())
        );
      }
      if (targetFolder) {
        const fId = targetFolder._id || targetFolder.id;
        setActiveDriveFolderId(fId);
        const subData = await driveService.browse({ space: 'PROJECT', projectId, folderId: fId });
        setDriveFolders(subData?.folders || []);
        setDriveFiles(subData?.files || []);
        setDriveBreadcrumbs(subData?.breadcrumbs?.length ? subData.breadcrumbs : [{ id: fId, name: targetFolder.name }]);
      } else {
        setActiveDriveFolderId(null);
        setDriveFolders(rootFolders);
        setDriveFiles(rootData?.files || []);
        setDriveBreadcrumbs([]);
      }
    } catch {
      setDriveFolders([]);
      setDriveFiles([]);
      setDriveBreadcrumbs([]);
    } finally {
      setDriveLoading(false);
    }
  }, [projectId]);

  const openDriveFolder = useCallback(async (folderId = null) => {
    if (!projectId) return;
    setDriveLoading(true);
    try {
      const data = await driveService.browse({
        space: 'PROJECT',
        projectId,
        ...(folderId ? { folderId } : {})
      });
      setActiveDriveFolderId(folderId || null);
      setDriveFolders(data?.folders || []);
      setDriveFiles(data?.files || []);
      setDriveBreadcrumbs(folderId ? (data?.breadcrumbs || []) : []);
    } catch {
      setDriveFolders([]);
      setDriveFiles([]);
    } finally {
      setDriveLoading(false);
    }
  }, [projectId]);

  const handleCreateDriveFolder = () => {
    setNewFolderName('');
    setFolderModalOpen(true);
  };

  const handleSubmitNewFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await driveService.createFolder({
        name: newFolderName.trim(),
        parentId: activeDriveFolderId || null,
        projectId
      });
      showToast(`Folder "${newFolderName.trim()}" created`);
      setFolderModalOpen(false);
      setNewFolderName('');
      openDriveFolder(activeDriveFolderId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create folder'), 'error');
    }
  };

  const refreshSiteTab = useCallback(() => {
    loadDriveTab('site');
    projectService.getProjectActivity(projectId, { limit: 30 })
      .then((logs) => setActivityLogs(Array.isArray(logs) ? logs : []))
      .catch(() => setActivityLogs([]));
    taskService.getProjectTasks(projectId, { limit: 100 })
      .then((tList) => {
        const arr = Array.isArray(tList) ? tList : (tList?.data || []);
        setTasks(arr);
      })
      .catch(() => {});
  }, [projectId, loadDriveTab]);

  // Load tab-specific data lazily
  useEffect(() => {
    const tabMeta = WORKSPACE_TABS.find((t) => t.id === activeTab);
    if (activeTab === 'gfc_dwg' || activeTab === 'quotations') {
      // Handled by dedicated DrawingsWorkbench / ProcurementWorkbench components
      return;
    }
    if (activeTab === 'process_dwg') {
      loadDriveTab('process');
      return;
    }
    if (activeTab === 'site') {
      loadDriveTab('site');
      projectService.getProjectActivity(projectId, { limit: 30 })
        .then((logs) => setActivityLogs(Array.isArray(logs) ? logs : []))
        .catch(() => setActivityLogs([]));
    } else if (activeTab === 'materials' || activeTab === 'references') {
      loadDriveTab(activeTab);
      const kind = activeTab === 'materials' ? 'MATERIAL' : 'REFERENCE';
      libraryService.getItems({ kind, limit: 50 })
        .then((res) => setLibraryItems(res?.items || []))
        .catch(() => setLibraryItems([]));
      libraryService.getBoards({ projectId })
        .then((res) => setLibraryBoards(res?.items || res?.boards || []))
        .catch(() => setLibraryBoards([]));
    } else if (activeTab === 'chat') {
      if (chatMode === 'client') {
        const loadClientMsgs = () => {
          chatService.getProjectClientMessages(projectId, { limit: 50 })
            .then((msgs) => {
              setChatMessages(Array.isArray(msgs) ? msgs : []);
              chatService.markProjectClientChatRead(projectId).catch(() => {});
            })
            .catch(() => setChatMessages([]));
        };
        loadClientMsgs();
        const intervalId = window.setInterval(loadClientMsgs, 6000);
        return () => window.clearInterval(intervalId);
      } else {
        chatService.getMessages('PROJECT', projectId, { limit: 50 })
          .then((res) => {
            const msgs = Array.isArray(res) ? res : (res?.messages || res?.data || []);
            setChatMessages(msgs);
          })
          .catch(() => setChatMessages([]));
      }
    } else if (tabMeta?.folderHint) {
      loadDriveTab(tabMeta.folderHint);
    }
  }, [activeTab, projectId, loadDriveTab, chatMode]);

  // Task metrics & filters
  const taskCounts = useMemo(() => {
    const now = new Date();
    const todayStr = toLocalYmd(now);
    return {
      ALL: tasks.length,
      TODAY: tasks.filter((t) => toLocalYmd(t.dueDate) === todayStr && t.status !== 'DONE').length,
      OVERDUE: tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== 'DONE' && t.status !== 'CANCELLED').length,
      HIGH: tasks.filter((t) => t.priority === 'HIGH' || t.priority === 'URGENT').length,
      TODO: tasks.filter((t) => t.status === 'TODO').length,
      IN_PROGRESS: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
      IN_REVIEW: tasks.filter((t) => t.status === 'IN_REVIEW').length,
      UNASSIGNED: tasks.filter((t) => isTaskUnassigned(t)).length,
      DONE: tasks.filter((t) => t.status === 'DONE').length
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStr = toLocalYmd(now);
    if (taskStatusChip === 'ALL') return tasks;
    if (taskStatusChip === 'TODAY') return tasks.filter((t) => toLocalYmd(t.dueDate) === todayStr && t.status !== 'DONE');
    if (taskStatusChip === 'OVERDUE') return tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== 'DONE' && t.status !== 'CANCELLED');
    if (taskStatusChip === 'HIGH') return tasks.filter((t) => t.priority === 'HIGH' || t.priority === 'URGENT');
    if (taskStatusChip === 'UNASSIGNED') return tasks.filter((t) => isTaskUnassigned(t));
    return tasks.filter((t) => t.status === taskStatusChip);
  }, [tasks, taskStatusChip]);

  // Dashboard 4 summary lists (combined DB tasks + DB register deliverables)
  const approvalItems = useMemo(() => {
    const fromTasks = tasks
      .filter((t) => t.status === 'IN_REVIEW')
      .map((t) => ({ id: t._id || t.id, title: t.title, targetTab: 'task', badge: 'Review' }));
    const fromDrawings = projectDrawings
      .filter((d) => d.status === 'ISSUED_FOR_REVIEW')
      .map((d) => ({
        id: d._id || d.id,
        title: `${d.drawingNumber || d.code || 'DWG'} • ${d.title || 'Drawing'}`,
        targetTab: 'process_dwg',
        badge: 'Drawing Review'
      }));
    const fromRegs = registerItems
      .filter((r) => {
        if (r.tab === 'process_dwg' || r.tab === 'gfc_dwg' || r.tab === 'quotations') return false;
        if (r.tab === 'aom_mom') return r.status !== 'Approved';
        return [r.officeReview, r.clientReview, r.finalReview].includes('Pending');
      })
      .map((r) => ({
        id: r.id,
        title: r.code ? `${r.code} • ${r.title}` : r.title,
        targetTab: r.tab,
        badge: WORKSPACE_TABS.find((t) => t.id === r.tab)?.label || 'Pending'
      }));
    const fromApprovals = projectApprovals
      .filter((a) => !['APPROVED', 'REJECTED', 'WITHDRAWN', 'CANCELLED'].includes(String(a.status || '').toUpperCase()))
      .map((a) => ({
        id: a._id || a.id,
        title: a.title || a.code || 'Client Approval',
        targetTab: 'process_dwg',
        badge: String(a.type || 'Approval').replace(/_/g, ' ')
      }));
    return [...fromApprovals, ...fromDrawings, ...fromTasks, ...fromRegs];
  }, [tasks, projectDrawings, registerItems, projectApprovals]);

  const revisionItems = useMemo(() => {
    const fromTasks = tasks
      .filter((t) => Array.isArray(t.tags) && t.tags.some((tg) => String(tg).toLowerCase().includes('rev')))
      .map((t) => ({ id: t._id || t.id, title: t.title, targetTab: 'task', revLabel: 'Revision' }));
    const fromDrawings = (drawingAttention.length > 0 ? drawingAttention : projectDrawings.filter((d) => d.status === 'REVISE'))
      .map((d) => ({
        id: d._id || d.id,
        title: `${d.drawingNumber || d.code || 'DWG'} • ${d.title || 'Drawing'}`,
        targetTab: d.status === 'REVISE' ? 'process_dwg' : 'gfc_dwg',
        revLabel: d.status === 'REVISE' ? 'Revise' : 'Attention'
      }));
    const fromRegs = registerItems
      .filter((r) => r.tab !== 'process_dwg' && r.tab !== 'gfc_dwg' && ([r.officeReview, r.clientReview, r.finalReview].includes('Revision') || Number(r.rev || 0) > 0))
      .map((r) => ({
        id: r.id,
        title: r.code ? `${r.code} • ${r.title}` : r.title,
        targetTab: r.tab,
        revLabel: `R${r.rev || 0}`
      }));
    return [...fromDrawings, ...fromTasks, ...fromRegs];
  }, [tasks, projectDrawings, drawingAttention, registerItems]);

  const completedTasks = useMemo(() => tasks.filter((t) => t.status === 'DONE'), [tasks]);
  const deadlineTasks = useMemo(
    () => tasks
      .filter((t) => t.dueDate && t.status !== 'DONE' && t.status !== 'CANCELLED')
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 4),
    [tasks]
  );

  // Review Matrix counts derived dynamically from live Drawings, Approvals, Quotations, RFQs, Boards, Registers & Tasks
  const reviewMatrix = useMemo(() => {
    const matchApprovals = (types) =>
      projectApprovals.filter((a) => {
        const tp = String(a.type || '').toUpperCase();
        return types.some((kw) => tp.includes(kw));
      });
    const countApprovalsByState = (list) => {
      let pending = 0;
      let revision = 0;
      let approved = 0;
      list.forEach((a) => {
        const st = String(a.status || '').toUpperCase();
        if (st.includes('REV') || st.includes('CHANGE') || st === 'REJECTED') revision += 1;
        else if (st === 'APPROVED') approved += 1;
        else if (!['WITHDRAWN', 'CANCELLED'].includes(st)) pending += 1;
      });
      return { pending, revision, approved };
    };

    return REVIEW_ROWS.map((row) => {
      const tabRegs = registerItems.filter((r) => r.tab === row.tabId);
      const matchingTasks = tasks.filter((t) => {
        const text = `${t.title || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
        return row.keywords.some((kw) => text.includes(kw));
      });
      const isRevisionTask = (t) =>
        Array.isArray(t.tags) && t.tags.some((tg) => String(tg).toLowerCase().includes('rev'));
      const todoInProgTasks = matchingTasks.filter((t) => (t.status === 'TODO' || t.status === 'IN_PROGRESS') && !isRevisionTask(t)).length;
      const revTasks = matchingTasks.filter((t) => isRevisionTask(t) && t.status !== 'DONE').length;
      const inReviewTasks = matchingTasks.filter((t) => t.status === 'IN_REVIEW').length;

      if (row.tabId === 'process_dwg') {
        const dwgs = projectDrawings.filter((d) => String(d.kind || '').toUpperCase() !== 'MODEL_3D');
        const wipCount = dwgs.filter((d) => ['DRAFT', 'WIP'].includes(d.status)).length;
        const reviewCount = dwgs.filter((d) => d.status === 'ISSUED_FOR_REVIEW').length;
        const reviseCount = dwgs.filter((d) => d.status === 'REVISE').length;
        const approvedCount = dwgs.filter((d) => ['APPROVED', 'GFC'].includes(d.status)).length;
        const appCounts = countApprovalsByState(matchApprovals(['DRAWING', 'SHEET', 'GFC']));
        return {
          ...row,
          officeApproval: wipCount + todoInProgTasks + tabRegs.filter((r) => r.officeReview === 'Pending').length,
          officeRevision: reviseCount + revTasks + tabRegs.filter((r) => r.officeReview === 'Revision').length,
          clientApproval: reviewCount + inReviewTasks + appCounts.pending + tabRegs.filter((r) => r.clientReview === 'Pending').length,
          clientRevision: reviseCount + appCounts.revision + tabRegs.filter((r) => r.clientReview === 'Revision').length,
          finalApproval: approvedCount + appCounts.approved + tabRegs.filter((r) => r.finalReview === 'Pending').length,
          matchingRegs: dwgs,
          matchingTasks
        };
      }

      if (row.tabId === '3d') {
        const models = projectDrawings.filter((d) => String(d.kind || '').toUpperCase() === 'MODEL_3D');
        const appCounts = countApprovalsByState(matchApprovals(['3D', 'RENDER', 'MODEL']));
        return {
          ...row,
          officeApproval: models.filter((d) => ['DRAFT', 'WIP'].includes(d.status)).length + todoInProgTasks + tabRegs.filter((r) => r.officeReview === 'Pending').length,
          officeRevision: models.filter((d) => d.status === 'REVISE').length + revTasks + tabRegs.filter((r) => r.officeReview === 'Revision').length,
          clientApproval: models.filter((d) => d.status === 'ISSUED_FOR_REVIEW').length + inReviewTasks + appCounts.pending + tabRegs.filter((r) => r.clientReview === 'Pending').length,
          clientRevision: appCounts.revision + tabRegs.filter((r) => r.clientReview === 'Revision').length,
          finalApproval: models.filter((d) => ['APPROVED', 'GFC'].includes(d.status)).length + appCounts.approved + tabRegs.filter((r) => r.finalReview === 'Pending').length,
          matchingRegs: [...models, ...tabRegs],
          matchingTasks
        };
      }

      if (row.tabId === 'quotations') {
        const draftRfqs = projectRfqs.filter((q) => String(q.status).toUpperCase() === 'DRAFT').length;
        const openRfqs = projectRfqs.filter((q) => String(q.status).toUpperCase() === 'OPEN').length;
        const revisionRfqs = projectRfqs.filter((q) => String(q.status).toUpperCase().includes('REV')).length;
        const draftQuots = projectQuotations.filter((q) => String(q.status).toUpperCase() === 'DRAFT').length;
        const pendingQuots = projectQuotations.filter((q) => ['SENT', 'SUBMITTED', 'IN_REVIEW', 'PENDING'].includes(String(q.status).toUpperCase())).length;
        const approvedQuots = projectQuotations.filter((q) => String(q.status).toUpperCase() === 'APPROVED').length;
        const revQuots = projectQuotations.filter((q) => ['REJECTED', 'REVISED', 'CHANGES_REQUESTED'].includes(String(q.status).toUpperCase())).length;
        const appCounts = countApprovalsByState(matchApprovals(['QUOT', 'BOQ', 'COMMERCIAL']));
        return {
          ...row,
          officeApproval: draftRfqs + draftQuots + todoInProgTasks,
          officeRevision: revisionRfqs + revTasks,
          clientApproval: openRfqs + pendingQuots + inReviewTasks + appCounts.pending,
          clientRevision: revQuots + appCounts.revision,
          finalApproval: approvedQuots + appCounts.approved,
          matchingRegs: [...projectRfqs, ...projectQuotations, ...tabRegs],
          matchingTasks
        };
      }

      if (row.tabId === 'materials') {
        const draftBoards = projectBoards.filter((b) => String(b.status || 'DRAFT').toUpperCase() === 'DRAFT').length;
        const activeBoards = projectBoards.filter((b) => ['PUBLISHED', 'SHARED', 'ACTIVE'].includes(String(b.status || '').toUpperCase())).length;
        const appCounts = countApprovalsByState(matchApprovals(['MATERIAL', 'FINISH', 'SAMPLE', 'MOOD']));
        return {
          ...row,
          officeApproval: draftBoards + todoInProgTasks + tabRegs.filter((r) => r.officeReview === 'Pending').length,
          officeRevision: revTasks + tabRegs.filter((r) => r.officeReview === 'Revision').length,
          clientApproval: activeBoards + inReviewTasks + appCounts.pending + tabRegs.filter((r) => r.clientReview === 'Pending').length,
          clientRevision: appCounts.revision + tabRegs.filter((r) => r.clientReview === 'Revision').length,
          finalApproval: appCounts.approved + tabRegs.filter((r) => r.finalReview === 'Pending').length,
          matchingRegs: [...projectBoards, ...tabRegs],
          matchingTasks
        };
      }

      const appCounts = countApprovalsByState(matchApprovals(['REF', 'CONCEPT', 'DESIGN', 'MOOD']));
      return {
        ...row,
        officeApproval: todoInProgTasks + tabRegs.filter((r) => r.officeReview === 'Pending').length,
        officeRevision: revTasks + tabRegs.filter((r) => r.officeReview === 'Revision').length,
        clientApproval: inReviewTasks + appCounts.pending + tabRegs.filter((r) => r.clientReview === 'Pending').length,
        clientRevision: appCounts.revision + tabRegs.filter((r) => r.clientReview === 'Revision').length,
        finalApproval: appCounts.approved + tabRegs.filter((r) => r.finalReview === 'Pending').length,
        matchingRegs: tabRegs,
        matchingTasks
      };
    });
  }, [tasks, registerItems, projectDrawings, projectRfqs, projectApprovals, projectQuotations, projectBoards]);

  // Task Type - Log range-filtered stats (All vs Today vs Last 15 Days)
  const chartLogStats = useMemo(() => {
    const now = new Date();
    const todayStr = toLocalYmd(now);
    const windowStart = new Date(now);
    windowStart.setDate(windowStart.getDate() - 15);
    windowStart.setHours(0, 0, 0, 0);
    const windowEnd = new Date(now);
    windowEnd.setDate(windowEnd.getDate() + 15);
    windowEnd.setHours(23, 59, 59, 999);

    const scoped = chartRange === 'all'
      ? tasks
      : tasks.filter((t) => {
          const dates = [t.dueDate, t.updatedAt, t.createdAt].filter(Boolean);
          if (chartRange === 'today') {
            return dates.some((d) => toLocalYmd(d) === todayStr);
          }
          return dates.some((d) => {
            const dt = new Date(d);
            return !Number.isNaN(dt.getTime()) && dt >= windowStart && dt <= windowEnd;
          });
        });

    return {
      total: scoped.length,
      TODO: scoped.filter((t) => t.status === 'TODO').length,
      IN_PROGRESS: scoped.filter((t) => t.status === 'IN_PROGRESS').length,
      IN_REVIEW: scoped.filter((t) => t.status === 'IN_REVIEW').length,
      DONE: scoped.filter((t) => t.status === 'DONE').length
    };
  }, [tasks, chartRange]);

  // Persist Register update in MongoDB Task
  const persistRegisterUpdate = async (id, updater, toastMsg = '') => {
    const existing = registerItems.find((item) => item.id === id);
    if (!existing) return;
    const nextItem = {
      ...updater(existing),
      updatedAt: new Date().toLocaleDateString('en-IN')
    };
    setRegisterItems((prev) => prev.map((item) => (item.id === id ? nextItem : item)));
    try {
      const payload = buildRegisterTaskPayload(nextItem, stages);
      await taskService.updateTask(id, {
        title: payload.title,
        description: payload.description,
        tags: payload.tags,
        priority: payload.priority,
        ...(payload.dueDate ? { dueDate: payload.dueDate } : {})
      });
      const desiredStatus = computeRegisterTaskStatus(nextItem);
      if (desiredStatus !== nextItem.taskStatus) {
        await taskService.updateTaskStatus(id, desiredStatus).catch(() => {});
        setRegisterItems((prev) => prev.map((item) => (item.id === id ? { ...item, taskStatus: desiredStatus } : item)));
      }
      if (toastMsg) showToast(toastMsg);
    } catch (err) {
      setRegisterItems((prev) => prev.map((item) => (item.id === id ? existing : item)));
      showToast(extractErrorMessage(err, 'Failed to save change to database'), 'error');
    }
  };

  const handleCycleTaskStatus = async (e, task) => {
    e.stopPropagation();
    const id = task._id || task.id;
    const order = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
    const cur = task.status || 'TODO';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    try {
      await taskService.updateTaskStatus(id, next);
      setTasks((prev) => prev.map((t) => ((t._id || t.id) === id ? { ...t, status: next } : t)));
      showToast(`Task moved to ${next.replace('_', ' ')}`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Cannot change status directly'), 'error');
    }
  };

  const handleOpenPartnerModal = async () => {
    setPartnerLinkForm({ partnerId: '', role: 'Consultant', note: '' });
    setPartnerModalOpen(true);
    if (directoryPartners.length === 0) {
      try {
        const res = await directoryService.getPartners({ limit: 100 });
        setDirectoryPartners(Array.isArray(res) ? res : (res?.items || res?.data || []));
      } catch {
        setDirectoryPartners([]);
      }
    }
  };

  const handleLinkPartnerSubmit = async (e) => {
    e.preventDefault();
    if (!partnerLinkForm.partnerId) return;
    setLinkingPartner(true);
    try {
      await projectService.addPartner(projectId, {
        partnerId: partnerLinkForm.partnerId,
        role: partnerLinkForm.role.trim() || 'Consultant',
        note: partnerLinkForm.note.trim() || undefined
      });
      const updatedPartners = await projectService.getPartners(projectId).catch(() => partners);
      if (Array.isArray(updatedPartners)) setPartners(updatedPartners);
      setPartnerModalOpen(false);
      showToast('ACVC partner linked to project');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to link partner'), 'error');
    } finally {
      setLinkingPartner(false);
    }
  };

  const handleSaveVisitLog = async (e) => {
    e.preventDefault();
    if (!visitForm.title.trim()) return;
    setSavingVisit(true);
    try {
      const created = await taskService.createProjectTask(projectId, {
        title: `Site Visit: ${visitForm.title.trim()}`,
        description: visitForm.remarks.trim() || 'Recorded site visit update',
        priority: 'MEDIUM',
        dueDate: visitForm.date || undefined,
        tags: ['SITE_VISIT']
      });
      if (created) {
        setTasks((prev) => [created, ...prev]);
      }
      const logs = await projectService.getProjectActivity(projectId, { limit: 30 }).catch(() => null);
      if (Array.isArray(logs)) setActivityLogs(logs);
      setVisitModalOpen(false);
      setVisitForm({ date: toLocalYmd(new Date()), title: '', remarks: '' });
      showToast('Site visit log saved to project database');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save visit log'), 'error');
    } finally {
      setSavingVisit(false);
    }
  };

  // Upload files into current project Drive folder (max 10 per batch)
  const handleDriveUpload = async (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setUploading(true);
    try {
      const normalized = await Promise.all(selected.map((f) => normalizeFileForUpload(f)));
      for (let i = 0; i < normalized.length; i += 10) {
        const formData = new FormData();
        formData.append('projectId', projectId);
        if (activeDriveFolderId) formData.append('folderId', activeDriveFolderId);
        normalized.slice(i, i + 10).forEach((f) => formData.append('files', f));
        await driveService.uploadFiles(formData);
      }
      if (activeTab === 'chat') {
        const fileSummary = `Shared ${selected.length} file(s) to Project Drive: ${selected.map((f) => f.name).join(', ')}`;
        const sent = chatMode === 'client'
          ? await chatService.sendProjectClientMessage(projectId, fileSummary)
          : await chatService.sendMessage('PROJECT', projectId, { content: fileSummary });
        setChatMessages((prev) => [
          ...prev,
          sent?.message || sent || { content: fileSummary, text: fileSummary, createdAt: new Date().toISOString() }
        ]);
        showToast(`${selected.length} file(s) uploaded and posted to chat`, 'success');
      } else {
        showToast(`${selected.length} file(s) uploaded to project drive`, 'success');
        if (activeDriveFolderId) {
          openDriveFolder(activeDriveFolderId);
        } else {
          const tabMeta = WORKSPACE_TABS.find((t) => t.id === activeTab);
          loadDriveTab(tabMeta?.folderHint || '');
        }
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Upload failed'), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleApplyDriveTemplate = async () => {
    try {
      await driveService.applyProjectTemplate(projectId);
      showToast('Architectural folder template applied');
      const tabMeta = WORKSPACE_TABS.find((t) => t.id === activeTab);
      loadDriveTab(tabMeta?.folderHint || '');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to apply folder template'), 'error');
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      const sent = chatMode === 'client'
        ? await chatService.sendProjectClientMessage(projectId, chatInput.trim())
        : await chatService.sendMessage('PROJECT', projectId, { content: chatInput.trim() });
      setChatMessages((prev) => [...prev, sent?.message || sent || { content: chatInput.trim(), text: chatInput.trim(), createdAt: new Date().toISOString() }]);
      setChatInput('');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to send message'), 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const handleDeleteClientChatMsg = async (msgId) => {
    if (!msgId || chatMode !== 'client') return;
    try {
      await chatService.deleteProjectClientMessage(projectId, msgId);
      setChatMessages((prev) => prev.filter((m) => (m._id || m.id) !== msgId));
      showToast('Message deleted');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete message'), 'error');
    }
  };

  const handleToggleStageStatus = async (stage) => {
    const stageId = stage._id || stage.id;
    const isDone = stage.status === 'DONE' || stage.status === 'COMPLETED';
    const next = isDone ? 'IN_PROGRESS' : 'DONE';
    try {
      await projectService.updateProjectStage(projectId, stageId, { status: next });
      loadWorkspace();
      showToast('Stage updated');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update stage'), 'error');
    }
  };

  const activeTabMeta = WORKSPACE_TABS.find((t) => t.id === activeTab);

  return (
    <div className="pw-page">
      {toast && (
        <div style={{ position: 'fixed', top: 24, right: 28, zIndex: 999999 }}>
          <Toast type={toast.type === 'error' ? 'error' : 'success'} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      {loading && !project ? (
        <LoadingScreen fullScreen={false} message="Loading project workspace..." />
      ) : (
        <>

      {/* Top Header */}
      <header className="pw-header">
        <div className="pw-header-left">
          <button type="button" className="pw-back-btn" onClick={() => navigate(ROUTES.PROJECTS)}>
            <ArrowLeft size={14} /> Projects
          </button>
          <div className="pw-title-group">
            <span className="card-code-pill">{project?.projectCode || project?.code || 'PRJ'}</span>
            <h1 className="pw-title">{project?.name || (loading ? 'Loading Project...' : 'Project Workspace')}</h1>
            {project?.status && (
              <Badge variant={project.status === 'COMPLETED' ? 'success' : 'neutral'}>
                {project.status.replace('_', ' ')}
              </Badge>
            )}
          </div>
        </div>

        <div className="pw-header-right">
          <button
            type="button"
            className="pw-icon-btn"
            disabled={!prevProject}
            title={prevProject ? `Previous: ${prevProject.name}` : 'No previous project'}
            onClick={() => prevProject && navigate(`/projects/${prevProject._id || prevProject.id}`)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="pw-icon-btn"
            disabled={!nextProject}
            title={nextProject ? `Next: ${nextProject.name}` : 'No next project'}
            onClick={() => nextProject && navigate(`/projects/${nextProject._id || nextProject.id}`)}
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="pw-icon-btn"
            title="Project Info, Stages & Team"
            onClick={() => setInfoDrawerOpen(true)}
          >
            <Info size={16} />
          </button>
          <Button size="sm" variant="secondary" icon={Edit} onClick={() => setEditProjectOpen(true)}>
            Edit
          </Button>
          <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateTaskOpen(true)}>
            New Task
          </Button>
        </div>
      </header>

      {/* 12-Tab Horizontal Bar */}
      <nav className="pw-tabs-bar" aria-label="Project workspace sections">
        {WORKSPACE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`pw-tab-btn ${activeTab === t.id ? 'is-active' : ''}`}
            onClick={() => handleTabChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: DASHBOARD (Image 2 Layout) */}
      {activeTab === 'dashboard' && (
        <>
          <div className="pw-status-strip">
            {[
              { id: 'ALL', label: 'All', count: taskCounts.ALL },
              { id: 'TODAY', label: 'Today', count: taskCounts.TODAY },
              { id: 'OVERDUE', label: 'Overdue', count: taskCounts.OVERDUE },
              { id: 'HIGH', label: 'High Priority', count: taskCounts.HIGH },
              { id: 'TODO', label: 'Not Started', count: taskCounts.TODO },
              { id: 'IN_PROGRESS', label: 'In Progress', count: taskCounts.IN_PROGRESS },
              { id: 'IN_REVIEW', label: 'In Review', count: taskCounts.IN_REVIEW },
              { id: 'UNASSIGNED', label: 'Unassigned', count: taskCounts.UNASSIGNED },
              { id: 'DONE', label: 'Completed', count: taskCounts.DONE }
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`pw-status-chip ${taskStatusChip === chip.id ? 'is-active' : ''}`}
                onClick={() => {
                  setTaskStatusChip(chip.id);
                  handleTabChange('task');
                }}
              >
                <span>{chip.label}</span>
                <span className="pw-chip-count">{chip.count}</span>
              </button>
            ))}
          </div>

          <div className="pw-cards-4">
            <div className="pw-widget-card">
              <div className="pw-widget-head">
                <h3 className="pw-widget-title">Approval - Pending</h3>
                <span className="pw-widget-badge">{approvalItems.length}</span>
              </div>
              {approvalItems.length === 0 ? (
                <div className="pw-widget-empty">No approvals pending</div>
              ) : (
                <div className="pw-widget-list">
                  {approvalItems.slice(0, 4).map((item) => (
                    <div key={item.id} className="pw-widget-row" onClick={() => handleTabChange(item.targetTab)}>
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                      <Badge variant="info">{item.badge}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pw-widget-card">
              <div className="pw-widget-head">
                <h3 className="pw-widget-title">Revision - Pending</h3>
                <span className="pw-widget-badge">{revisionItems.length}</span>
              </div>
              {revisionItems.length === 0 ? (
                <div className="pw-widget-empty">No revisions pending</div>
              ) : (
                <div className="pw-widget-list">
                  {revisionItems.slice(0, 4).map((item) => (
                    <div key={item.id} className="pw-widget-row" onClick={() => handleTabChange(item.targetTab)}>
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                      <Badge variant="warning">{item.revLabel}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pw-widget-card">
              <div className="pw-widget-head">
                <h3 className="pw-widget-title">Task - Completion</h3>
                <span className="pw-widget-badge">
                  {completedTasks.length}/{tasks.length}
                </span>
              </div>
              {completedTasks.length === 0 ? (
                <div className="pw-widget-empty">No completed tasks yet</div>
              ) : (
                <div className="pw-widget-list">
                  {completedTasks.slice(0, 4).map((t) => (
                    <div key={t._id || t.id} className="pw-widget-row" onClick={() => handleTabChange('task')}>
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                      <CheckCircle2 size={14} color="#2F6B45" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pw-widget-card">
              <div className="pw-widget-head">
                <h3 className="pw-widget-title">Task - Deadline</h3>
                <span className="pw-widget-badge">{deadlineTasks.length}</span>
              </div>
              {deadlineTasks.length === 0 ? (
                <div className="pw-widget-empty">No upcoming deadlines</div>
              ) : (
                <div className="pw-widget-list">
                  {deadlineTasks.map((t) => (
                    <div key={t._id || t.id} className="pw-widget-row" onClick={() => handleTabChange('task')}>
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                      <span style={{ fontSize: '11px', color: '#7B6F62', whiteSpace: 'nowrap' }}>
                        {new Date(t.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Project Drawings, GFC & Procurement Live Summary Strip */}
          <div className="pw-panel-card" style={{ padding: '14px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={16} color="#7B6F62" />
                <h3 className="pw-panel-title" style={{ margin: 0 }}>Drawings, GFC &amp; Tendering Pulse</h3>
              </div>
              <span style={{ fontSize: '12px', color: '#7B6F62' }}>Click any metric to open its workspace tab</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px' }}>
              {[
                {
                  label: 'Total Sheets',
                  value: drawingSummary?.total ?? drawingSummary?.totalDrawings ?? projectDrawings.length,
                  tab: 'process_dwg',
                  accent: '#1E1A17'
                },
                {
                  label: 'In Review',
                  value: drawingSummary?.byStatus?.ISSUED_FOR_REVIEW ?? projectDrawings.filter((d) => d.status === 'ISSUED_FOR_REVIEW').length,
                  tab: 'process_dwg',
                  accent: '#9A6700'
                },
                {
                  label: 'Active GFC',
                  value: drawingSummary?.activeGfcCount ?? drawingSummary?.gfcActive ?? projectDrawings.filter((d) => d.gfcState === 'ACTIVE' || d.activeGfc || d.activeGfcVersion || d.isGfcActive).length,
                  tab: 'gfc_dwg',
                  accent: '#18794E'
                },
                {
                  label: 'Needs Attention',
                  value: drawingSummary?.attentionCount ?? drawingAttention.length,
                  tab: 'gfc_dwg',
                  accent: drawingAttention.length > 0 ? '#8C3710' : '#7B6F62'
                },
                {
                  label: 'Active RFQs',
                  value: projectRfqs.length,
                  tab: 'quotations',
                  accent: '#5C5248'
                }
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={() => handleTabChange(stat.tab)}
                  style={{
                    textAlign: 'left',
                    background: '#FAF8F5',
                    border: '1px solid #E5DFD5',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#7B6F62' }}>
                    {stat.label}
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: stat.accent, marginTop: '3px' }}>
                    {stat.value}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="pw-bottom-grid">
            {/* Pending Review Matrix */}
            <div className="pw-panel-card">
              <div className="pw-panel-header">
                <h3 className="pw-panel-title">Deliverables &amp; Review Matrix</h3>
                <span className="pw-widget-badge">Live Project Breakdown</span>
              </div>
              <div className="pw-matrix-wrap">
                <table className="pw-matrix-table is-review-matrix">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="pw-matrix-pending-th">Deliverable</th>
                      <th colSpan={2} className="pw-matrix-group pw-matrix-group-start">Office Review</th>
                      <th colSpan={2} className="pw-matrix-group pw-matrix-group-start">Client Review</th>
                      <th className="pw-matrix-group pw-matrix-group-start">Final Review</th>
                    </tr>
                    <tr>
                      <th className="pw-matrix-sub is-approval pw-matrix-group-start">Approval</th>
                      <th className="pw-matrix-sub is-revision">Revision</th>
                      <th className="pw-matrix-sub is-approval pw-matrix-group-start">Approval</th>
                      <th className="pw-matrix-sub is-revision">Revision</th>
                      <th className="pw-matrix-sub is-approval pw-matrix-group-start">Approval</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reviewMatrix.map((row) => {
                      const tabMap = {
                        process: 'process_dwg',
                        references: 'references',
                        '3d': '3d',
                        quotation: 'quotations',
                        materials: 'materials'
                      };
                      const targetTabId = tabMap[row.key] || 'process_dwg';
                      const renderCount = (val, kind) => (
                        <span
                          className={`pw-matrix-count ${
                            val > 0 ? (kind === 'revision' ? 'is-revision' : 'is-approval') : 'is-zero'
                          }`}
                        >
                          {val}
                        </span>
                      );
                      return (
                        <tr key={row.key} style={{ cursor: 'pointer' }}>
                          <td onClick={() => setPendingModal({ type: 'Approval', category: row.label, tabId: targetTabId })}>
                            {row.label}
                          </td>
                          <td className="pw-matrix-group-start" onClick={() => setPendingModal({ type: 'Approval', category: row.label, tabId: targetTabId })}>
                            {renderCount(row.officeApproval, 'approval')}
                          </td>
                          <td onClick={() => setPendingModal({ type: 'Revision', category: row.label, tabId: targetTabId })}>
                            {renderCount(row.officeRevision, 'revision')}
                          </td>
                          <td className="pw-matrix-group-start" onClick={() => setPendingModal({ type: 'Approval', category: row.label, tabId: targetTabId })}>
                            {renderCount(row.clientApproval, 'approval')}
                          </td>
                          <td onClick={() => setPendingModal({ type: 'Revision', category: row.label, tabId: targetTabId })}>
                            {renderCount(row.clientRevision, 'revision')}
                          </td>
                          <td className="pw-matrix-group-start" onClick={() => setPendingModal({ type: 'Approval', category: row.label, tabId: targetTabId })}>
                            {renderCount(row.finalApproval, 'approval')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Task Type - Log */}
            <div className="pw-panel-card">
              <div className="pw-panel-header">
                <h3 className="pw-panel-title">Task Type - Log</h3>
                <div className="pw-range-toggle">
                  <button
                    type="button"
                    className={`pw-range-btn ${chartRange === 'all' ? 'is-active' : ''}`}
                    onClick={() => setChartRange('all')}
                  >
                    All Tasks
                  </button>
                  <button
                    type="button"
                    className={`pw-range-btn ${chartRange === 'today' ? 'is-active' : ''}`}
                    onClick={() => setChartRange('today')}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    className={`pw-range-btn ${chartRange === 'last_15' ? 'is-active' : ''}`}
                    onClick={() => setChartRange('last_15')}
                  >
                    Last 15 Days
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '6px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                  {[
                    { label: 'To Do', val: chartLogStats.TODO, color: '#9A8F83', bg: 'rgba(154,143,131,0.12)' },
                    { label: 'In Progress', val: chartLogStats.IN_PROGRESS, color: '#B89A74', bg: 'rgba(184,154,116,0.14)' },
                    { label: 'In Review', val: chartLogStats.IN_REVIEW, color: '#B08D57', bg: 'rgba(176,141,87,0.14)' },
                    { label: 'Completed', val: chartLogStats.DONE, color: '#2F6B45', bg: 'rgba(47,107,69,0.12)' }
                  ].map((item) => {
                    const pct = chartLogStats.total > 0 ? Math.round((item.val / chartLogStats.total) * 100) : 0;
                    return (
                      <div
                        key={item.label}
                        style={{
                          background: '#FAF7F2',
                          borderRadius: '10px',
                          padding: '13px 15px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 600, color: '#5A524A' }}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                            {item.label}
                          </span>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: item.color, background: item.bg, padding: '2px 7px', borderRadius: '6px' }}>
                            {pct}%
                          </span>
                        </div>
                        <div style={{ fontSize: '24px', fontWeight: 700, color: '#1E1A17', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                          {item.val}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: '11.5px', color: '#7B6F62', display: 'flex', justifyContent: 'space-between', paddingTop: '2px' }}>
                  <span>
                    Showing {chartRange === 'all' ? 'all project' : chartRange === 'today' ? "today's" : 'last 15 days'} task activity
                  </span>
                  <strong>{chartLogStats.total} of {tasks.length} total</strong>
                </div>
                {(projectTime || tasks.length > 0) && (() => {
                  const reportMinutes =
                    projectTime?.totalMinutes ??
                    projectTime?.summary?.totalMinutes ??
                    projectTime?.minutes ??
                    (Array.isArray(projectTime?.items)
                      ? projectTime.items.reduce((sum, item) => sum + Number(item.minutes || item.totalMinutes || 0), 0)
                      : 0);
                  const fallbackTaskMinutes = tasks.reduce((sum, t) => sum + Number(t.loggedMinutes || 0), 0);
                  const totalMinutes = Number(reportMinutes || fallbackTaskMinutes || 0);
                  return (
                    <div style={{ marginTop: '6px', padding: '10px 12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '8px', fontSize: '12px', color: '#7B6F62', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Total Project Time Logged:</span>
                      <strong style={{ color: '#1E1A17' }}>
                        {(totalMinutes / 60).toFixed(1)} hrs
                      </strong>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: PROJECT TASKS */}
      {activeTab === 'task' && (() => {
        const formatLabel = (val) => {
          const clean = String(val || '').replace(/_/g, ' ').toLowerCase();
          return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '—';
        };
        const statusTabs = [
          { key: 'ALL', label: 'All' },
          { key: 'TODO', label: 'To do' },
          { key: 'IN_PROGRESS', label: 'In progress' },
          { key: 'IN_REVIEW', label: 'In review' },
          { key: 'DONE', label: 'Done' }
        ];
        return (
          <div className="pw-panel-card pw-tasks-card">
            <div className="pw-tasks-header">
              <div className="pw-tasks-title-group">
                <h3 className="pw-panel-title">Project Tasks</h3>
                <span className="pw-tasks-count">{filteredTasks.length}</span>
              </div>

              <div className="pw-tasks-controls">
                <div className="pw-tasks-seg" role="tablist" aria-label="Filter tasks by status">
                  {statusTabs.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      className={`pw-tasks-seg-btn ${taskStatusChip === key ? 'is-active' : ''}`}
                      onClick={() => setTaskStatusChip(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateTaskOpen(true)}>
                  Add Task
                </Button>
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="pw-widget-empty" style={{ padding: '2.5rem' }}>
                No tasks match this filter for {project?.name || 'this project'}.
              </div>
            ) : (
              <div className="pw-tasks-table-wrap">
                <table className="pw-tasks-table">
                  <thead>
                    <tr>
                      <th style={{ width: '42%' }}>Task</th>
                      <th style={{ width: '14%' }}>Priority</th>
                      <th style={{ width: '16%' }}>Status</th>
                      <th style={{ width: '14%' }}>Due date</th>
                      <th style={{ width: '14%', textAlign: 'right' }}>Assignee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTasks.map((t) => {
                      const assigneeText = formatTaskAssignees(t, members) || 'Unassigned';
                      const prUpper = String(t.priority || 'MEDIUM').toUpperCase();
                      const stUpper = String(t.status || 'TODO').toUpperCase();
                      return (
                        <tr
                          key={t._id || t.id}
                          onClick={() => navigate(`${ROUTES.TASKS}?projectId=${projectId}`)}
                        >
                          <td className="pw-task-title-cell">{t.title}</td>
                          <td>
                            <Badge variant={prUpper === 'HIGH' || prUpper === 'URGENT' ? 'warning' : 'neutral'}>
                              {formatLabel(prUpper)}
                            </Badge>
                          </td>
                          <td onClick={(e) => handleCycleTaskStatus(e, t)} title="Click to advance status">
                            <Badge variant={stUpper === 'DONE' ? 'success' : stUpper === 'IN_PROGRESS' ? 'warning' : 'neutral'}>
                              {formatLabel(stUpper)}
                            </Badge>
                          </td>
                          <td className="pw-task-date-cell">
                            {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '—'}
                          </td>
                          <td className="pw-task-assignee-cell">{assigneeText}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* TABS 3-5, 7, 10: REGISTER + DRIVE BELOW (Process Dwg., GFC Dwg., AOM/MOM, Quotations, 3D) */}
      {activeTabMeta?.folderHint && activeTab !== 'site' && (() => {
        const tabRecords = registerItems.filter((r) => r.tab === activeTab);
        const q = regSearch.trim().toLowerCase();
        const filteredRecords = tabRecords.filter((r) => {
          const matchesSearch = !q || [r.code, r.title, r.area, r.stage, r.description, r.place, r.remarks]
            .some((v) => String(v || '').toLowerCase().includes(q));
          if (!matchesSearch) return false;
            if (activeTab === 'process_dwg' || activeTab === 'materials' || activeTab === 'references' || activeTab === '3d') {
            if (regFilter === 'PENDING_OFFICE') return r.officeReview === 'Pending';
            if (regFilter === 'PENDING_CLIENT') return r.clientReview === 'Pending';
            if (regFilter === 'PENDING_FINAL') return r.finalReview === 'Pending';
            if (regFilter === 'APPROVED_OFFICE') return r.officeReview === 'Approved';
            if (regFilter === 'APPROVED_CLIENT') return r.clientReview === 'Approved';
            if (regFilter === 'REVISION') return [r.officeReview, r.clientReview].includes('Revision');
          } else if (activeTab === 'gfc_dwg') {
            if (regFilter !== 'ALL' && r.workStatus !== regFilter) return false;
            if (regQcFilter !== 'ALL' && r.qcStatus !== regQcFilter) return false;
          } else if (activeTab === 'aom_mom') {
            if (regFilter !== 'ALL' && r.kind !== regFilter) return false;
          }
          return true;
        });

        const dq = driveSearch.trim().toLowerCase();
        const visibleDriveFolders = driveFolders.filter((f) => !dq || (f.name || '').toLowerCase().includes(dq));
        const visibleDriveFiles = driveFiles.filter((f) => !dq || (f.name || '').toLowerCase().includes(dq));

        const cycleProcessStatus = (id, field) => {
          const order = ['Pending', 'Approved', 'Revision'];
          persistRegisterUpdate(id, (item) => {
            const cur = item[field] || 'Pending';
            const next = order[(order.indexOf(cur) + 1) % order.length];
            return { ...item, [field]: next };
          });
        };

        const cycleGfcStatus = (id, field, order) => {
          persistRegisterUpdate(id, (item) => {
            const cur = item[field] || order[0];
            const next = order[(order.indexOf(cur) + 1) % order.length];
            return { ...item, [field]: next };
          });
        };

        const toggleMomStatus = (id) => {
          persistRegisterUpdate(id, (item) => ({
            ...item,
            status: item.status === 'Approved' ? 'Not Approved' : 'Approved'
          }));
        };

        const handleBumpRevision = (item) => {
          persistRegisterUpdate(item.id, (x) => ({
            ...x,
            rev: String(Number(x.rev || 0) + 1)
          }), 'Revision incremented');
        };

        const handleDeleteRegister = async (id) => {
          const prev = registerItems;
          setRegisterItems((list) => list.filter((x) => x.id !== id));
          try {
            await taskService.deleteTask(id);
            showToast('Entry removed from project database');
          } catch (err) {
            setRegisterItems(prev);
            showToast(extractErrorMessage(err, 'Failed to remove entry'), 'error');
          }
        };

        const openAddRegisterModal = () => {
          const prefix = activeTab === 'process_dwg' ? 'PD' : activeTab === 'gfc_dwg' ? 'GFC' : activeTab === 'aom_mom' ? 'MOM' : activeTab.toUpperCase().slice(0, 3);
          setRegForm({
            code: `${prefix}_${String(tabRecords.length + 1).padStart(3, '0')}`,
            rev: '0',
            area: 'Ground Floor',
            stage: stages[0]?.name || '01_Site Survey',
            title: '',
            description: '',
            kind: 'MOM',
            linked: '',
            place: 'Office',
            date: new Date().toISOString().slice(0, 10)
          });
          setRegModalOpen(true);
        };

        const statusClass = (val) => {
          const v = String(val || '').toLowerCase();
          if (v.includes('not')) return 'is-not-approved';
          if (v.includes('approv') || v.includes('complet')) return 'is-approved';
          if (v.includes('start')) return 'is-started';
          if (v.includes('revis') || v.includes('query')) return 'is-revision';
          return 'is-pending';
        };

        return (
          <div className="pw-reg-stack">
            {(activeTab === 'process_dwg' || activeTab === 'gfc_dwg') ? (
              <DrawingsWorkbench
                projectId={projectId}
                projectName={project?.name || ''}
                mode={activeTab === 'gfc_dwg' ? 'gfc' : 'process'}
                projectStages={stages}
              />
            ) : activeTab === 'quotations' ? (
              <ProcurementWorkbench projectId={projectId} />
            ) : (
              <>
            {/* TOP: REGISTER TABLE */}
            <div className="pw-panel-card">
              <div className="pw-reg-toolbar">
                <div className="pw-reg-toolbar-left">
                  <div className="pw-reg-search">
                    <Search size={14} color="#7B6F62" />
                    <input
                      type="text"
                      placeholder={activeTab === 'aom_mom' ? 'Search Code / Place / Remarks...' : 'Search Area / Dwg. Title / Description...'}
                      value={regSearch}
                      onChange={(e) => setRegSearch(e.target.value)}
                    />
                  </div>
                  {activeTab === 'aom_mom' && (
                    <div className="pw-reg-seg-group" role="tablist" aria-label="Filter record type">
                      {['ALL', 'AOM', 'MOM'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          className={`pw-reg-seg-btn ${regFilter === k ? 'is-active' : ''}`}
                          onClick={() => setRegFilter(k)}
                        >
                          {k === 'ALL' ? 'All' : k}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="pw-reg-toolbar-right">
                  <span className="pw-reg-count-pill">
                    Total <strong>{tabRecords.length}</strong> · Showing <strong>{filteredRecords.length}</strong>
                  </span>
                  <Button size="sm" variant="primary" icon={Plus} onClick={openAddRegisterModal}>
                    {activeTabMeta.label}
                  </Button>
                </div>
              </div>

              {/* Tab-specific Filter Chips */}
              {(activeTab === 'process_dwg' || activeTab === 'materials' || activeTab === 'references' || activeTab === '3d') && (
                <div className="pw-reg-filter-row">
                  <span className="pw-reg-filter-label">Pending:</span>
                  {[
                    { id: 'ALL', label: 'All' },
                    { id: 'PENDING_OFFICE', label: `Office (${tabRecords.filter((r) => r.officeReview === 'Pending').length})` },
                    { id: 'PENDING_CLIENT', label: `Client (${tabRecords.filter((r) => r.clientReview === 'Pending').length})` },
                    { id: 'PENDING_FINAL', label: `Final (${tabRecords.filter((r) => r.finalReview === 'Pending').length})` }
                  ].map((f) => (
                    <button key={f.id} type="button" className={`pw-status-chip ${regFilter === f.id ? 'is-active' : ''}`} onClick={() => setRegFilter(f.id)}>
                      {f.label}
                    </button>
                  ))}
                  <span className="pw-reg-filter-label" style={{ marginLeft: '8px' }}>Approved:</span>
                  {[
                    { id: 'APPROVED_OFFICE', label: `Office (${tabRecords.filter((r) => r.officeReview === 'Approved').length})` },
                    { id: 'APPROVED_CLIENT', label: `Client (${tabRecords.filter((r) => r.clientReview === 'Approved').length})` }
                  ].map((f) => (
                    <button key={f.id} type="button" className={`pw-status-chip ${regFilter === f.id ? 'is-active' : ''}`} onClick={() => setRegFilter(f.id)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {activeTab === 'gfc_dwg' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="pw-reg-filter-row">
                    <span className="pw-reg-filter-label">Work:</span>
                    {['ALL', 'Completed', 'Pending', 'Query', 'Started', 'On Hold'].map((st) => (
                      <button key={st} type="button" className={`pw-status-chip ${regFilter === st ? 'is-active' : ''}`} onClick={() => setRegFilter(st)}>
                        {st === 'ALL' ? `All (${tabRecords.length})` : `${st} (${tabRecords.filter((r) => r.workStatus === st).length})`}
                      </button>
                    ))}
                  </div>
                  <div className="pw-reg-filter-row">
                    <span className="pw-reg-filter-label">QC:</span>
                    {['ALL', 'Completed', 'Pending', 'Query'].map((st) => (
                      <button key={st} type="button" className={`pw-status-chip ${regQcFilter === st ? 'is-active' : ''}`} onClick={() => setRegQcFilter(st)}>
                        {st === 'ALL' ? `All (${tabRecords.length})` : `${st} (${tabRecords.filter((r) => r.qcStatus === st).length})`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Register Table */}
              <div className="pw-reg-table-wrap">
                <table className="pw-reg-table">
                  <thead>
                    {activeTab === 'aom_mom' ? (
                      <tr>
                        <th>Code</th>
                        <th>Date</th>
                        <th>Linked</th>
                        <th>Place</th>
                        <th>Remarks</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    ) : activeTab === 'gfc_dwg' ? (
                      <tr>
                        <th>Code</th>
                        <th>Rev.</th>
                        <th>Area</th>
                        <th>Stage</th>
                        <th>Title</th>
                        <th>Description</th>
                        <th>Date</th>
                        <th>Work</th>
                        <th>QC</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    ) : activeTab === 'materials' ? (
                      <tr>
                        <th>Type</th>
                        <th>Title</th>
                        <th>Area</th>
                        <th>Company</th>
                        <th>Finish / Model</th>
                        <th>Remarks</th>
                        <th>Office Review</th>
                        <th>Client Review</th>
                        <th>Final Review</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    ) : activeTab === 'references' || activeTab === '3d' ? (
                      <tr>
                        <th>Title / View</th>
                        <th>Area</th>
                        <th>Remarks</th>
                        <th>Office Review</th>
                        <th>Client Review</th>
                        <th>Final Review</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    ) : activeTab === 'quotations' ? (
                      <tr>
                        <th>Code</th>
                        <th>Category / Scope</th>
                        <th>Title</th>
                        <th>Remarks</th>
                        <th>Finalized</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    ) : (
                      <tr>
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
                    )}
                  </thead>
                  <tbody>
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={10} style={{ textAlign: 'center', padding: '26px', color: '#7B6F62' }}>
                          No {activeTabMeta.label} entries yet. Click &ldquo;+ {activeTabMeta.label}&rdquo; to add the first entry.
                        </td>
                      </tr>
                    ) : filteredRecords.map((r) => (
                      <tr key={r.id}>
                        {activeTab === 'aom_mom' ? (
                          <>
                            <td style={{ fontWeight: 600 }}>{r.code}</td>
                            <td>{r.date}</td>
                            <td>{r.linked || '—'}</td>
                            <td>{r.place || '—'}</td>
                            <td>{r.description || '—'}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.status)}`} onClick={() => toggleMomStatus(r.id)} title="Click to toggle status">
                                {r.status || 'Approved'}
                              </span>
                            </td>
                          </>
                        ) : activeTab === 'gfc_dwg' ? (
                          <>
                            <td style={{ fontWeight: 600 }}>{r.code}</td>
                            <td>{r.rev || '0'}</td>
                            <td>{r.area}</td>
                            <td>{r.stage}</td>
                            <td style={{ fontWeight: 600 }}>{r.title}</td>
                            <td>{r.description || '—'}</td>
                            <td>{r.date}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.workStatus)}`} onClick={() => cycleGfcStatus(r.id, 'workStatus', ['Started', 'Pending', 'Completed', 'Query', 'On Hold'])} title="Click to update Work status">
                                {r.workStatus || 'Started'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.qcStatus)}`} onClick={() => cycleGfcStatus(r.id, 'qcStatus', ['Pending', 'Completed', 'Query'])} title="Click to update QC status">
                                {r.qcStatus || 'Pending'}
                              </span>
                            </td>
                          </>
                        ) : activeTab === 'materials' ? (
                          <>
                            <td><Badge variant="neutral">{r.kind || 'Both'}</Badge></td>
                            <td style={{ fontWeight: 600 }}>{r.title}</td>
                            <td>{r.area}</td>
                            <td>{r.place || '—'}</td>
                            <td>{r.stage || '—'}</td>
                            <td>{r.description || '—'}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.officeReview)}`} onClick={() => cycleProcessStatus(r.id, 'officeReview')}>
                                {r.officeReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.clientReview)}`} onClick={() => cycleProcessStatus(r.id, 'clientReview')}>
                                {r.clientReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.finalReview)}`} onClick={() => cycleProcessStatus(r.id, 'finalReview')}>
                                {r.finalReview || 'Pending'}
                              </span>
                            </td>
                          </>
                        ) : activeTab === 'references' || activeTab === '3d' ? (
                          <>
                            <td style={{ fontWeight: 600 }}>{r.title}</td>
                            <td>{r.area}</td>
                            <td>{r.description || '—'}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.officeReview)}`} onClick={() => cycleProcessStatus(r.id, 'officeReview')}>
                                {r.officeReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.clientReview)}`} onClick={() => cycleProcessStatus(r.id, 'clientReview')}>
                                {r.clientReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.finalReview)}`} onClick={() => cycleProcessStatus(r.id, 'finalReview')}>
                                {r.finalReview || 'Pending'}
                              </span>
                            </td>
                          </>
                        ) : activeTab === 'quotations' ? (
                          <>
                            <td style={{ fontWeight: 600 }}>{r.code}</td>
                            <td>{r.stage || 'General'}</td>
                            <td style={{ fontWeight: 600 }}>{r.title}</td>
                            <td>{r.description || '—'}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.status)}`} onClick={() => toggleMomStatus(r.id)}>
                                {r.status === 'Approved' ? 'Final: Yes' : 'Final: No'}
                              </span>
                            </td>
                          </>
                        ) : (
                          <>
                            <td style={{ fontWeight: 600 }}>{r.code}</td>
                            <td>{r.rev || '0'}</td>
                            <td>{r.area}</td>
                            <td>{r.stage}</td>
                            <td style={{ fontWeight: 600 }}>{r.title}</td>
                            <td>{r.description || '—'}</td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.officeReview)}`} onClick={() => cycleProcessStatus(r.id, 'officeReview')} title="Click to cycle status">
                                {r.officeReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.clientReview)}`} onClick={() => cycleProcessStatus(r.id, 'clientReview')} title="Click to cycle status">
                                {r.clientReview || 'Pending'}
                              </span>
                            </td>
                            <td>
                              <span className={`pw-pill-status ${statusClass(r.finalReview)}`} onClick={() => cycleProcessStatus(r.id, 'finalReview')} title="Click to cycle status">
                                {r.finalReview || 'Pending'}
                              </span>
                            </td>
                          </>
                        )}
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="pw-icon-btn"
                            style={{ width: '28px', height: '28px', marginRight: '4px' }}
                            title="Bump Revision"
                            onClick={() => handleBumpRevision(r)}
                          >
                            <RotateCcw size={13} />
                          </button>
                          <button
                            type="button"
                            className="pw-icon-btn"
                            style={{ width: '28px', height: '28px' }}
                            title="Remove"
                            onClick={() => handleDeleteRegister(r.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
              </>
            )}

            {/* BOTTOM: DEDICATED DRIVE SECTION FOR REGISTER TABS & PROCESS DWG. */}
            {activeTab !== 'gfc_dwg' && activeTab !== 'quotations' && (
              <div className="pw-drive-box">
              <div className="pw-panel-header">
                <div>
                  <h3 className="pw-panel-title">{activeTabMeta.label} Drive</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '4px', fontSize: '12px', color: '#7B6F62' }}>
                    <button
                      type="button"
                      onClick={() => openDriveFolder(null)}
                      style={{ background: 'none', border: 'none', padding: 0, color: activeDriveFolderId ? '#B89A74' : '#7B6F62', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Project Root
                    </button>
                    {driveBreadcrumbs.map((bc) => (
                      <React.Fragment key={bc._id || bc.id}>
                        <span>/</span>
                        <button
                          type="button"
                          onClick={() => openDriveFolder(bc._id || bc.id)}
                          style={{ background: 'none', border: 'none', padding: 0, color: '#1E1A17', fontWeight: 600, cursor: 'pointer' }}
                        >
                          {bc.name}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className="pw-reg-search" style={{ minWidth: '210px' }}>
                    <Search size={13} color="#7B6F62" />
                    <input
                      type="text"
                      placeholder="Search file names here..."
                      value={driveSearch}
                      onChange={(e) => setDriveSearch(e.target.value)}
                    />
                  </div>
                  <Button size="sm" variant="secondary" icon={Plus} onClick={handleCreateDriveFolder}>
                    Folder
                  </Button>
                  {driveFolders.length === 0 && !activeDriveFolderId && (
                    <Button size="sm" variant="secondary" icon={Sparkles} onClick={handleApplyDriveTemplate}>
                      Apply Folder Template
                    </Button>
                  )}
                  <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleDriveUpload} />
                  <Button size="sm" variant="primary" icon={Upload} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                    {uploading ? 'Uploading...' : 'Upload'}
                  </Button>
                </div>
              </div>

              {driveLoading ? (
                <div className="pw-widget-empty" style={{ padding: '2rem' }}>Loading files from Drive...</div>
              ) : visibleDriveFolders.length === 0 && visibleDriveFiles.length === 0 ? (
                <div className="pw-drive-empty">
                  <Folder size={36} color="#C7B69E" />
                  <div style={{ fontWeight: 600, color: '#1E1A17' }}>No files in this folder yet</div>
                  <div style={{ fontSize: '12px' }}>Click &ldquo;Upload&rdquo; above to upload drawings, PDFs, or documents directly here.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {visibleDriveFolders.map((fld) => (
                    <div key={fld._id || fld.id} className="pw-widget-row" style={{ padding: '10px 14px' }} onClick={() => openDriveFolder(fld._id || fld.id)}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <Folder size={16} color="#B89A74" /> {fld.name}
                      </span>
                      <span className="pw-inline-link">
                        Open Folder <ArrowRight size={13} />
                      </span>
                    </div>
                  ))}
                  {visibleDriveFiles.map((file) => (
                    <div key={file._id || file.id} className="pw-widget-row" style={{ padding: '10px 14px', cursor: 'default' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
                        <FileText size={15} color="#7B6F62" /> {file.name}
                        <span style={{ fontSize: '11.5px', color: '#9A8F83' }}>({formatBytes(file.sizeBytes || file.size || 0)})</span>
                      </span>
                      <Button size="sm" variant="secondary" icon={Download} onClick={() => driveService.downloadFile(file._id || file.id, file.name)}>
                        Download
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 6: SITE (Photos & Visit Logs + Site Drive Below) */}
      {activeTab === 'site' && (
        <div className="pw-reg-stack">
          <div className="pw-panel-card">
            <div className="pw-panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`pw-status-chip ${siteSubTab === 'photos' ? 'is-active' : ''}`}
                  onClick={() => setSiteSubTab('photos')}
                >
                  Photos ({driveFiles.filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name || '')).length})
                </button>
                <button
                  type="button"
                  className={`pw-status-chip ${siteSubTab === 'visit-logs' ? 'is-active' : ''}`}
                  onClick={() => setSiteSubTab('visit-logs')}
                >
                  Visit Logs ({activityLogs.length + tasks.filter((t) => Array.isArray(t.tags) && t.tags.includes('SITE_VISIT')).length})
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleDriveUpload} />
                {siteSubTab === 'photos' ? (
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                    Site Photos
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={Plus}
                    onClick={() => {
                      setVisitForm({ date: toLocalYmd(new Date()), title: '', remarks: '' });
                      setVisitModalOpen(true);
                    }}
                  >
                    Visit Log
                  </Button>
                )}
                <Button size="sm" variant="secondary" icon={RefreshCw} onClick={refreshSiteTab}>
                  Refresh
                </Button>
              </div>
            </div>
            {project?.site && (
              <div style={{ padding: '12px 14px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={15} color="#B89A74" />
                  {[project.site.line1 || project.site.address, project.site.city, project.site.state].filter(Boolean).join(', ') || 'Site address not set'}
                </span>
                {project.site.mapLink && (
                  <a href={project.site.mapLink} target="_blank" rel="noreferrer" className="pw-inline-link">
                    Open Google Maps <ExternalLink size={13} />
                  </a>
                )}
              </div>
            )}
            {siteSubTab === 'visit-logs' ? (
              (() => {
                const visitTasks = tasks
                  .filter((t) => Array.isArray(t.tags) && t.tags.includes('SITE_VISIT'))
                  .map((t) => {
                    const rawDesc = String(t.description || '');
                    const markerIdx = rawDesc.indexOf('__SITE_LOG__:');
                    return {
                      _id: t._id || t.id,
                      action: t.title,
                      description: markerIdx >= 0 ? rawDesc.slice(0, markerIdx).trim() : rawDesc,
                      createdAt: t.dueDate || t.createdAt
                    };
                  });
                const combinedLogs = [...visitTasks, ...activityLogs];
                return combinedLogs.length === 0 ? (
                  <div className="pw-widget-empty" style={{ padding: '2rem' }}>No site visit logs recorded yet. Click &ldquo;+ Visit Log&rdquo; to record one.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {combinedLogs.map((act, i) => (
                      <div key={act._id || act.id || i} className="pw-widget-row" style={{ padding: '10px 14px', cursor: 'default' }}>
                        <div>
                          <strong style={{ color: '#1E1A17' }}>{act.action || act.event || 'Site Visit Update'}</strong>
                          <div style={{ color: '#7B6F62', fontSize: '12px' }}>{act.description || act.message || ''}</div>
                        </div>
                        <span style={{ fontSize: '11.5px', color: '#7B6F62', whiteSpace: 'nowrap' }}>
                          {act.createdAt ? new Date(act.createdAt).toLocaleDateString('en-IN') : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()
            ) : (
              (() => {
                const sitePhotos = driveFiles.filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name || ''));
                return sitePhotos.length === 0 ? (
                  <div className="pw-widget-empty" style={{ padding: '2rem' }}>
                    No site photos uploaded yet. Click &ldquo;Site Photos&rdquo; or Upload below.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
                    {sitePhotos.map((file) => (
                      <SitePhotoThumb key={file._id || file.id} file={file} />
                    ))}
                  </div>
                );
              })()
            )}
          </div>

          {/* SITE DRIVE BELOW */}
          <div className="pw-drive-box">
            <div className="pw-panel-header">
              <div>
                <h3 className="pw-panel-title">{siteSubTab === 'photos' ? 'Photos Drive' : 'Visit Logs Drive'}</h3>
                <span style={{ fontSize: '12px', color: '#7B6F62' }}>Site media &amp; field documents</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <Button size="sm" variant="secondary" icon={Plus} onClick={handleCreateDriveFolder}>Folder</Button>
                <Button size="sm" variant="primary" icon={Upload} onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Upload'}
                </Button>
              </div>
            </div>
            {driveFiles.length === 0 && driveFolders.length === 0 ? (
              <div className="pw-drive-empty">
                <Folder size={34} color="#C7B69E" />
                <div style={{ fontWeight: 600, color: '#1E1A17' }}>No files in Site Drive yet</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {driveFolders.map((fld) => (
                  <div key={fld._id || fld.id} className="pw-widget-row" style={{ padding: '10px 14px' }} onClick={() => openDriveFolder(fld._id || fld.id)}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <Folder size={16} color="#B89A74" /> {fld.name}
                    </span>
                    <span className="pw-inline-link">
                      Open Folder <ArrowRight size={13} />
                    </span>
                  </div>
                ))}
                {driveFiles.map((file) => (
                  <div key={file._id || file.id} className="pw-widget-row" style={{ padding: '10px 14px', cursor: 'default' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
                      <FileText size={15} color="#7B6F62" /> {file.name}
                      <span style={{ fontSize: '11.5px', color: '#9A8F83' }}>({formatBytes(file.sizeBytes || file.size || 0)})</span>
                    </span>
                    <Button size="sm" variant="secondary" icon={Download} onClick={() => driveService.downloadFile(file._id || file.id, file.name)}>
                      Download
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 11: PROJECT CHAT (Studio Internal + Firm <-> Client Portal) */}
      {activeTab === 'chat' && (
        <div className="pw-panel-card">
          <div className="pw-panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <h3 className="pw-panel-title">
              {chatMode === 'client' ? 'Client Portal Discussion' : 'Studio Project Discussion'}
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {chatMode === 'client' && (
                <button
                  type="button"
                  onClick={async () => {
                    const nextEnabled = !(project?.clientPortalEnabled ?? true);
                    try {
                      await projectService.setClientPortalVisibility(projectId, nextEnabled);
                      setProject((prev) => (prev ? { ...prev, clientPortalEnabled: nextEnabled } : prev));
                      showToast(nextEnabled ? 'Client Portal enabled for this project' : 'Client Portal hidden for this project');
                    } catch (err) {
                      showToast(extractErrorMessage(err, 'Failed to update client portal visibility'), 'error');
                    }
                  }}
                  style={{
                    border: '1px solid #E5DFD5',
                    borderRadius: '8px',
                    padding: '5px 10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: (project?.clientPortalEnabled ?? true) ? '#EAF7EF' : '#FAF8F5',
                    color: (project?.clientPortalEnabled ?? true) ? '#145E36' : '#7B6F62'
                  }}
                >
                  Portal: {(project?.clientPortalEnabled ?? true) ? 'Visible' : 'Hidden'}
                </button>
              )}
              <div style={{ display: 'inline-flex', background: '#FAF8F5', border: '1px solid #E5DFD5', borderRadius: '8px', padding: '3px', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setChatMode('studio')}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: chatMode === 'studio' ? '#FFFFFF' : 'transparent',
                  color: chatMode === 'studio' ? '#1E1A17' : '#7B6F62'
                }}
              >
                Internal Studio Chat
              </button>
              <button
                type="button"
                onClick={() => setChatMode('client')}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: chatMode === 'client' ? '#FFFFFF' : 'transparent',
                  color: chatMode === 'client' ? '#18794E' : '#7B6F62'
                }}
              >
                Client Portal Chat
              </button>
              </div>
            </div>
          </div>
          <div className="pw-chat-messages">
            {chatMessages.length === 0 ? (
              <div className="pw-widget-empty">
                {chatMode === 'client'
                  ? 'No messages in the Client Portal thread yet. Message your linked client below.'
                  : 'No messages in this project thread yet. Start the conversation below!'}
              </div>
            ) : (
              chatMessages.map((msg, idx) => {
                const mId = msg._id || msg.id;
                return (
                  <div key={mId || idx} className="pw-chat-bubble">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#7B6F62', marginBottom: '4px' }}>
                      <strong style={{ color: '#1E1A17' }}>
                        {msg.sender?.name || msg.senderName || msg.authorName || (String(msg.senderType || '').toUpperCase() === 'CLIENT' ? 'Client' : 'Team Member')}
                      </strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>{msg.createdAt ? new Date(msg.createdAt).toLocaleString('en-IN') : 'Just now'}</span>
                        {chatMode === 'client' && mId && (
                          <button
                            type="button"
                            onClick={() => handleDeleteClientChatMsg(mId)}
                            title="Delete message"
                            style={{ border: 'none', background: 'transparent', color: '#B5483A', cursor: 'pointer', padding: 0 }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: '13px', color: '#1E1A17' }}>{msg.content || msg.text || msg.body}</div>
                  </div>
                );
              })
            )}
          </div>
          <form onSubmit={handleSendChat} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleDriveUpload} />
            <Button
              type="button"
              variant="secondary"
              icon={Upload}
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title="Upload file to Project Drive"
            >
              {uploading ? '...' : 'File'}
            </Button>
            <input
              type="text"
              className="pw-chat-input"
              placeholder={chatMode === 'client' ? 'Write a message to your client...' : 'Write a message to the project team...'}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <Button type="submit" variant="primary" icon={Send} disabled={!chatInput.trim() || sendingChat}>
              Send
            </Button>
          </form>
        </div>
      )}

      {/* TAB 12: DIRECTORY (ACVC Partners Financial Table + Client & Members) */}
      {activeTab === 'directory' && (
        <div className="pw-reg-stack">
          <div className="pw-panel-card">
            <div className="pw-reg-toolbar">
              <div>
                <h3 className="pw-panel-title">Project ACVC Directory ({partners.length})</h3>
                <span style={{ fontSize: '12px', color: '#7B6F62' }}>
                  Client: <strong>{project?.client?.name || 'Private Client'}</strong> • Team Members: <strong>{members.length}</strong>
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <Button size="sm" variant="primary" icon={Plus} onClick={handleOpenPartnerModal}>
                  Link ACVC
                </Button>
                <Button size="sm" variant="secondary" icon={ExternalLink} onClick={() => navigate(ROUTES.DIRECTORY)}>
                  Directory
                </Button>
                <Button size="sm" variant="secondary" icon={Share2} onClick={async () => {
                  try {
                    const res = await projectService.shareSite(projectId, { channel: 'whatsapp' });
                    if (res?.url) window.open(res.url, '_blank');
                    else showToast('Site details ready to share');
                  } catch {
                    showToast('Set site details in Edit Project first', 'info');
                  }
                }}>
                  Share Site
                </Button>
              </div>
            </div>

            <div className="pw-reg-table-wrap">
              <table className="pw-reg-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Type / Role</th>
                    <th>Company</th>
                    <th>Name</th>
                    <th>Mobile</th>
                    <th>Approved Amt.</th>
                    <th>Bill Amt.</th>
                    <th>Paid Amt.</th>
                    <th>Balance Amt.</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: '#FAF8F5', fontWeight: 700 }}>
                    <td colSpan={5}>Total :</td>
                    <td>₹{partners.reduce((s, pp) => s + Number(pp.approvedAmount || 0), 0).toFixed(2)}</td>
                    <td>₹{partners.reduce((s, pp) => s + Number(pp.billAmount || 0), 0).toFixed(2)}</td>
                    <td>₹{partners.reduce((s, pp) => s + Number(pp.paidAmount || 0), 0).toFixed(2)}</td>
                    <td>₹{partners.reduce((s, pp) => s + Number((pp.approvedAmount || 0) - (pp.paidAmount || 0)), 0).toFixed(2)}</td>
                  </tr>
                  {partners.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '24px', color: '#7B6F62' }}>
                        No ACVC partners linked to this project yet. Click &ldquo;+ ACVC&rdquo; to associate partners.
                      </td>
                    </tr>
                  ) : (
                    partners.map((pp) => {
                      const pData = pp.partnerId || pp.partner || {};
                      const phone = pData.phones?.[0]?.number || pData.phone || '—';
                      const appAmt = Number(pp.approvedAmount || 0);
                      const billAmt = Number(pp.billAmount || 0);
                      const paidAmt = Number(pp.paidAmount || 0);
                      return (
                        <tr key={pData._id || pData.id || pp._id}>
                          <td><Badge variant="neutral">{pData.acvcCategoryId?.name || 'Agency'}</Badge></td>
                          <td>{pp.role || 'Consultant'}</td>
                          <td style={{ fontWeight: 600 }}>{pData.companyName || pData.name || '—'}</td>
                          <td>{pData.name || '—'}</td>
                          <td>{phone}</td>
                          <td>₹{appAmt.toFixed(2)}</td>
                          <td>₹{billAmt.toFixed(2)}</td>
                          <td>₹{paidAmt.toFixed(2)}</td>
                          <td>₹{(appAmt - paidAmt).toFixed(2)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Info Drawer (i button): Stages & Project Specs */}
      <Drawer
        isOpen={infoDrawerOpen}
        onClose={() => setInfoDrawerOpen(false)}
        title={project?.name || 'Project Details'}
        subtitle={`${project?.projectCode || ''} • ${project?.progress?.percent ?? 0}% Complete`}
        width="480px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ padding: '14px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px', fontSize: '12.5px' }}>
            <div>
              <div style={{ color: '#7B6F62', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Client</div>
              <div style={{ fontWeight: 600, color: '#1E1A17' }}>{project?.client?.name || 'Private Client'}</div>
            </div>
            <div>
              <div style={{ color: '#7B6F62', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status / Priority</div>
              <div style={{ fontWeight: 600, color: '#1E1A17' }}>{project?.status || 'NOT_STARTED'} • {project?.priority || 'MEDIUM'}</div>
            </div>
            <div>
              <div style={{ color: '#7B6F62', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Budget</div>
              <div style={{ fontWeight: 600, color: '#1E1A17' }}>
                {project?.budgetPaise ? `₹${(project.budgetPaise / 100).toLocaleString('en-IN')}` : '—'}
              </div>
            </div>
            <div>
              <div style={{ color: '#7B6F62', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Area</div>
              <div style={{ fontWeight: 600, color: '#1E1A17' }}>
                {project?.area?.value ? `${project.area.value} ${project.area.unit || 'SQFT'}` : '—'}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ color: '#7B6F62', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Site Location</div>
              <div style={{ fontWeight: 500, color: '#1E1A17' }}>
                {[project?.site?.line1, project?.site?.city, project?.site?.state].filter(Boolean).join(', ') || 'Not specified'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Users size={15} color="#B89A74" /> Team Members ({members.length})
            </h4>
            {members.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: '#7B6F62' }}>No team members assigned yet.</div>
            ) : (
              members.map((m, idx) => {
                const u = m.userId || m.user || m;
                const label = u?.name || [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.email || 'Member';
                return (
                  <div key={u?._id || u?.id || idx} className="pw-widget-row" style={{ padding: '8px 12px', cursor: 'default' }}>
                    <span style={{ fontWeight: 600 }}>{label}</span>
                    <Badge variant="neutral">{m.role || 'Member'}</Badge>
                  </div>
                );
              })
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={15} color="#B89A74" /> Architectural Stages ({stages.length})
              </h4>
              {stages.length === 0 && (
                <Button size="sm" variant="secondary" onClick={async () => {
                  await projectService.applyDefaultStages(projectId);
                  loadWorkspace();
                  showToast('Default stages applied');
                }}>
                  Apply Default Stages
                </Button>
              )}
            </div>
            {stages.map((st) => (
              <div
                key={st._id || st.id}
                className="pw-widget-row"
                style={{ padding: '10px 12px' }}
                onClick={() => handleToggleStageStatus(st)}
              >
                <span style={{ fontWeight: 600 }}>{st.name}</span>
                <Badge variant={(st.status === 'DONE' || st.status === 'COMPLETED') ? 'success' : 'neutral'}>{st.status || 'NOT_STARTED'}</Badge>
              </div>
            ))}
          </div>
        </div>
      </Drawer>

      {/* Modals */}
      <ProjectModal
        isOpen={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        projectToEdit={project}
        onSaved={loadWorkspace}
      />
      <TaskModal
        isOpen={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        onSaved={loadWorkspace}
        defaultProjectId={projectId}
      />
      <Modal
        isOpen={Boolean(pendingModal)}
        onClose={() => setPendingModal(null)}
        title={`${pendingModal?.type === 'Revision' ? 'Revision Request' : 'Pending Approval'} — ${pendingModal?.category || ''}`}
        size="lg"
      >
        {pendingModal && (() => {
          const matrixRow = reviewMatrix.find((row) => row.tabId === pendingModal.tabId);
          const matchingRegs = matrixRow?.matchingRegs || [];
          const matchingTasks = matrixRow?.matchingTasks || [];
          const isRev = pendingModal.type === 'Revision';

          const officeCount = isRev
            ? (matrixRow?.officeRevision ?? 0)
            : (matrixRow?.officeApproval ?? 0);
          const clientCount = isRev
            ? (matrixRow?.clientRevision ?? 0)
            : (matrixRow?.clientApproval ?? 0);
          const finalCount = isRev ? 0 : (matrixRow?.finalApproval ?? 0);
          const totalCount = officeCount + clientCount + finalCount;

          const itemizedRegs = matchingRegs.filter((r) => {
            if (pendingModal.tabId === 'process_dwg') {
              const st = String(r.status || '').toUpperCase();
              return isRev ? st === 'REVISE' : ['WIP', 'ISSUED_FOR_REVIEW'].includes(st);
            }
            if (pendingModal.tabId === 'quotations') {
              const st = String(r.status || '').toUpperCase();
              return isRev ? st.includes('REV') : ['DRAFT', 'OPEN'].includes(st);
            }
            return isRev
              ? [r.officeReview, r.clientReview, r.finalReview].includes('Revision')
              : [r.officeReview, r.clientReview, r.finalReview].includes('Pending');
          });
          const itemizedTasks = matchingTasks.filter((t) =>
            isRev
              ? (t.tags || []).some((tg) => String(tg).toLowerCase().includes('rev')) && t.status !== 'DONE'
              : ['TODO', 'IN_PROGRESS', 'IN_REVIEW'].includes(t.status)
          );
          const combinedItems = [
            ...itemizedRegs.map((r) => {
              if (pendingModal.tabId === 'process_dwg') {
                return {
                  id: r._id || r.id,
                  code: r.drawingNumber || r.code || 'DWG',
                  title: r.title || r.name || 'Drawing Sheet',
                  stage: r.discipline || r.stageName || '—',
                  statusText: r.status || 'WIP',
                  targetTab: 'process_dwg'
                };
              }
              if (pendingModal.tabId === 'quotations') {
                return {
                  id: r._id || r.id,
                  code: r.rfqCode || r.code || 'RFQ',
                  title: r.title || r.scopeSummary || 'Tender / RFQ',
                  stage: r.category || 'Procurement',
                  statusText: r.status || 'OPEN',
                  targetTab: 'quotations'
                };
              }
              return {
                id: r.id,
                code: r.code || '—',
                title: r.title,
                stage: r.stage || r.area || '—',
                statusText: `O: ${r.officeReview} · C: ${r.clientReview} · F: ${r.finalReview}`,
                targetTab: r.tab || pendingModal.tabId
              };
            }),
            ...itemizedTasks.map((t) => ({
              id: t._id || t.id,
              code: 'TASK',
              title: t.title,
              stage: t.priority || 'MEDIUM',
              statusText: t.status,
              targetTab: 'task'
            }))
          ];
          const hasRows = totalCount > 0 || combinedItems.length > 0;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="pw-pending-toolbar">
                <div className="pw-pending-counts">
                  <span>Total Pending Items: <strong>{combinedItems.length || totalCount}</strong></span>
                  <span className="pw-pending-sep">|</span>
                  <span>Current Records: <strong>{combinedItems.length}</strong></span>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const tId = pendingModal.tabId;
                    setPendingModal(null);
                    handleTabChange(tId);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    Open {pendingModal.category}
                    <ArrowRight size={14} />
                  </span>
                </Button>
              </div>
              <div className="pw-reg-table-wrap">
                <table className="pw-reg-table pw-pending-table">
                  <thead>
                    <tr>
                      <th>Project Code</th>
                      <th>Project Title</th>
                      <th>Clients</th>
                      <th className="pw-col-num">Office</th>
                      <th className="pw-col-num">Client</th>
                      <th className="pw-col-num">Final</th>
                      <th className="pw-col-num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!hasRows ? (
                      <tr>
                        <td colSpan={7} className="pw-pending-empty-cell">
                          <div className="pw-pending-empty">
                            <div className="pw-pending-empty-badge">
                              {isRev ? (
                                <FolderOpen size={24} strokeWidth={1.75} />
                              ) : (
                                <FileCheck2 size={24} strokeWidth={1.75} />
                              )}
                            </div>
                            <div className="pw-pending-empty-title">
                              No Pending {pendingModal.type} Records Found
                            </div>
                            <div className="pw-pending-empty-sub">
                              All {pendingModal.category?.toLowerCase()} records for this project are currently up to date.
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          const tId = pendingModal.tabId;
                          setPendingModal(null);
                          handleTabChange(tId);
                        }}
                      >
                        <td style={{ fontWeight: 600 }}>{project?.projectCode || project?.code || 'PRJ'}</td>
                        <td style={{ fontWeight: 600 }}>{project?.name || 'Project'}</td>
                        <td>{project?.client?.name || 'Private Client'}</td>
                        <td className="pw-col-num">{officeCount}</td>
                        <td className="pw-col-num">{clientCount}</td>
                        <td className="pw-col-num">{finalCount}</td>
                        <td className="pw-col-num"><strong>{totalCount}</strong></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {combinedItems.length > 0 && (
                <div className="pw-reg-table-wrap">
                  <table className="pw-reg-table">
                    <thead>
                      <tr>
                        <th>Code / Type</th>
                        <th>Item Title</th>
                        <th>Stage / Area</th>
                        <th>Status Breakdown</th>
                      </tr>
                    </thead>
                    <tbody>
                      {combinedItems.map((it) => (
                        <tr
                          key={it.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setPendingModal(null);
                            handleTabChange(it.targetTab);
                          }}
                        >
                          <td style={{ fontWeight: 600 }}>{it.code}</td>
                          <td style={{ fontWeight: 600 }}>{it.title}</td>
                          <td>{it.stage}</td>
                          <td><Badge variant="neutral">{it.statusText}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
      <Modal
        isOpen={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Create New Folder"
        size="sm"
      >
        <form onSubmit={handleSubmitNewFolder} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '6px' }}>
              Folder Name
            </label>
            <input
              type="text"
              autoFocus
              required
              placeholder="Enter deliverable or item title"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #E5DFD5',
                borderRadius: '8px',
                background: '#FAF8F5',
                color: '#1E1A17',
                fontSize: '13.5px',
                outline: 'none'
              }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setFolderModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!newFolderName.trim()}>
              Create Folder
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        title={`Add ${activeTabMeta?.label || 'Entry'}`}
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingReg) return;
            const draftEntry = {
              tab: activeTab,
              code: regForm.code.trim(),
              rev: regForm.rev || '0',
              area: regForm.area.trim(),
              stage: regForm.stage.trim(),
              title: regForm.title.trim() || regForm.code.trim(),
              description: regForm.description.trim(),
              kind: regForm.kind,
              linked: regForm.linked.trim(),
              place: regForm.place.trim(),
              date: regForm.date,
              officeReview: 'Pending',
              clientReview: 'Pending',
              finalReview: 'Pending',
              workStatus: 'Started',
              qcStatus: 'Pending',
              status: activeTab === 'aom_mom' || activeTab === 'quotations' ? 'Approved' : 'Not Approved'
            };
            setSavingReg(true);
            try {
              const payload = buildRegisterTaskPayload(draftEntry, stages);
              const created = await taskService.createProjectTask(projectId, payload);
              const desiredStatus = computeRegisterTaskStatus(draftEntry);
              const createdId = created?._id || created?.id;
              if (createdId && desiredStatus !== 'TODO') {
                await taskService.updateTaskStatus(createdId, 'IN_PROGRESS').catch(() => {});
                if (desiredStatus !== 'IN_PROGRESS') {
                  await taskService.updateTaskStatus(createdId, desiredStatus).catch(() => {});
                }
              }
              const parsedCreated = parseRegisterFromTask({ ...(created || {}), ...payload, _id: createdId, status: desiredStatus });
              if (parsedCreated) {
                setRegisterItems((prev) => [parsedCreated, ...prev]);
              }
              setRegModalOpen(false);
              showToast(`${activeTabMeta?.label || 'Entry'} saved to database`);
            } catch (err) {
              showToast(extractErrorMessage(err, 'Failed to save entry'), 'error');
            } finally {
              setSavingReg(false);
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Code</label>
              <input value={regForm.code} onChange={(e) => setRegForm((f) => ({ ...f, code: e.target.value }))} required style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
            </div>
            <div>
              {activeTab === 'aom_mom' ? (
                <Select
                  label="Type"
                  size="sm"
                  value={regForm.kind}
                  onChange={(e) => setRegForm((f) => ({ ...f, kind: e.target.value }))}
                  options={[
                    { value: 'MOM', label: 'MOM' },
                    { value: 'AOM', label: 'AOM' }
                  ]}
                />
              ) : (
                <>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Area / Floor</label>
                  <input value={regForm.area} onChange={(e) => setRegForm((f) => ({ ...f, area: e.target.value }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
                </>
              )}
            </div>
          </div>
          {activeTab === 'aom_mom' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Place</label>
                <input value={regForm.place} onChange={(e) => setRegForm((f) => ({ ...f, place: e.target.value }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Date</label>
                <input type="date" value={regForm.date} onChange={(e) => setRegForm((f) => ({ ...f, date: e.target.value }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Stage</label>
                <input value={regForm.stage} onChange={(e) => setRegForm((f) => ({ ...f, stage: e.target.value }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>Title</label>
                <input value={regForm.title} onChange={(e) => setRegForm((f) => ({ ...f, title: e.target.value }))} required placeholder="Enter folder name" style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600, color: '#5A524A' }}>{activeTab === 'aom_mom' ? 'Remarks' : 'Description'}</label>
            <input value={regForm.description} onChange={(e) => setRegForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional notes..." style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <Button type="button" variant="secondary" onClick={() => setRegModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={savingReg}>{savingReg ? 'Saving...' : 'Save Entry'}</Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={partnerModalOpen}
        onClose={() => setPartnerModalOpen(false)}
        title="Link ACVC Partner to Project"
        size="md"
      >
        <form onSubmit={handleLinkPartnerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Select
            label="Select ACVC Partner *"
            value={partnerLinkForm.partnerId}
            onChange={(e) => setPartnerLinkForm((f) => ({ ...f, partnerId: e.target.value }))}
            placeholder="Choose a vendor / consultant..."
            options={[
              { value: '', label: 'Choose a vendor / consultant...' },
              ...directoryPartners.map((p) => ({
                value: p._id || p.id,
                label: [p.companyName, p.name].filter(Boolean).join(' • ') || 'Partner',
                sublabel: p.acvcCategoryId?.name || null
              }))
            ]}
            required
          />
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>
              Project Role
            </label>
            <input
              value={partnerLinkForm.role}
              onChange={(e) => setPartnerLinkForm((f) => ({ ...f, role: e.target.value }))}
              placeholder="Enter role on project"
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>
              Notes
            </label>
            <input
              value={partnerLinkForm.note}
              onChange={(e) => setPartnerLinkForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="Scope or contract remarks..."
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <Button type="button" variant="secondary" onClick={() => setPartnerModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={linkingPartner || !partnerLinkForm.partnerId}>
              {linkingPartner ? 'Linking...' : 'Link Partner'}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={visitModalOpen}
        onClose={() => setVisitModalOpen(false)}
        title="Record Site Visit Log"
        size="md"
      >
        <form onSubmit={handleSaveVisitLog} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>Visit Date</label>
              <input
                type="date"
                required
                value={visitForm.date}
                onChange={(e) => setVisitForm((f) => ({ ...f, date: e.target.value }))}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>Visit Summary</label>
              <input
                required
                value={visitForm.title}
                onChange={(e) => setVisitForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Enter visit summary"
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }}
              />
            </div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>Site Observations &amp; Remarks</label>
            <input
              value={visitForm.remarks}
              onChange={(e) => setVisitForm((f) => ({ ...f, remarks: e.target.value }))}
              placeholder="Observations, contractor instructions, follow-ups..."
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #E5DFD5', borderRadius: '8px' }}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <Button type="button" variant="secondary" onClick={() => setVisitModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={savingVisit}>{savingVisit ? 'Saving...' : 'Save Visit Log'}</Button>
          </div>
        </form>
      </Modal>
        </>
      )}
    </div>
  );
}

export default ProjectWorkspacePage;
