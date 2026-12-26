import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Filter,
  Search,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Plus,
  Eye,
  Edit,
  Trash2,
  Copy,
  Check,
  FileText,
  Layers,
  Users,
  Download,
  RotateCcw,
  AlertTriangle,
  Clock,
  CheckCircle2,
  PauseCircle,
  Archive,
  Sparkles,
  ShieldCheck,
  Building,
  Building2,
  Link2,
  Unlink,
  Sliders,
  Calendar,
  IndianRupee,
  MapPin,
  Tag,
  ArrowRight,
  ArrowLeft,
  User,
  Phone,
  Mail,
  Sun,
  HardHat,
  Wrench,
  Ruler,
  Camera,
  ClipboardList,
  FolderKanban,
  Image as ImageIcon
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { directoryService } from '../../services/directoryService';
import { masterService } from '../../services/masterService';
import { teamService } from '../../services/teamService';
import { logService } from '../../services/logService';
import { driveService } from '../../services/driveService';
import { normalizeFileForUpload } from '../../utils/fileSignature';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { DatePicker } from '../../components/common/DatePicker/DatePicker';
import { useAuth } from '../../hooks/useAuth';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { ProjectModal } from '../../components/projects/ProjectModal/ProjectModal';
import './ProjectsPage.css';
import { extractErrorMessage } from '../../utils/errorHandler';
import {
  extractPhoneDigits10,
  formatPhoneE164India,
  validatePhone,
  validateEmail,
  validatePincode,
  validateGSTIN
} from '../../utils/validators';
import { useConfirm } from '../../context/ConfirmationContext';
import { buildExcelCsv, downloadCsvString, downloadExcelWorkbook } from '../../utils/csvExport';

// Helper to extract clean rupee value from any project object representation or numeric value
const extractBudgetRupees = (projOrVal) => {
  if (projOrVal == null) return 0;
  if (typeof projOrVal === 'number') {
    return projOrVal > 0 ? (projOrVal >= 10000000 && projOrVal % 100 === 0 ? projOrVal / 100 : projOrVal / 100) : 0;
  }
  if (typeof projOrVal === 'string') {
    const clean = projOrVal.replace(/[^0-9.]/g, '');
    const num = Number(clean);
    return isNaN(num) ? 0 : num;
  }
  // If passed project record object
  if (projOrVal.budgetPaise != null && !isNaN(projOrVal.budgetPaise) && Number(projOrVal.budgetPaise) > 0) {
    return Number(projOrVal.budgetPaise) / 100;
  }
  if (projOrVal.budgetRupees != null && !isNaN(projOrVal.budgetRupees) && Number(projOrVal.budgetRupees) > 0) {
    return Number(projOrVal.budgetRupees);
  }
  if (projOrVal.budget != null && !isNaN(projOrVal.budget) && Number(projOrVal.budget) > 0) {
    const b = Number(projOrVal.budget);
    return b >= 10000000 && b % 100 === 0 ? b / 100 : b;
  }
  if (projOrVal.budgetAmount != null && !isNaN(projOrVal.budgetAmount) && Number(projOrVal.budgetAmount) > 0) {
    return Number(projOrVal.budgetAmount);
  }
  if (projOrVal.estimatedBudget != null && !isNaN(projOrVal.estimatedBudget) && Number(projOrVal.estimatedBudget) > 0) {
    return Number(projOrVal.estimatedBudget);
  }
  if (projOrVal.financials) {
    if (projOrVal.financials.budgetPaise != null && Number(projOrVal.financials.budgetPaise) > 0) {
      return Number(projOrVal.financials.budgetPaise) / 100;
    }
    if (projOrVal.financials.budget != null && Number(projOrVal.financials.budget) > 0) {
      return Number(projOrVal.financials.budget);
    }
  }
  return 0;
};

// Helper to format Paise / Rupees / Project into clean Indian Rupee notation
const formatBudget = (projOrVal) => {
  let rupees = 0;
  if (typeof projOrVal === 'object' && projOrVal !== null) {
    rupees = extractBudgetRupees(projOrVal);
  } else if (typeof projOrVal === 'number') {
    rupees = projOrVal > 0 ? projOrVal / 100 : 0;
  } else if (typeof projOrVal === 'string') {
    rupees = extractBudgetRupees(projOrVal);
  }

  if (!rupees || rupees <= 0) return null;
  if (rupees >= 10000000) {
    return `₹${(rupees / 10000000).toFixed(2)} Cr`;
  }
  if (rupees >= 100000) {
    return `₹${(rupees / 100000).toFixed(2)} L`;
  }
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`;
};

// Formatted Rupees in Words/Shorthand for budget field live preview
const formatRupeesWord = (val) => {
  if (!val) return '₹0';
  const clean = String(val).replace(/[^0-9.]/g, '');
  const num = Number(clean);
  if (isNaN(num) || num <= 0) return '₹0';
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Crores`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} Lakhs`;
  }
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

// Helper to calculate project duration between two dates
const calculateDuration = (start, end) => {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  const diffTime = e - s;
  if (isNaN(diffTime) || diffTime < 0) return null;
  const days = Math.round(diffTime / (1000 * 60 * 60 * 24));
  if (days >= 30) {
    const months = (days / 30.417).toFixed(1);
    return `${days} days (~${months} months)`;
  }
  return `${days} days`;
};

// Helper to extract Built-up Area with unit
const extractArea = (proj) => {
  if (!proj) return null;
  const val = proj.area?.value || proj.area?.builtUp || proj.area?.plot || proj.builtUpArea || proj.builtUp;
  if (!val || isNaN(val) || Number(val) <= 0) return null;
  const rawUnit = (proj.area?.unit || 'SQFT').toUpperCase();
  const unit = rawUnit.includes('M') ? 'Sq. M.' : (rawUnit.includes('YD') ? 'Sq. Yd.' : 'Sq. Ft.');
  return `${Number(val).toLocaleString('en-IN')} ${unit}`;
};

// Helper to extract Client Contact Person
const extractContact = (proj) => {
  if (!proj) return null;
  if (proj.client?.contactPerson) return proj.client.contactPerson;
  if (proj.description && proj.description.includes('Contact:')) {
    const match = proj.description.match(/Contact:\s*([^|]+)/i);
    if (match && match[1]?.trim()) return match[1].trim();
  }
  return null;
};

// Helper to extract Site Address
const extractSiteAddress = (proj) => {
  if (!proj) return null;
  if (proj.site?.address) return proj.site.address;
  if (proj.description && proj.description.includes('Site Address:')) {
    const match = proj.description.match(/Site Address:\s*([^|]+)/i);
    if (match && match[1]?.trim()) return match[1].trim();
  }
  return null;
};

// Helper to extract formatted Target Handover Date
const extractTargetDate = (proj) => {
  if (!proj) return null;
  const rawDate = proj.plannedEndDate || proj.targetDate || proj.targetHandoverDate;
  if (rawDate) {
    try {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    } catch {}
  }
  if (proj.description && proj.description.includes('Target Handover:')) {
    const match = proj.description.match(/Target Handover:\s*([^|]+)/i);
    if (match && match[1]?.trim()) {
      try {
        const d = new Date(match[1].trim());
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        }
        return match[1].trim();
      } catch {
        return match[1].trim();
      }
    }
  }
  return null;
};

// Helper to extract raw target date (YYYY-MM-DD) for form population
const extractTargetDateRaw = (proj) => {
  if (!proj) return '';
  if (proj.plannedEndDate) return proj.plannedEndDate.slice(0, 10);
  if (proj.description && proj.description.includes('Target Handover:')) {
    const match = proj.description.match(/Target Handover:\s*([^|]+)/i);
    if (match && match[1]?.trim()) return match[1].trim();
  }
  return '';
};

// Suggested architectural tags for quick one-click tagging
const SUGGESTED_TAGS = [
  'Luxury Residential',
  'Commercial Complex',
  'Sustainable & Green',
  'Heritage Restoration',
  'Landscape & Courtyard',
  'Interior Fitout',
  'High-End Villa',
  'BIM Coordinated'
];

// Priority badge class & variant resolver
const getPriorityBadgeVariant = (priority) => {
  switch (String(priority || '').toUpperCase()) {
    case 'URGENT': return 'danger';
    case 'HIGH': return 'warning';
    case 'MEDIUM': return 'primary';
    case 'LOW': return 'success';
    default: return 'neutral';
  }
};

const getPriorityBadgeClass = (priority) => {
  const key = String(priority || 'MEDIUM').toUpperCase().replace(/[^A-Z_]/g, '');
  return `proj-pastel-badge proj-prio-${key.toLowerCase()}`;
};

// Status badge class & variant resolver
const getStatusBadgeVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'COMPLETED': return 'success';
    case 'IN_PROGRESS': return 'info';
    case 'ON_HOLD': return 'warning';
    case 'CANCELLED': return 'danger';
    case 'NOT_STARTED': return 'neutral';
    default: return 'neutral';
  }
};

const getStatusBadgeClass = (status) => {
  const key = String(status || 'NOT_STARTED').toUpperCase().replace(/[^A-Z_]/g, '');
  return `proj-pastel-badge proj-stat-${key.toLowerCase()}`;
};

export function ProjectsPage() {
  const confirm = useConfirm();
  // Main projects state
  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    byStatus: { NOT_STARTED: 0, IN_PROGRESS: 0, ON_HOLD: 0, COMPLETED: 0, CANCELLED: 0 },
    overdue: 0,
    archived: 0
  });
  const [loading, setLoading] = useState(true);
  const [trashCount, setTrashCount] = useState(0);

  // Authentication state check
  const { user, isAuthenticated, loading: authLoading } = useAuth();

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedProjects, setSelectedProjects] = useState([]);

  // Pagination
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 1 });

  // Sub-navigation view: 'list' | 'visit-logs' | 'photos'
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentView = searchParams.get('view') || 'list';

  // Site Reports (Visit Logs & Photos) Filter State
  const [siteReportScope, setSiteReportScope] = useState('user'); // 'user' | 'project'
  const [siteReportUser, setSiteReportUser] = useState('ALL');
  const [siteReportFrom, setSiteReportFrom] = useState('');
  const [siteReportTo, setSiteReportTo] = useState('');

  // Site Visit Logs State
  const [siteLogs, setSiteLogs] = useState([]);
  const [logFilterProject, setLogFilterProject] = useState('ALL');
  const [logPage, setLogPage] = useState(1);
  const LOGS_PER_PAGE = 8;
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [newLogForm, setNewLogForm] = useState({
    project: '',
    engineer: user?.name || 'Studio Architect',
    weather: 'Sunny (32°C)',
    laborCount: 16,
    hoursWorked: 8,
    summary: '',
    tradeBreakdown: 'Civil, Masons & Structural'
  });

  // Project Photos State (100% live from Backend Drive API)
  const [projectPhotos, setProjectPhotos] = useState([]);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photoFilterProject, setPhotoFilterProject] = useState('ALL');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [newPhotoForm, setNewPhotoForm] = useState({
    projectId: '',
    title: '',
    category: 'Site Progress',
    file: null
  });
  const [exportingCsv, setExportingCsv] = useState(false);
  const loadSeqRef = useRef(0);

  const loadSitePhotos = useCallback(async (knownProjects = []) => {
    setPhotosLoading(true);
    try {
      let rawFiles = [];
      // Fast path: 1 single GET /drive/search?type=IMAGE instead of browsing 20 projects one by one
      try {
        const searchRes = await driveService.search({ type: 'IMAGE', limit: 40 });
        if (Array.isArray(searchRes?.files) && searchRes.files.length > 0) {
          rawFiles = searchRes.files;
        }
      } catch {}

      if (rawFiles.length === 0 && knownProjects.length > 0) {
        const browseResults = await Promise.allSettled(
          knownProjects.slice(0, 8).map((p) => driveService.browse({ space: 'PROJECT', projectId: p._id || p.id }))
        );
        const siteFolderLookups = [];
        browseResults.forEach((br, idx) => {
          if (br.status !== 'fulfilled' || !br.value) return;
          const proj = knownProjects[idx];
          const pId = proj._id || proj.id;
          const rootFiles = Array.isArray(br.value.files) ? br.value.files : [];
          rootFiles.forEach((f) => {
            rawFiles.push({ ...f, projectId: f.projectId || pId });
          });
          const mediaFolders = (br.value.folders || []).filter((fld) =>
            /(site|photo|progress|media|gallery)/i.test(fld.name || '')
          );
          mediaFolders.forEach((siteFolder) => {
            const sfId = siteFolder._id || siteFolder.id;
            if (sfId) {
              siteFolderLookups.push(
                driveService.browse({ space: 'PROJECT', projectId: pId, folderId: sfId })
                  .then((sub) => ({ pId, folderName: siteFolder.name, files: sub?.files || [] }))
                  .catch(() => ({ pId, folderName: siteFolder.name, files: [] }))
              );
            }
          });
        });
        if (siteFolderLookups.length > 0) {
          const siteSubs = await Promise.allSettled(siteFolderLookups);
          siteSubs.forEach((sr) => {
            if (sr.status === 'fulfilled' && Array.isArray(sr.value?.files)) {
              sr.value.files.forEach((f) => {
                rawFiles.push({
                  ...f,
                  projectId: f.projectId || sr.value.pId,
                  folderName: f.folderName || sr.value.folderName || 'Site'
                });
              });
            }
          });
        }
      }

      const imageFiles = rawFiles.filter(
        (f) => f && (/\.(png|jpe?g|webp|gif)$/i.test(f.name || '') || String(f.mimeType || '').startsWith('image/'))
      );

      const projNameMap = new Map();
      knownProjects.forEach((p) => {
        const id = p?._id || p?.id;
        if (id) projNameMap.set(String(id), p.name || p.title || 'Project');
      });

      const mapped = await Promise.all(
        imageFiles.slice(0, 40).map(async (f) => {
          const fid = f._id || f.id;
          const pid = f.projectId?._id || f.projectId?.id || f.projectId;
          let previewUrl = '';
          if (fid) {
            previewUrl = await driveService.getPreviewUrl(fid).catch(() => '');
          }
          return {
            id: fid,
            projectId: pid,
            project: f.projectName || f.project?.name || (pid && projNameMap.get(String(pid))) || 'Studio Drive',
            title: f.name || 'Site Photo',
            category: f.folderName || 'Site Media',
            date: (f.createdAt || f.updatedAt || '').slice(0, 10) || '—',
            imageUrl: previewUrl,
            photographer: f.uploadedBy?.name || f.createdBy?.name || 'Studio Team'
          };
        })
      );

      setProjectPhotos(mapped);
    } catch {
      setProjectPhotos([]);
    } finally {
      setPhotosLoading(false);
    }
  }, []);

  useEffect(() => {
    logService.getLogs().then((res) => {
      setSiteLogs(Array.isArray(res) ? res : []);
    }).catch(() => {});
  }, [currentView]);

  // Lookups: Categories, Types, and Users Directory
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [typeOptions, setTypeOptions] = useState([]);
  const [usersDirectory, setUsersDirectory] = useState([]);

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalProject, setEditModalProject] = useState(null);
  const [viewModalProject, setViewModalProject] = useState(null);
  const [trashModalOpen, setTrashModalOpen] = useState(false);
  const [trashedProjects, setTrashedProjects] = useState([]);
  const [statusModalProject, setStatusModalProject] = useState(null);

  // Tab inside View Modal: 'overview' | 'stages' | 'team' | 'partners' | 'activity'
  const [modalTab, setModalTab] = useState('overview');
  const [stages, setStages] = useState([]);
  const [stagesLoading, setStagesLoading] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [projectActivity, setProjectActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [newStageCode, setNewStageCode] = useState('');

  // Directory Partners & Client Integration inside View Modal (Module M2.4)
  const [projectPartners, setProjectPartners] = useState([]);
  const [allDirectoryClients, setAllDirectoryClients] = useState([]);
  const [allDirectoryPartners, setAllDirectoryPartners] = useState([]);
  const [selectedPartnerToAdd, setSelectedPartnerToAdd] = useState('');
  const [partnerRoleToAdd, setPartnerRoleToAdd] = useState('');
  const [partnerNoteToAdd, setPartnerNoteToAdd] = useState('');
  const [selectedClientToLink, setSelectedClientToLink] = useState('');
  const [copyClientAddressToSite, setCopyClientAddressToSite] = useState(true);

  // Team management inside View Modal
  const [selectedUserToAdd, setSelectedUserToAdd] = useState('');
  const [selectedRoleToAdd, setSelectedRoleToAdd] = useState('MEMBER');

  // Status transition state
  const [targetStatus, setTargetStatus] = useState('IN_PROGRESS');
  const [statusReason, setStatusReason] = useState('');

  // Manual Progress Mode inside View Modal
  const [manualProgressInput, setManualProgressInput] = useState(0);
  const [linkCopied, setLinkCopied] = useState(false);

  // Top Toast Notification state: { message, type: 'success' | 'error' | 'info', title?: string }
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success', title = null) => {
    const cleanType = type === 'error' ? 'error' : (type === 'info' ? 'info' : 'success');
    const defaultTitle = cleanType === 'error' ? 'Action Failed' : (cleanType === 'info' ? 'Notice' : 'Success');
    setToast({
      message: typeof message === 'string' ? message : String(message || 'Notification'),
      type: cleanType,
      title: title || defaultTitle
    });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 5500);
  };

  // Form & Wizard Tabs State
  const [formTab, setFormTab] = useState('general'); // 'general' | 'client' | 'budget' | 'specs'

  // Comprehensive Backend Project Schema Form State
  const initialFormState = {
    name: '',
    code: '',
    description: '',
    priority: 'MEDIUM',
    status: 'NOT_STARTED',
    projectCategoryId: '',
    projectTypeId: '',
    clientName: '',
    contactPerson: '',
    email: '',
    phone: '',
    clientGst: '',
    address: '',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '',
    country: 'India',
    plannedStartDate: new Date().toISOString().slice(0, 10),
    plannedEndDate: '',
    budgetRupees: '',
    areaValue: '',
    areaUnit: 'SQFT',
    tags: '',
    managerId: '',
    applyDefaultStagesOnInit: false
  };

  const [formData, setFormData] = useState(initialFormState);
  const [formErrors, setFormErrors] = useState({});

  // Dynamic Category Resolver (Checks master lookups, populated object, or saved description notes)
  const resolveCategory = (proj) => {
    if (!proj) return null;
    const catId = proj.projectCategoryId || proj.category?._id || proj.category?.id || (typeof proj.category === 'string' ? proj.category : null);
    if (catId && categoryOptions.length > 0) {
      const match = categoryOptions.find((c) => c.value === catId || c.id === catId || c._id === catId || c.name?.toLowerCase() === String(catId).toLowerCase());
      if (match) return match.label || match.name;
    }
    if (proj.categoryName) return proj.categoryName;
    if (proj.category?.name) return proj.category.name;
    if (typeof proj.category === 'string' && proj.category.length < 24) return proj.category;
    if (proj.description && proj.description.includes('Category:')) {
      const match = proj.description.match(/Category:\s*([^|]+)/i);
      if (match && match[1]?.trim()) return match[1].trim();
    }
    return null;
  };

  // Dynamic Typology Resolver (Checks master lookups, populated object, or saved description notes)
  const resolveTypology = (proj) => {
    if (!proj) return null;
    const typeId = proj.projectTypeId || proj.type?._id || proj.type?.id || (typeof proj.type === 'string' ? proj.type : null);
    if (typeId && typeOptions.length > 0) {
      const match = typeOptions.find((t) => t.value === typeId || t.id === typeId || t._id === typeId || t.name?.toLowerCase() === String(typeId).toLowerCase());
      if (match) return match.label || match.name;
    }
    if (proj.typeName) return proj.typeName;
    if (proj.type?.name) return proj.type.name;
    if (typeof proj.type === 'string' && proj.type.length < 24) return proj.type;
    if (proj.description && proj.description.includes('Typology:')) {
      const match = proj.description.match(/Typology:\s*([^|]+)/i);
      if (match && match[1]?.trim()) return match[1].trim();
    }
    return null;
  };

  // Dynamic Project Manager Name Resolver
  const resolveManager = (proj) => {
    if (!proj) return 'Unassigned';
    if (proj.manager?.name) return proj.manager.name;
    const mId = proj.managerId || proj.manager?._id || proj.manager?.id;
    if (mId && usersDirectory.length > 0) {
      const found = usersDirectory.find((u) => (u._id || u.id) === mId);
      if (found) return found.name;
    }
    if (Array.isArray(proj.members)) {
      const mgr = proj.members.find((m) => m.role === 'MANAGER');
      if (mgr?.name) return mgr.name;
      if (mgr?.userId && usersDirectory.length > 0) {
        const found = usersDirectory.find((u) => (u._id || u.id) === mgr.userId);
        if (found) return found.name;
      }
    }
    return 'Unassigned';
  };

  // 1. Fetch Projects Flow (GET /projects + full GET /projects/:id hydration)
  const loadProjects = async (page = 1) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await projectService.getProjects({
        page,
        limit: 10,
        search: searchTerm || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        projectCategoryId: categoryFilter !== 'all' ? categoryFilter : undefined
      });
      if (seq !== loadSeqRef.current) return;

      if (res && res.data) {
        let finalProjects = res.data;

        const needsEnrichment = res.data.some(
          (p) => p && (!p.area || !p.projectTypeId || extractBudgetRupees(p) === 0) && (p._id || p.id)
        );

        if (needsEnrichment) {
          const results = await Promise.allSettled(
            res.data.map((p) => {
              const id = p._id || p.id;
              return id ? projectService.getProjectById(id) : Promise.reject();
            })
          );
          if (seq !== loadSeqRef.current) return;

          const enrichedMap = new Map();
          results.forEach((r) => {
            if (r.status === 'fulfilled' && r.value) {
              const fullProj = r.value;
              const id = fullProj._id || fullProj.id;
              if (id) enrichedMap.set(id, fullProj);
            }
          });

          if (enrichedMap.size > 0) {
            finalProjects = res.data.map((p) => {
              const id = p._id || p.id;
              const full = enrichedMap.get(id);
              if (!full) return p;
              return {
                ...p,
                ...full,
                budgetPaise: full.budgetPaise ?? p.budgetPaise,
                budgetRupees: full.budgetRupees ?? p.budgetRupees,
                area: full.area || p.area,
                projectCategoryId: full.projectCategoryId || p.projectCategoryId,
                projectTypeId: full.projectTypeId || p.projectTypeId,
                client: full.client || p.client,
                site: full.site || p.site,
                manager: full.manager || p.manager,
                managerId: full.managerId || p.managerId,
                members: full.members || p.members,
                progress: full.progress || p.progress,
                description: full.description || p.description,
                tags: full.tags || p.tags
              };
            });
          }
        }

        if (seq !== loadSeqRef.current) return;
        setProjects(finalProjects);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  };

  // Project Directory Integration (Module M2.4 & Swagger /projects/:id)
  const loadDirectoryLookups = async () => {
    try {
      const [clientsRes, partnersRes] = await Promise.allSettled([
        directoryService.getClients({ limit: 100 }),
        directoryService.getPartners({ limit: 100 })
      ]);
      if (clientsRes.status === 'fulfilled') {
        setAllDirectoryClients(Array.isArray(clientsRes.value) ? clientsRes.value : []);
      }
      if (partnersRes.status === 'fulfilled') {
        setAllDirectoryPartners(Array.isArray(partnersRes.value) ? partnersRes.value : []);
      }
    } catch (e) {
      console.warn('Directory lookups notice:', e);
    }
  };

  const handleLinkClientToProject = async (e) => {
    if (e) e.preventDefault();
    if (!viewModalProject || !selectedClientToLink) {
      showToast('Please select a directory client to link', 'error');
      return;
    }
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.linkClient(projId, {
        clientId: selectedClientToLink,
        copyAddressToSite: copyClientAddressToSite
      });
      showToast('Directory client linked to project successfully', 'success');
      const fresh = await projectService.getProjectById(projId);
      if (fresh) setViewModalProject(fresh);
      setSelectedClientToLink('');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to link client to project'), 'error');
    }
  };

  const handleUnlinkClientFromProject = async () => {
    if (!viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.unlinkClient(projId);
      showToast('Client unlinked from project', 'success');
      const fresh = await projectService.getProjectById(projId);
      if (fresh) setViewModalProject(fresh);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to unlink client'), 'error');
    }
  };

  const handleAddPartnerToProject = async (e) => {
    if (e) e.preventDefault();
    if (!viewModalProject || !selectedPartnerToAdd) {
      showToast('Please select an ACVC partner to associate', 'error');
      return;
    }
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.addPartner(projId, {
        partnerId: selectedPartnerToAdd,
        role: partnerRoleToAdd.trim() || undefined,
        note: partnerNoteToAdd.trim() || undefined
      });
      showToast('ACVC Partner associated with project', 'success');
      const freshPartners = await projectService.getPartners(projId);
      setProjectPartners(Array.isArray(freshPartners) ? freshPartners : []);
      setSelectedPartnerToAdd('');
      setPartnerRoleToAdd('');
      setPartnerNoteToAdd('');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to associate partner'), 'error');
    }
  };

  const handleRemovePartnerFromProject = async (partnerId) => {
    if (!viewModalProject || !partnerId) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.removePartner(projId, partnerId);
      showToast('Partner removed from project', 'success');
      const freshPartners = await projectService.getPartners(projId);
      setProjectPartners(Array.isArray(freshPartners) ? freshPartners : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove partner from project'), 'error');
    }
  };

  // 2. Fetch Project Summary Flow (GET /projects/summary)
  const loadSummary = async () => {
    try {
      const summaryData = await projectService.getProjectSummary();
      if (summaryData) setSummary(summaryData);
    } catch (err) {
      console.warn('Summary fetch notice:', err?.message);
    }
  };

  // 3. Fetch Trash Count Flow (GET /projects/trash)
  const loadTrashCount = async () => {
    try {
      const list = await projectService.getTrashedProjects();
      if (Array.isArray(list)) setTrashCount(list.length);
    } catch (err) {
      console.warn('Trash count fetch notice:', err?.message);
    }
  };

  // 4. Initial Master Lookups Flow
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;

    const loadLookups = async () => {
      try {
        const [cats, types, dir] = await Promise.allSettled([
          masterService.getItemsByType('PROJECT_CATEGORY'),
          masterService.getItemsByType('PROJECT_TYPE'),
          teamService.getDirectory()
        ]);

        if (cats.status === 'fulfilled' && Array.isArray(cats.value)) {
          setCategoryOptions(
            cats.value.map((c) => ({
              value: c._id || c.id || c.name,
              label: c.name || c.code,
              name: c.name,
              id: c._id || c.id,
              code: c.code
            }))
          );
        }

        if (types.status === 'fulfilled' && Array.isArray(types.value)) {
          setTypeOptions(
            types.value.map((t) => ({
              value: t._id || t.id || t.name,
              label: t.name || t.code,
              name: t.name,
              id: t._id || t.id,
              code: t.code
            }))
          );
        }

        if (dir.status === 'fulfilled' && Array.isArray(dir.value)) {
          setUsersDirectory(dir.value);
        } else {
          setUsersDirectory([]);
        }
      } catch (err) {
        console.warn('Master lookup load notice:', err?.message);
      }
    };

    loadLookups();
    loadSummary();
    loadTrashCount();

    const handleEntityCreated = (e) => {
      if (!e.detail?.type || e.detail.type === 'project' || e.detail.type === 'log') {
        loadProjects(1);
        loadSummary();
      }
    };
    window.addEventListener('mm:entity-created', handleEntityCreated);
    return () => {
      window.removeEventListener('mm:entity-created', handleEntityCreated);
    };
  }, [authLoading, isAuthenticated]);

  // Trigger search / filters reload
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;

    const timer = setTimeout(() => {
      loadProjects(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [authLoading, isAuthenticated, searchTerm, statusFilter, priorityFilter, categoryFilter]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (currentView === 'photos') {
      loadSitePhotos(projects);
    }
  }, [authLoading, isAuthenticated, currentView, projects, loadSitePhotos]);

  const loadProjectActivity = async (projId) => {
    if (!projId) return;
    setActivityLoading(true);
    try {
      const logs = await projectService.getProjectActivity(projId, { limit: 50 });
      setProjectActivity(Array.isArray(logs) ? logs : []);
    } catch {
      setProjectActivity([]);
    } finally {
      setActivityLoading(false);
    }
  };

  // View Modal Flow: GET /projects/:id + GET /projects/:id/stages + GET /projects/:id/members
  const handleOpenViewModal = async (project) => {
    const projId = project._id || project.id;
    setViewModalProject(project);
    setManualProgressInput(project.progress?.percent || 0);
    setModalTab('overview');
    setProjectActivity([]);
    setStagesLoading(true);

    try {
      const [freshRes, stagesRes, membersRes, partnersRes] = await Promise.allSettled([
        projectService.getProjectById(projId),
        projectService.getProjectStages(projId),
        projectService.getProjectMembers(projId),
        projectService.getPartners(projId)
      ]);

      if (freshRes.status === 'fulfilled' && freshRes.value) {
        const full = freshRes.value;
        setViewModalProject((prev) => (prev ? full : null));
        setManualProgressInput(full.progress?.percent || 0);
      }

      if (stagesRes.status === 'fulfilled' && Array.isArray(stagesRes.value)) {
        setStages(stagesRes.value);
      }

      if (membersRes.status === 'fulfilled' && Array.isArray(membersRes.value)) {
        setViewModalProject((prev) =>
          prev ? { ...prev, members: membersRes.value, memberCount: membersRes.value.length } : prev
        );
      }

      if (partnersRes.status === 'fulfilled') {
        const pList = Array.isArray(partnersRes.value) ? partnersRes.value : [];
        setProjectPartners(pList);
      }
    } catch (err) {
      console.warn('View modal data load notice:', err);
    } finally {
      setStagesLoading(false);
    }
  };

  const initialUrlProjectChecked = useRef(false);

  // Close view modal safely and remove ?projectId= from URL
  const handleCloseViewModal = useCallback(() => {
    initialUrlProjectChecked.current = true;
    setViewModalProject(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('projectId');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  // Sync viewModalProject with ?projectId= in URL query params
  useEffect(() => {
    if (!initialUrlProjectChecked.current && !viewModalProject) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (viewModalProject) {
        next.set('projectId', viewModalProject.projectCode || viewModalProject._id || viewModalProject.id);
      } else {
        next.delete('projectId');
      }
      return next;
    }, { replace: true });
  }, [viewModalProject, setSearchParams]);

  // Auto-open project if ?projectId= is in URL on initial mount only
  useEffect(() => {
    if (initialUrlProjectChecked.current) return;
    const projIdParam = searchParams.get('projectId');
    if (projIdParam && projects.length > 0) {
      initialUrlProjectChecked.current = true;
      const matched = projects.find(
        (p) => String(p.projectCode) === String(projIdParam) || String(p._id) === String(projIdParam) || String(p.id) === String(projIdParam)
      );
      if (matched) {
        handleOpenViewModal(matched);
      }
    }
  }, [projects, searchParams]);

  // Row selection
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedProjects(projects.map((p) => p._id || p.id));
    } else {
      setSelectedProjects([]);
    }
  };

  const handleSelectRow = (id) => {
    if (selectedProjects.includes(id)) {
      setSelectedProjects(selectedProjects.filter((item) => item !== id));
    } else {
      setSelectedProjects([...selectedProjects, id]);
    }
  };

  // Handle Create or Edit Submit Flow
  const handleSaveProject = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const errors = {};
    if (!formData.name?.trim()) {
      errors.name = 'Project name is required';
    } else if (formData.name.trim().length < 2) {
      errors.name = 'Project name must be at least 2 characters';
    }
    if (!formData.clientName?.trim()) {
      errors.clientName = 'Client name is required';
    }
    const emailErr = validateEmail(formData.email, { label: 'Client email' });
    if (emailErr) errors.email = emailErr;

    const phoneErr = validatePhone(formData.phone, { label: 'Client phone number' });
    if (phoneErr) errors.phone = phoneErr;

    const pinErr = validatePincode(formData.pincode);
    if (pinErr) errors.pincode = pinErr;

    const gstErr = validateGSTIN(formData.clientGst);
    if (gstErr) errors.clientGst = gstErr;

    if (formData.plannedStartDate && formData.plannedEndDate) {
      if (new Date(formData.plannedEndDate) < new Date(formData.plannedStartDate)) {
        errors.plannedEndDate = 'Handover date cannot be earlier than start date';
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      showToast(Object.values(errors)[0], 'error', 'Validation Notice');
      return;
    }
    setFormErrors({});

    // Exact backend CreateProjectInput schema conformance (Zod strict validator)
    const payload = {
      name: formData.name.trim(),
      priority: formData.priority || 'MEDIUM'
    };

    // Client object (Recognized keys: name, phone, email)
    const clientData = {
      name: formData.clientName?.trim() || 'Private Client'
    };
    if (formData.phone?.trim()) {
      const formatted = formatPhoneE164India(formData.phone);
      if (formatted) clientData.phone = formatted;
    }
    if (formData.email?.trim()) {
      clientData.email = formData.email.trim().toLowerCase();
    }
    payload.client = clientData;

    // Site location object (Recognized keys: line1, city, state, pincode)
    const siteData = {
      city: formData.city?.trim() || 'Ahmedabad',
      state: formData.state?.trim() || 'Gujarat'
    };
    if (formData.address?.trim()) {
      siteData.line1 = formData.address.trim();
    }
    if (formData.pincode?.trim() && /^\d{6}$/.test(formData.pincode.trim())) {
      siteData.pincode = formData.pincode.trim();
    }
    payload.site = siteData;

    // Timeline dates (Live Backend Zod Schema: startDate, expectedEndDate)
    if (formData.plannedStartDate) {
      try {
        payload.startDate = new Date(formData.plannedStartDate).toISOString().slice(0, 10);
      } catch {}
    } else {
      payload.startDate = new Date().toISOString().slice(0, 10);
    }
    if (formData.plannedEndDate) {
      try {
        payload.expectedEndDate = new Date(formData.plannedEndDate).toISOString().slice(0, 10);
      } catch {}
    }

    // Budget: budgetPaise (integer in Paise >= 0)
    if (formData.budgetRupees) {
      const cleanBudget = String(formData.budgetRupees).replace(/[^0-9.]/g, '');
      if (cleanBudget && !isNaN(cleanBudget) && Number(cleanBudget) > 0) {
        payload.budgetPaise = Math.round(Number(cleanBudget) * 100);
      }
    }

    // Built-up Area: Backend expects { value: number, unit: "SQFT" | "SQM" }
    if (formData.areaValue && !isNaN(formData.areaValue) && Number(formData.areaValue) > 0) {
      const rawUnit = (formData.areaUnit || 'SQFT').toUpperCase();
      const cleanUnit = rawUnit.includes('M') ? 'SQM' : 'SQFT';
      payload.area = {
        value: Number(formData.areaValue),
        unit: cleanUnit
      };
    }

    // Combine Description, Contact Person, Site Address, Handover, and Category/Typology without duplicating on re-save
    const rawDesc = formData.description?.trim() || '';
    const notes = [];
    if (rawDesc) notes.push(rawDesc);
    const appendNoteIfMissing = (prefix, value) => {
      if (!value) return;
      const token = `${prefix}: ${value}`;
      if (!rawDesc.toLowerCase().includes(`${prefix.toLowerCase()}:`)) {
        notes.push(token);
      }
    };
    appendNoteIfMissing('Contact', formData.contactPerson?.trim());
    appendNoteIfMissing('Site Address', formData.address?.trim());
    appendNoteIfMissing('Target Handover', formData.plannedEndDate);
    const selectedCat = categoryOptions.find((c) => c.value === formData.projectCategoryId || c.id === formData.projectCategoryId);
    if (selectedCat) appendNoteIfMissing('Category', selectedCat.label || selectedCat.name);
    const selectedType = typeOptions.find((t) => t.value === formData.projectTypeId || t.id === formData.projectTypeId);
    if (selectedType) appendNoteIfMissing('Typology', selectedType.label || selectedType.name);
    if (notes.length > 0) {
      payload.description = notes.join(' | ').slice(0, 2000);
    }

    // Category & Typology (Only send if valid 24-character hex ObjectId)
    const isObjectId = (val) => typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val.trim());
    if (isObjectId(formData.projectCategoryId)) {
      payload.projectCategoryId = formData.projectCategoryId.trim();
    }
    if (isObjectId(formData.projectTypeId)) {
      payload.projectTypeId = formData.projectTypeId.trim();
    }

    // Tags array (max 20 items, max 30 chars each)
    if (formData.tags) {
      const tagList = formData.tags
        .split(',')
        .map((t) => t.trim().slice(0, 30))
        .filter(Boolean);
      if (tagList.length > 0) {
        payload.tags = tagList.slice(0, 20);
      }
    }

    // Default drawing stages auto-population: only apply when explicitly requested
    if (formData.applyDefaultStagesOnInit === true) {
      payload.applyDefaultStages = true;
    }

    try {
      if (editModalProject) {
        const projId = editModalProject._id || editModalProject.id;
        const updated = await projectService.updateProject(projId, {
          ...payload,
          expectedVersion: editModalProject.version
        });

        showToast(`Project "${updated?.name || 'Record'}" updated successfully!`, 'success', 'Changes Saved');
        setEditModalProject(null);
      } else {
        const created = await projectService.createProject(payload);
        const codeDisplay = created?.projectCode || created?.code || created?.name || 'New Project';

        // Assign Project Manager if selected (avoid 409 if creator/manager is already in created.members)
        if (formData.managerId && isObjectId(formData.managerId) && (created?._id || created?.id)) {
          const projId = created._id || created.id;
          const mgrId = formData.managerId.trim();
          const existingMember = Array.isArray(created.members)
            ? created.members.find((m) => String(m.userId || m.user?._id || m.user?.id || m._id || m.id) === mgrId)
            : null;
          try {
            if (existingMember) {
              if (existingMember.role !== 'MANAGER') {
                await projectService.updateProjectMember(projId, mgrId, { role: 'MANAGER' });
              }
            } else {
              await projectService.addProjectMember(projId, {
                userId: mgrId,
                role: 'MANAGER'
              });
            }
          } catch (mErr) {
            if (mErr?.response?.status !== 409) {
              console.warn('Manager assignment note:', mErr?.message);
            }
          }
        }

        // If user selected non-default status on create, transition it smoothly
        if (formData.status && formData.status !== 'NOT_STARTED' && (created?._id || created?.id)) {
          try {
            await projectService.updateProjectStatus(created._id || created.id, {
              status: formData.status,
              reason: 'Initial status selected during project creation'
            });
          } catch {
            // Status transitions in backend may require specific lifecycle stages
          }
        }

        showToast(`Project created: ${codeDisplay}`, 'success', 'Project Created');
        setCreateModalOpen(false);
      }

      setFormData(initialFormState);
      setFormTab('general');
      loadProjects(pagination.page);
      loadSummary();
    } catch (err) {
      console.warn('[Project Save Notice]:', err.response?.data || err);

      // Extract field-level errors to turn invalid inputs red
      const serverDetails = err.response?.data?.error?.details || err.response?.data?.details;
      const fieldErrors = {};
      if (Array.isArray(serverDetails)) {
        serverDetails.forEach((d) => {
          const field = (typeof d === 'string' ? d : d.field || d.path || '').toLowerCase();
          const rawMsg = typeof d === 'string' ? d : d.message;
          const msg = rawMsg?.replace(/^"?[^"]+"?\s+/, '') || rawMsg || 'Invalid value';
          if (field.includes('name') && !field.includes('client')) fieldErrors.name = msg;
          else if (field.includes('client')) fieldErrors.clientName = msg;
          else if (field.includes('phone')) fieldErrors.phone = msg;
          else if (field.includes('email')) fieldErrors.email = msg;
          else if (field.includes('address')) fieldErrors.address = msg;
          else if (field.includes('city')) fieldErrors.city = msg;
          else if (field.includes('budget')) fieldErrors.budgetRupees = msg;
          else if (field.includes('area')) fieldErrors.areaValue = msg;
        });
      } else if (serverDetails && typeof serverDetails === 'object') {
        Object.entries(serverDetails).forEach(([k, v]) => {
          const field = k.toLowerCase();
          const rawMsg = typeof v === 'string' ? v : v.message;
          const msg = rawMsg?.replace(/^"?[^"]+"?\s+/, '') || rawMsg || 'Invalid value';
          if (field.includes('name') && !field.includes('client')) fieldErrors.name = msg;
          else if (field.includes('client')) fieldErrors.clientName = msg;
          else if (field.includes('phone')) fieldErrors.phone = msg;
          else if (field.includes('email')) fieldErrors.email = msg;
          else if (field.includes('address')) fieldErrors.address = msg;
          else if (field.includes('city')) fieldErrors.city = msg;
          else fieldErrors[k] = msg;
        });
      }

      if (Object.keys(fieldErrors).length > 0) {
        setFormErrors(fieldErrors);
      }

      const errorMsg = extractErrorMessage(err, 'Failed to save project record');
      showToast(errorMsg, 'error', 'Validation Notice');
    }
  };

  // Open Edit Modal with fresh data flow (GET /projects/:id)
  const handleOpenEdit = async (project) => {
    const projId = project._id || project.id;
    let proj = project;
    try {
      const fresh = await projectService.getProjectById(projId);
      if (fresh) proj = fresh;
    } catch (e) {
      // Handled
    }

    const rawUnit = (proj.area?.unit || 'SQFT').toUpperCase();
    const cleanUnit = rawUnit.includes('M') ? 'SQM' : 'SQFT';
    const initRupees = extractBudgetRupees(proj);
    const catVal = proj.projectCategoryId || categoryOptions.find((c) => c.name?.toLowerCase() === resolveCategory(proj)?.toLowerCase())?.value || '';
    const typeVal = proj.projectTypeId || typeOptions.find((t) => t.name?.toLowerCase() === resolveTypology(proj)?.toLowerCase())?.value || '';

    setEditModalProject(proj);
    setFormTab('general');
    setFormData({
      name: proj.name || '',
      code: proj.code || proj.projectCode || '',
      description: proj.description || '',
      priority: proj.priority || 'MEDIUM',
      status: proj.status || 'NOT_STARTED',
      projectCategoryId: catVal,
      projectTypeId: typeVal,
      clientName: proj.client?.name || '',
      contactPerson: proj.client?.contactPerson || extractContact(proj) || '',
      email: proj.client?.email || '',
      phone: extractPhoneDigits10(proj.client?.phone || ''),
      clientGst: proj.client?.gstNumber || '',
      address: proj.site?.address || extractSiteAddress(proj) || '',
      city: proj.site?.city || 'Ahmedabad',
      state: proj.site?.state || 'Gujarat',
      pincode: proj.site?.pincode || '',
      country: proj.site?.country || 'India',
      plannedStartDate: proj.plannedStartDate ? proj.plannedStartDate.slice(0, 10) : '',
      plannedEndDate: proj.plannedEndDate ? proj.plannedEndDate.slice(0, 10) : extractTargetDateRaw(proj),
      budgetRupees: initRupees > 0 ? String(initRupees) : '',
      areaValue: proj.area?.value ? String(proj.area.value) : (proj.area?.builtUp ? String(proj.area.builtUp) : ''),
      areaUnit: cleanUnit,
      tags: (proj.tags || []).join(', '),
      managerId: proj.managerId || '',
      applyDefaultStagesOnInit: false
    });
  };

  // Soft Delete Flow (DELETE /projects/:id)
  const handleDeleteProject = async (id, name) => {
    const ok = await confirm({
      title: 'Move Project to Trash?',
      message: `Move project "${name}" to Trash? (Will be retained for 30 days before purge)`,
      confirmText: 'Move to Trash',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await projectService.deleteProject(id);
      showToast(`Project moved to 30-day trash retention.`, 'success', 'Project Archived');
      loadProjects(pagination.page);
      loadSummary();
      loadTrashCount();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  // Restore Flow (POST /projects/:id/restore)
  const handleRestoreProject = async (id) => {
    try {
      await projectService.restoreProject(id);
      showToast(`Project restored successfully!`, 'success');
      const updatedTrash = await projectService.getTrashedProjects();
      setTrashedProjects(updatedTrash);
      setTrashCount(updatedTrash.length);
      loadProjects(pagination.page);
      loadSummary();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Restore failed'), 'error');
    }
  };

  // Open Trash Modal Flow (GET /projects/trash)
  const handleOpenTrash = async () => {
    try {
      const list = await projectService.getTrashedProjects();
      setTrashedProjects(list);
      setTrashCount(list.length);
      setTrashModalOpen(true);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to open trash bin'), 'error');
    }
  };

  // Duplicate Project Flow (POST /projects/:id/duplicate)
  const handleDuplicateProject = async (project) => {
    try {
      const duplicated = await projectService.duplicateProject(project._id || project.id, {
        name: `${project.name || 'Project'} (Copy)`,
        includeMembers: true
      });
      const codeStr = duplicated?.projectCode || duplicated?.code || 'PROJECT';
      const nameStr = duplicated?.name || '';
      showToast(`Duplicated: ${codeStr} - ${nameStr}`, 'success', 'Project Duplicated');
      loadProjects(1);
      loadSummary();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Duplicate project failed'), 'error');
    }
  };

  // Archive / Unarchive Flow
  const handleToggleArchive = async (project) => {
    const projId = project._id || project.id;
    try {
      if (project.isArchived) {
        await projectService.unarchiveProject(projId);
        showToast('Project unarchived.', 'success');
      } else {
        await projectService.archiveProject(projId);
        showToast('Project moved to archive.', 'success');
      }
      loadProjects(pagination.page);
      loadSummary();
      if (viewModalProject) setViewModalProject(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Archive operation failed'), 'error');
    }
  };

  // Status Change Flow (POST /projects/:id/status)
  const handleStatusTransition = async (e) => {
    e.preventDefault();
    if (!statusModalProject) return;

    if ((targetStatus === 'ON_HOLD' || targetStatus === 'CANCELLED') && !statusReason.trim()) {
      showToast(`Reason is mandatory when transitioning to ${targetStatus}`, 'error');
      return;
    }

    try {
      const updated = await projectService.updateProjectStatus(
        statusModalProject._id || statusModalProject.id,
        {
          status: targetStatus,
          reason: statusReason.trim()
        }
      );
      showToast(`Status updated to ${targetStatus.replace('_', ' ')}`, 'success');
      setStatusModalProject(null);
      setStatusReason('');
      loadProjects(pagination.page);
      loadSummary();
      if (viewModalProject && (viewModalProject._id === updated._id || viewModalProject.id === updated.id)) {
        setViewModalProject(updated);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Status transition failed'), 'error');
    }
  };

  // Export Excel-ready UTF-8 CSV (all filtered projects or selected rows, hydrated from DB)
  const handleExportCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      showToast('Preparing Excel CSV export...');

      const loadedById = new Map(
        projects.map((p) => [String(p._id || p.id), p])
      );

      let sourceList = [];
      if (selectedProjects.length > 0) {
        const selectedSet = new Set(selectedProjects.map(String));
        sourceList = projects.filter((p) => selectedSet.has(String(p._id || p.id)));
      } else {
        const res = await projectService.getProjects({
          limit: 500,
          page: 1,
          search: searchTerm.trim() || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
          projectCategoryId: categoryFilter !== 'all' ? categoryFilter : undefined
        }).catch(() => null);

        const rawItems = Array.isArray(res) ? res : (res?.items || res?.data || []);
        sourceList = rawItems.length > 0 ? rawItems : projects;
      }

      if (sourceList.length === 0) {
        showToast('No projects match the current filters to export.', 'info');
        return;
      }

      const hydrated = await Promise.all(
        sourceList.map(async (item) => {
          const id = String(item._id || item.id || '');
          const cached = loadedById.get(id);
          const candidate = cached || item;
          if (candidate.budgetPaise !== undefined && candidate.site !== undefined && candidate.client !== undefined) {
            return candidate;
          }
          if (!id) return candidate;
          const detail = await projectService.getProjectById(id).catch(() => null);
          return detail ? { ...candidate, ...detail } : candidate;
        })
      );

      const toCsvDate = (raw) => {
        if (!raw) return '';
        const d = new Date(raw);
        return Number.isNaN(d.getTime()) ? String(raw) : d.toISOString().slice(0, 10);
      };

      const headers = [
        'Sr. No.',
        'Project Code',
        'Project Name',
        'Client Name',
        'Contact Person',
        'Client Phone',
        'Client Email',
        'Category',
        'Typology',
        'Budget (INR)',
        'Budget Formatted',
        'Built-up Area',
        'Priority',
        'Status',
        'Progress (%)',
        'Manager',
        'Site Address',
        'City',
        'State',
        'Start Date',
        'Target Handover Date',
        'Tags'
      ];

      const rows = hydrated.map((p, idx) => {
        const budgetNum = extractBudgetRupees(p);
        const budgetFmt = formatBudget(p) || '';
        const startRaw = p.startDate || p.plannedStartDate || '';
        const endRaw = extractTargetDateRaw(p) || p.expectedEndDate || p.plannedEndDate || p.targetDate || '';
        const siteAddr = [p.site?.line1, p.site?.line2, extractSiteAddress(p)].filter(Boolean).join(', ');
        return [
          idx + 1,
          p.projectCode || p.code || '',
          p.name || p.title || '',
          p.client?.name || '',
          extractContact(p) || '',
          p.client?.phone || '',
          p.client?.email || '',
          resolveCategory(p) || '',
          resolveTypology(p) || '',
          budgetNum > 0 ? Math.round(budgetNum) : '',
          budgetFmt,
          extractArea(p) || '',
          p.priority || 'MEDIUM',
          (p.status || 'NOT_STARTED').replace(/_/g, ' '),
          Number(p.progress?.percent ?? 0),
          resolveManager(p) || '',
          siteAddr,
          p.site?.city || '',
          p.site?.state || '',
          toCsvDate(startRaw),
          toCsvDate(endRaw),
          Array.isArray(p.tags) ? p.tags.join('; ') : ''
        ];
      });

      const suffix = selectedProjects.length > 0 ? `_Selected_${hydrated.length}` : '';
      downloadExcelWorkbook({
        sheetName: 'Projects',
        headers,
        rows,
        filename: `Projects_Export${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      showToast(`Exported ${hydrated.length} project(s) as Excel (.xlsx).`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Export failed'), 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  // Progress Mode Update Flow (PUT /projects/:id/progress)
  const handleToggleProgressMode = async (mode, val) => {
    if (!viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      const updatedProg = await projectService.updateProjectProgress(projId, {
        mode,
        manualPercent: val !== undefined ? Number(val) : manualProgressInput
      });
      setViewModalProject((prev) => prev ? { ...prev, progress: updatedProg } : prev);
      showToast(`Progress calculation set to ${mode}`, 'success');
      loadProjects(pagination.page);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Progress mode update failed'), 'error');
    }
  };

  // Stages Operations Flow (POST, PATCH, DELETE)
  const handleApplyDefaultStages = async () => {
    if (!viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      const updated = await projectService.applyDefaultStages(projId);
      setStages(updated);
      showToast('Default Drawing Stages applied in sequential order.', 'success');
      // Refresh project to get updated auto progress
      const fresh = await projectService.getProjectById(projId);
      if (fresh) setViewModalProject(fresh);
      loadProjects(pagination.page);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to apply default stages'), 'error');
    }
  };

  const handleAddStage = async (e) => {
    e.preventDefault();
    if (!newStageName.trim() || !viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;

    try {
      const created = await projectService.addProjectStage(projId, {
        name: newStageName.trim(),
        code: newStageCode.trim() || `STAGE_${stages.length + 1}`
      });
      setStages([...stages, created]);
      setNewStageName('');
      setNewStageCode('');
      showToast('Stage added.', 'success');
      const fresh = await projectService.getProjectById(projId);
      if (fresh) setViewModalProject(fresh);
      loadProjects(pagination.page);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add stage'), 'error');
    }
  };

  const handleUpdateStageStatus = async (stageId, newStatus) => {
    if (!viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.updateProjectStage(projId, stageId, { status: newStatus });
      const [freshStages, freshProj] = await Promise.all([
        projectService.getProjectStages(projId),
        projectService.getProjectById(projId)
      ]);
      setStages(freshStages);
      if (freshProj) setViewModalProject(freshProj);
      loadProjects(pagination.page);
      showToast(`Stage marked ${newStatus}`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Stage update failed'), 'error');
    }
  };

  const handleDeleteStage = async (stageId) => {
    if (!viewModalProject) return;
    const ok = await confirm({
      title: 'Remove Drawing Stage?',
      message: 'Are you sure you want to remove this unstarted drawing milestone stage?',
      confirmText: 'Remove Stage',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.deleteProjectStage(projId, stageId);
      setStages(stages.filter((s) => (s._id || s.id) !== stageId));
      const freshProj = await projectService.getProjectById(projId);
      if (freshProj) setViewModalProject(freshProj);
      loadProjects(pagination.page);
      showToast('Stage removed', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Cannot delete stage'), 'error');
    }
  };

  // Reorder Stages Flow (PUT /projects/:id/stages/reorder)
  const handleReorderStages = async (currentIndex, targetIndex) => {
    if (!viewModalProject || targetIndex < 0 || targetIndex >= stages.length) return;
    const projId = viewModalProject._id || viewModalProject.id;
    const newStages = [...stages];
    const [moved] = newStages.splice(currentIndex, 1);
    newStages.splice(targetIndex, 0, moved);
    setStages(newStages);

    try {
      const stageIds = newStages.map((s) => s._id || s.id);
      await projectService.reorderProjectStages(projId, stageIds);
      showToast('Drawing stages reordered', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reorder stages'), 'error');
      const freshStages = await projectService.getProjectStages(projId).catch(() => null);
      if (freshStages) setStages(freshStages);
    }
  };

  // Team Member Role Update (PATCH /projects/:id/members/:userId)
  const handleUpdateMemberRole = async (userId, newRole) => {
    if (!viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;
    try {
      await projectService.updateProjectMemberRole(projId, userId, newRole);
      const updatedMembers = await projectService.getProjectMembers(projId);
      setViewModalProject({
        ...viewModalProject,
        members: updatedMembers
      });
      showToast(`Member role updated to ${newRole}`, 'success');
      loadProjects(pagination.page);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update member role'), 'error');
    }
  };

  // Team Operations Flow (POST, DELETE)
  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    if (!selectedUserToAdd || !viewModalProject) return;
    const projId = viewModalProject._id || viewModalProject.id;

    const userObj = usersDirectory.find((u) => (u._id || u.id) === selectedUserToAdd);
    try {
      const updatedMembers = await projectService.addProjectMember(projId, {
        userId: selectedUserToAdd,
        role: selectedRoleToAdd,
        name: userObj?.name || 'Team Member',
        email: userObj?.email || ''
      });
      setViewModalProject({
        ...viewModalProject,
        members: updatedMembers,
        memberCount: updatedMembers.length
      });
      setSelectedUserToAdd('');
      showToast(selectedRoleToAdd === 'MANAGER' ? 'Manager assigned (previous demoted to LEAD)' : 'Member added');
      loadProjects(pagination.page);
    } catch (err) {
      if (err?.response?.status === 409) {
        showToast('This team member is already assigned to this project.', 'warning');
      } else {
        showToast(extractErrorMessage(err, 'Add member failed'), 'error');
      }
    }
  };

  const handleRemoveTeamMember = async (userId) => {
    if (!viewModalProject) return;
    const ok = await confirm({
      title: 'Remove Team Member?',
      message: 'Are you sure you want to remove this member from the project team?',
      confirmText: 'Remove Member',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    const projId = viewModalProject._id || viewModalProject.id;
    try {
      const updatedMembers = await projectService.removeProjectMember(projId, userId);
      setViewModalProject({
        ...viewModalProject,
        members: updatedMembers,
        memberCount: updatedMembers.length
      });
      showToast('Member removed from project team', 'success');
      loadProjects(pagination.page);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Remove member failed'), 'error');
    }
  };

  return (
    <div className="projects-page-container">
      {/* Top Prominent Luxury Notification (User requested: Top, not bottom, professional architectural design) */}
      {toast && (
        <div className={`m17-top-toast-notification ${toast.type || 'info'}`} role="alert">
          <div className="top-toast-icon">
            {toast.type === 'error' && <AlertTriangle size={20} />}
            {toast.type === 'success' && <CheckCircle2 size={20} />}
            {toast.type !== 'error' && toast.type !== 'success' && <Sparkles size={20} />}
          </div>
          <div className="top-toast-content">
            {toast.title && <div className="top-toast-title">{toast.title}</div>}
            <div className="top-toast-message">{toast.message}</div>
          </div>
          <button
            type="button"
            className="top-toast-close"
            onClick={() => setToast(null)}
            title="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      {/* 1. Page Header */}
      <div className="projects-title-row">
        <div className="projects-header-left">
          <h1 className="projects-heading">
            {currentView === 'list' ? 'Architectural Projects' : 'Site Reports'}
          </h1>
          <p className="projects-subheading">
            {currentView === 'list'
              ? 'Studio commissions, drawing stages, client accounts, and delivery timelines.'
              : 'Field check-ins, site visit durations, and geotagged architectural photo logs.'}
          </p>
        </div>
        {currentView === 'list' ? (
          <div className="projects-title-actions">
            <Dropdown
              align="right"
              trigger={
                <button
                  type="button"
                  className="btn-secondary-pill"
                  aria-label="More project actions"
                >
                  <MoreVertical size={15} />
                  <span>More</span>
                  {trashCount > 0 && <span className="btn-badge-counter">{trashCount}</span>}
                </button>
              }
            >
              <button
                type="button"
                className="dropdown-item"
                onClick={handleExportCsv}
                disabled={exportingCsv}
              >
                <Download size={15} className="dropdown-item-icon" />
                <span>{exportingCsv ? 'Exporting Excel...' : 'Export Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                onClick={handleOpenTrash}
              >
                <Trash2 size={15} className="dropdown-item-icon" />
                <span>Trash Bin {trashCount > 0 ? `(${trashCount})` : ''}</span>
              </button>
            </Dropdown>
            <button
              type="button"
              className="btn-primary-pill"
              onClick={() => {
                setEditModalProject(null);
                setFormData(initialFormState);
                setFormTab('general');
                setCreateModalOpen(true);
              }}
            >
              <Plus size={16} />
              <span>New Project</span>
            </button>
          </div>
        ) : (
          <div className="projects-title-actions">
            {currentView === 'visit-logs' ? (
              <button
                type="button"
                className="btn-primary-pill"
                onClick={() => {
                  setNewLogForm({
                    project: projects[0]?.name || 'Courtyard Villa Residence',
                    engineer: usersDirectory[0]?.name || 'Mayur Mehta (Principal Architect)',
                    weather: 'Sunny (32°C)',
                    laborCount: 16,
                    hoursWorked: 8,
                    summary: '',
                    tradeBreakdown: 'Civil, Masons & Structural'
                  });
                  setIsLogModalOpen(true);
                }}
              >
                <Plus size={16} />
                <span>Log Site Visit</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary-pill"
                onClick={() => {
                  setNewPhotoForm({
                    project: projects[0]?.name || 'Aarohi Villa Residence',
                    title: '',
                    category: 'Site Progress',
                    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80'
                  });
                  setPhotoModalOpen(true);
                }}
              >
                <Plus size={16} />
                <span>Upload Site Photo</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Site Reports Top Tabs + User/Project & Date Range Toolbar */}
      {(currentView === 'visit-logs' || currentView === 'photos') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', background: '#FFFFFF', border: '1px solid #E5DFD5', borderRadius: '12px', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setSearchParams({ view: 'visit-logs' })}
              style={{
                padding: '12px 16px',
                border: 'none',
                borderBottom: currentView === 'visit-logs' ? '2.5px solid #B89A74' : '2.5px solid transparent',
                background: currentView === 'visit-logs' ? '#FAF8F5' : '#FFFFFF',
                color: currentView === 'visit-logs' ? '#1E1A17' : '#7B6F62',
                fontWeight: currentView === 'visit-logs' ? 700 : 500,
                fontSize: '13.5px',
                cursor: 'pointer'
              }}
            >
              Visit Logs
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ view: 'photos' })}
              style={{
                padding: '12px 16px',
                border: 'none',
                borderBottom: currentView === 'photos' ? '2px solid #6B5B4B' : '2px solid transparent',
                background: currentView === 'photos' ? '#FAF8F5' : '#FFFFFF',
                color: currentView === 'photos' ? '#1E1A17' : '#7B6F62',
                fontWeight: currentView === 'photos' ? 700 : 500,
                fontSize: '13.5px',
                cursor: 'pointer'
              }}
            >
              Photos
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', background: 'transparent', border: 'none', borderRadius: 0, padding: '2px 0' }}>
            <div style={{ display: 'inline-flex', background: '#F4F0EA', borderRadius: '8px', padding: '3px', border: '1px solid #E5DFD5' }}>
              <button
                type="button"
                onClick={() => setSiteReportScope('user')}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: siteReportScope === 'user' ? '#FFFFFF' : 'transparent',
                  color: siteReportScope === 'user' ? '#1E1A17' : '#7B6F62',
                  boxShadow: siteReportScope === 'user' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                User
              </button>
              <button
                type="button"
                onClick={() => setSiteReportScope('project')}
                style={{
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: siteReportScope === 'project' ? '#FFFFFF' : 'transparent',
                  color: siteReportScope === 'project' ? '#1E1A17' : '#7B6F62',
                  boxShadow: siteReportScope === 'project' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none'
                }}
              >
                Project
              </button>
            </div>

            {siteReportScope === 'user' ? (
              <Select
                size="sm"
                id="site-report-user-select"
                value={siteReportUser}
                onChange={(e) => { setSiteReportUser(e.target.value); setLogPage(1); }}
                options={[
                  { value: 'ALL', label: 'All Users' },
                  ...usersDirectory.map((u) => ({ value: u.name, label: u.name }))
                ]}
                style={{ width: 'auto', minWidth: '175px' }}
              />
            ) : (
              <Select
                size="sm"
                id="site-report-project-select"
                value={currentView === 'visit-logs' ? logFilterProject : photoFilterProject}
                onChange={(e) => {
                  if (currentView === 'visit-logs') { setLogFilterProject(e.target.value); setLogPage(1); }
                  else setPhotoFilterProject(e.target.value);
                }}
                options={[
                  { value: 'ALL', label: 'All Projects' },
                  ...projects.map((p) => ({ value: p.name, label: `${p.projectCode || p.code || 'PRJ'} — ${p.name}` }))
                ]}
                style={{ width: 'auto', minWidth: '195px' }}
              />
            )}

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#7B6F62' }}>
              <DatePicker
                value={siteReportFrom}
                onChange={(val) => { setSiteReportFrom(val); setLogPage(1); }}
                placeholder="Start date"
                ariaLabel="From date"
                maxDate={siteReportTo || undefined}
                rangeStart={siteReportFrom}
                rangeEnd={siteReportTo}
              />
              <span>To</span>
              <DatePicker
                value={siteReportTo}
                onChange={(val) => { setSiteReportTo(val); setLogPage(1); }}
                placeholder="End date"
                ariaLabel="To date"
                minDate={siteReportFrom || undefined}
                rangeStart={siteReportFrom}
                rangeEnd={siteReportTo}
                align="right"
              />
            </div>

            {(siteReportUser !== 'ALL' || logFilterProject !== 'ALL' || photoFilterProject !== 'ALL' || siteReportFrom || siteReportTo) && (
              <button
                type="button"
                onClick={() => {
                  setSiteReportUser('ALL');
                  setLogFilterProject('ALL');
                  setPhotoFilterProject('ALL');
                  setSiteReportFrom('');
                  setSiteReportTo('');
                  setLogPage(1);
                }}
                style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #E5DFD5', background: '#FAF8F5', fontSize: '12px', color: '#7B6F62', cursor: 'pointer' }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* VIEW 1: PROJECTS LIST VIEW */}
      {currentView === 'list' && (
        <>
          {/* 1. Filter & Search Bar */}
      <div className="projects-filter-bar">
        <div className="filter-left-controls">
          <button
            type="button"
            className={`filter-funnel-btn ${showFilters ? 'active' : ''}`}
            title="Toggle advanced filters"
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Filter"
          >
            <Filter size={16} strokeWidth={1.8} />
            <span>Filters</span>
          </button>

          <div className="projects-search-pill">
            <Search size={15} className="search-pill-icon" />
            <input
              type="text"
              placeholder="Search by code, title, client, city, or tags..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="projects-search-input"
            />
          </div>
        </div>

        {/* Quick status pills */}
        <div className="filter-right-controls">
          <div className="status-quick-pills">
            {[
              { id: 'all', label: 'All', count: summary.total || projects.length },
              { id: 'IN_PROGRESS', label: 'In Progress', count: summary.byStatus?.IN_PROGRESS || 0 },
              { id: 'NOT_STARTED', label: 'Not Started', count: summary.byStatus?.NOT_STARTED || 0 },
              { id: 'ON_HOLD', label: 'On Hold', count: summary.byStatus?.ON_HOLD || 0 },
              { id: 'COMPLETED', label: 'Completed', count: summary.byStatus?.COMPLETED || 0 }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                className={`quick-pill ${statusFilter === st.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(st.id)}
              >
                <span>{st.label}</span>
                <span className="pill-count">{st.count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Expandable Advanced Filter Toolbar */}
      {showFilters && (
        <div className="filter-expanded-drawer is-modern">
          <div className="filter-modern-fields">
            <div className="filter-modern-field">
              <span className="filter-modern-label">Priority</span>
              <Select
                size="sm"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Priorities' },
                  { value: 'URGENT', label: 'Urgent' },
                  { value: 'HIGH', label: 'High' },
                  { value: 'MEDIUM', label: 'Medium' },
                  { value: 'LOW', label: 'Low' }
                ]}
              />
            </div>

            <div className="filter-modern-field">
              <span className="filter-modern-label">Category</span>
              <Select
                size="sm"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...categoryOptions.map((cat) => ({
                    value: cat.value,
                    label: cat.label
                  }))
                ]}
              />
            </div>
          </div>

          <button
            type="button"
            className="filter-modern-reset"
            disabled={priorityFilter === 'all' && categoryFilter === 'all'}
            onClick={() => {
              setPriorityFilter('all');
              setCategoryFilter('all');
            }}
          >
            <RotateCcw size={13} />
            <span>Reset Filters</span>
          </button>
        </div>
      )}

      {/* 3. Meta / Count & Pagination Bar */}
      <div className="projects-meta-bar">
        <div className="record-counts">
          <span>Total Records: <strong className="count-highlight">{pagination.total || projects.length}</strong></span>
          <span className="meta-separator">•</span>
          <span>Showing: <strong className="count-highlight">{projects.length}</strong></span>
          {selectedProjects.length > 0 && (
            <>
              <span className="meta-separator">•</span>
              <span className="selected-count-badge">{selectedProjects.length} selected</span>
              <button
                type="button"
                className="btn-secondary-pill"
                style={{ padding: '4px 10px', fontSize: '11.5px' }}
                onClick={handleExportCsv}
              >
                <Download size={12} /> Export Selected
              </button>
              <button
                type="button"
                className="btn-secondary-pill"
                style={{ padding: '4px 10px', fontSize: '11.5px' }}
                onClick={async () => {
                  const ok = await confirm({
                    title: 'Archive Selected Projects?',
                    message: `Archive ${selectedProjects.length} selected project(s)?`,
                    confirmText: 'Archive',
                    cancelText: 'Cancel',
                    variant: 'warning'
                  });
                  if (!ok) return;
                  const results = await Promise.allSettled(
                    selectedProjects.map((id) => projectService.archiveProject(id))
                  );
                  const succeeded = results.filter((r) => r.status === 'fulfilled').length;
                  const failed = results.length - succeeded;
                  setSelectedProjects([]);
                  loadProjects(pagination.page);
                  loadSummary();
                  if (failed === 0) {
                    showToast(`Archived ${succeeded} project(s).`, 'success');
                  } else {
                    showToast(`Archived ${succeeded} project(s), ${failed} failed.`, 'error');
                  }
                }}
              >
                <Archive size={12} /> Archive
              </button>
              <button
                type="button"
                className="btn-secondary-pill"
                style={{ padding: '4px 10px', fontSize: '11.5px' }}
                onClick={() => setSelectedProjects([])}
              >
                Clear
              </button>
            </>
          )}
        </div>

        <div className="projects-pagination">
          <span className="page-indicator">Page {pagination.page} of {pagination.pages || 1}</span>
          <div className="pagination-arrows">
            <button
              type="button"
              className="page-nav-arrow"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadProjects(pagination.page - 1)}
              aria-label="Previous Page"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              className="page-nav-arrow"
              disabled={pagination.page >= (pagination.pages || 1) || loading}
              onClick={() => loadProjects(pagination.page + 1)}
              aria-label="Next Page"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Main Data Table */}
      <div className="projects-table-wrapper">
        <table className="projects-data-table">
          <thead>
            <tr>
              <th className="th-check">
                <input
                  type="checkbox"
                  className="table-checkbox"
                  checked={projects.length > 0 && selectedProjects.length === projects.length}
                  onChange={handleSelectAll}
                  aria-label="Select all projects"
                />
              </th>
              <th>Project</th>
              <th>Client</th>
              <th>Typology</th>
              <th>Budget (INR)</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Manager</th>
              <th className="th-action">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="m17-loading-cell">
                  <div className="m17-table-loader">
                    <div className="m17-spinner" />
                    <span>Loading project records...</span>
                  </div>
                </td>
              </tr>
            ) : projects.length === 0 ? (
              <tr>
                <td colSpan={10} className="no-data-cell">
                  <div className="no-data-container">
                    <Building size={44} color="var(--color-text-muted)" strokeWidth={1.2} />
                    <h3 className="no-data-title">No Projects Found</h3>
                    <p className="no-data-sub">No projects matched your active filters or search terms.</p>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={Plus}
                      onClick={() => {
                        setEditModalProject(null);
                        setFormData(initialFormState);
                        setCreateModalOpen(true);
                      }}
                    >
                      Create First Project
                    </Button>
                  </div>
                </td>
              </tr>
            ) : (
              projects.map((proj) => {
                const projId = proj._id || proj.id;
                const progressPct = proj.progress?.percent || 0;
                const managerName = resolveManager(proj);
                const managerInitial = managerName !== 'Unassigned' ? managerName.charAt(0).toUpperCase() : '?';

                const catDisplay = resolveCategory(proj);
                const typeDisplay = resolveTypology(proj);
                const areaDisplay = extractArea(proj);
                const contactPerson = extractContact(proj);
                const siteAddress = extractSiteAddress(proj);
                const targetDate = extractTargetDate(proj);

                const locationParts = [siteAddress, proj.site?.city, proj.site?.state].filter(Boolean);
                const locationDisplay = locationParts.length > 0 ? locationParts.join(', ') : (proj.site?.city || 'Location N/A');
                const contactParts = [contactPerson, proj.client?.phone].filter(Boolean);
                const contactDisplay = contactParts.length > 0 ? contactParts.join(' • ') : (proj.client?.email || null);

                return (
                  <tr
                    key={projId}
                    className="project-data-row"
                    onClick={() => navigate(`/projects/${projId}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/projects/${projId}`);
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${proj.name} dashboard`}
                  >
                    <td className="td-check" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="table-checkbox"
                        checked={selectedProjects.includes(projId)}
                        onChange={() => handleSelectRow(projId)}
                        aria-label={`Select ${proj.name}`}
                      />
                    </td>
                    <td
                      className="td-title-cell"
                      title={`${proj.name} (${proj.projectCode || proj.code || 'PRJ'})`}
                    >
                      <div className="td-title-flex">
                        <span className="card-code-pill">{proj.projectCode || proj.code || 'PRJ-0001'}</span>
                        <strong className="proj-name-link">{proj.name}</strong>
                      </div>
                    </td>
                    <td title={locationDisplay ? `${proj.client?.name || 'Client'} • ${locationDisplay}` : (proj.client?.name || 'Client')}>
                      <span className="client-name">{proj.client?.name || 'Private Client'}</span>
                    </td>
                    <td title={areaDisplay ? `${catDisplay || typeDisplay || 'Architectural'} • ${areaDisplay}` : ''}>
                      <span className="m17-cat-pill">{catDisplay || typeDisplay || 'Architectural'}</span>
                    </td>
                    <td>
                      <span className="budget-cell-val">{formatBudget(proj) || '—'}</span>
                    </td>
                    <td>
                      <Badge
                        variant={getPriorityBadgeVariant(proj.priority)}
                        className={getPriorityBadgeClass(proj.priority)}
                      >
                        {proj.priority || 'MEDIUM'}
                      </Badge>
                    </td>
                    <td title={targetDate ? `Target Handover: ${targetDate}` : ''}>
                      <Badge
                        variant={getStatusBadgeVariant(proj.status)}
                        className={getStatusBadgeClass(proj.status)}
                      >
                        {proj.status ? proj.status.replace('_', ' ') : 'NOT STARTED'}
                      </Badge>
                    </td>
                    <td>
                      <div className="progress-cell-wrapper">
                        <div className="progress-bar-bg">
                          <div
                            className={`progress-bar-fill ${progressPct === 100 ? 'done' : ''}`}
                            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                          />
                        </div>
                        <span className="progress-text-label">{progressPct}%</span>
                      </div>
                    </td>
                    <td>
                      <div className="manager-cell" title={proj.manager?.email || ''}>
                        <span className="manager-avatar">{managerInitial}</span>
                        <span className="manager-name">{managerName}</span>
                      </div>
                    </td>
                    <td className="td-action" onClick={(e) => e.stopPropagation()}>
                      <div className="row-action-btns" style={{ justifyContent: 'center' }}>
                        <Dropdown
                          align="right"
                          trigger={({ isOpen }) => (
                            <button
                              type="button"
                              className={`row-btn ${isOpen ? 'active' : ''}`}
                              title="Project actions"
                              aria-haspopup="true"
                              aria-expanded={isOpen}
                            >
                              <MoreVertical size={15} />
                            </button>
                          )}
                        >
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => navigate(`/projects/${projId}`)}
                          >
                            <Eye size={15} className="dropdown-item-icon" />
                            <span>Open Project Dashboard</span>
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => handleOpenEdit(proj)}
                          >
                            <Edit size={15} className="dropdown-item-icon" />
                            <span>Edit Project</span>
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => {
                              setStatusModalProject(proj);
                              setTargetStatus(proj.status || 'IN_PROGRESS');
                            }}
                          >
                            <ShieldCheck size={15} className="dropdown-item-icon" />
                            <span>Change Status</span>
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => handleDuplicateProject(proj)}
                          >
                            <Copy size={15} className="dropdown-item-icon" />
                            <span>Duplicate Structure</span>
                          </button>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => handleToggleArchive(proj)}
                          >
                            <Archive size={15} className="dropdown-item-icon" />
                            <span>{proj.isArchived ? 'Unarchive Project' : 'Archive Project'}</span>
                          </button>
                          <div className="dropdown-divider" />
                          <button
                            type="button"
                            className="dropdown-item text-danger"
                            onClick={() => handleDeleteProject(projId, proj.name)}
                          >
                            <Trash2 size={15} className="dropdown-item-icon" />
                            <span>Move to Trash (30d)</span>
                          </button>
                        </Dropdown>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  )}

      {/* VIEW 2: SITE VISIT LOGS */}
      {currentView === 'visit-logs' && (() => {
        const filterLogProj = logFilterProject !== 'ALL'
          ? projects.find((p) => (p._id || p.id) === logFilterProject || p.name === logFilterProject)
          : null;
        const filteredSiteLogs = siteLogs.filter((log) => {
          if (siteReportScope === 'project' && logFilterProject !== 'ALL') {
            const matchById = filterLogProj && log.projectId && String(log.projectId) === String(filterLogProj._id || filterLogProj.id);
            const targetName = (filterLogProj?.name || logFilterProject).toLowerCase();
            const matchByName = (log.project || '').toLowerCase() === targetName || (log.project || '').toLowerCase().includes(targetName);
            if (!matchById && !matchByName) return false;
          }
          if (siteReportScope === 'user' && siteReportUser !== 'ALL') {
            if (!(log.engineer || '').toLowerCase().includes(siteReportUser.toLowerCase())) return false;
          }
          const logDay = log.date ? String(log.date).slice(0, 10) : '';
          if (siteReportFrom && logDay && logDay < siteReportFrom) return false;
          if (siteReportTo && logDay && logDay > siteReportTo) return false;
          return true;
        });

        const totalLogs = filteredSiteLogs.length;
        const totalPages = Math.max(1, Math.ceil(totalLogs / LOGS_PER_PAGE));
        const safePage = Math.min(logPage, totalPages);
        const startIndex = (safePage - 1) * LOGS_PER_PAGE;
        const paginatedLogs = filteredSiteLogs.slice(startIndex, startIndex + LOGS_PER_PAGE);

        const uniqueDays = new Set(filteredSiteLogs.map((l) => String(l.date || '').slice(0, 10)).filter(Boolean)).size;
        const uniqueUsers = new Set(filteredSiteLogs.map((l) => l.engineer).filter(Boolean)).size;
        const totalSiteHours = filteredSiteLogs.reduce((sum, l) => sum + (Number(l.hoursWorked) || 0), 0);

        const exportVisitReport = () => {
          downloadExcelWorkbook({
            sheetName: 'Site Visit Logs',
            headers: ['No.', 'User Name', 'Project', 'Date', 'Duration (hrs)', 'Observation'],
            rows: filteredSiteLogs.map((l, idx) => [
              idx + 1,
              l.engineer || '',
              l.project || '',
              String(l.date || '').slice(0, 10),
              l.hoursWorked || 8,
              l.summary || ''
            ]),
            filename: `site-visit-report-${new Date().toISOString().slice(0, 10)}.xlsx`
          });
        };

        return (
          <div className="site-visit-logs-view">
            {/* Summary Metrics + View All + Report Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="subview-stats-pill">Total Days Visit <strong>{uniqueDays}</strong></span>
                <span className="subview-stats-pill">Total Users Visit <strong>{uniqueUsers}</strong></span>
                <span className="subview-stats-pill">Total Duration <strong>{totalSiteHours}:00:00</strong></span>
                <button
                  type="button"
                  className="btn-secondary-pill"
                  onClick={() => {
                    setSiteReportUser('ALL');
                    setLogFilterProject('ALL');
                    setSiteReportFrom('');
                    setSiteReportTo('');
                    setLogPage(1);
                  }}
                >
                  <MapPin size={14} /> View All
                </button>
                <button type="button" className="btn-secondary-pill" onClick={exportVisitReport}>
                  <Download size={14} /> Report
                </button>
              </div>
              <span style={{ fontSize: '12.5px', color: '#7B6F62' }}>
                Total Record: <strong>{totalLogs}</strong> | Current Records: <strong>{paginatedLogs.length}</strong>
              </span>
            </div>

            {/* Simple, Professional Architectural Site Logs Table Listing */}
            <div className="subview-table-wrapper">
              <table className="subview-data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Project</th>
                    <th>Architect / Engineer</th>
                    <th>Site Observation / Inspection</th>
                    <th>Active Trades</th>
                    <th>Weather</th>
                    <th>Labor</th>
                    <th>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSiteLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="no-data-cell">
                        <div className="empty-subview-card">
                          <ClipboardList size={36} className="empty-subview-icon" />
                          <h4>No Site Visit Logs Recorded</h4>
                          <p>Record site visit observations, labor count, weather, and contractor progress logs for projects.</p>
                          <button
                            type="button"
                            className="btn-primary-pill"
                            onClick={() => setIsLogModalOpen(true)}
                          >
                            <Plus size={15} /> Record First Visit Log
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((log) => (
                      <tr key={log.id} className="subview-data-row">
                        <td className="log-td-date">
                          <span className="log-date-text">
                            {log.date ? new Date(log.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent'}
                          </span>
                        </td>
                        <td className="log-td-project">
                          <strong className="log-project-title" title={log.project}>{log.project}</strong>
                        </td>
                        <td className="log-td-engineer">
                          <div className="log-engineer-inline">
                            <User size={13} className="log-inline-icon" />
                            <span>{log.engineer}</span>
                          </div>
                        </td>
                        <td className="log-td-summary" title={log.summary}>
                          <span className="log-summary-line">{log.summary || 'Routine architectural site progress and reinforcement checking completed.'}</span>
                        </td>
                        <td className="log-td-trade">
                          <span className="log-trade-tag">{log.tradeBreakdown || 'General Civil'}</span>
                        </td>
                        <td className="log-td-weather">
                          <div className="log-weather-inline">
                            <Sun size={13} className="log-inline-icon" />
                            <span>{log.weather}</span>
                          </div>
                        </td>
                        <td className="log-td-labor">
                          <span className="log-labor-pill">
                            <HardHat size={12} className="log-inline-icon" />
                            <span>{log.laborCount != null ? log.laborCount : 0}</span>
                          </span>
                        </td>
                        <td className="log-td-hours">
                          <span className="log-hours-text">{log.hoursWorked || 8}h</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Elegant Studio Pagination Bar */}
            {totalPages > 1 && (
              <div className="subview-pagination-bar">
                <div className="pagination-info">
                  Showing <strong>{startIndex + 1}</strong>–<strong>{Math.min(startIndex + LOGS_PER_PAGE, totalLogs)}</strong> of <strong>{totalLogs}</strong> site visit logs
                </div>

                <div className="pagination-controls">
                  <button
                    type="button"
                    className="subview-page-btn arrow"
                    disabled={safePage <= 1}
                    onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous Page"
                  >
                    <ChevronLeft size={15} />
                    <span>Previous</span>
                  </button>

                  <div className="page-numbers-group">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={`subview-page-num ${safePage === pageNum ? 'active' : ''}`}
                        onClick={() => setLogPage(pageNum)}
                      >
                        {pageNum}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="subview-page-btn arrow"
                    disabled={safePage >= totalPages}
                    onClick={() => setLogPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next Page"
                  >
                    <span>Next</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* VIEW 3: SITE REPORTS -> PHOTOS */}
      {currentView === 'photos' && (() => {
        const filterPhotoProj = photoFilterProject !== 'ALL'
          ? projects.find((p) => (p._id || p.id) === photoFilterProject || p.name === photoFilterProject)
          : null;
        const filteredPhotos = projectPhotos.filter((photo) => {
          if (siteReportScope === 'project' && photoFilterProject !== 'ALL') {
            const matchById = filterPhotoProj && photo.projectId && String(photo.projectId) === String(filterPhotoProj._id || filterPhotoProj.id);
            const targetName = (filterPhotoProj?.name || photoFilterProject).toLowerCase();
            const matchByName = (photo.project || '').toLowerCase() === targetName || (photo.project || '').toLowerCase().includes(targetName);
            if (!matchById && !matchByName) return false;
          }
          if (siteReportScope === 'user' && siteReportUser !== 'ALL') {
            if (!(photo.photographer || '').toLowerCase().includes(siteReportUser.toLowerCase())) return false;
          }
          if (siteReportFrom && photo.date && photo.date < siteReportFrom) return false;
          if (siteReportTo && photo.date && photo.date > siteReportTo) return false;
          return true;
        });

        const exportPhotosReport = () => {
          downloadExcelWorkbook({
            sheetName: 'Site Photos',
            headers: ['No.', 'Date', 'Project', 'Area', 'Remarks', 'Photographer'],
            rows: filteredPhotos.map((p, idx) => [
              idx + 1,
              p.date || '',
              p.project || '',
              p.category || '',
              p.title || '',
              p.photographer || ''
            ]),
            filename: `site-photos-report-${new Date().toISOString().slice(0, 10)}.xlsx`
          });
        };

        return (
          <div className="site-photos-gallery-view">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <button type="button" className="btn-secondary-pill" onClick={exportPhotosReport}>
                <Download size={14} /> Report
              </button>
              <span style={{ fontSize: '12.5px', color: '#7B6F62' }}>
                Total Record: <strong>{filteredPhotos.length}</strong> | Current Records: <strong>{filteredPhotos.length}</strong>
              </span>
            </div>

            <div className="subview-table-wrapper">
              <table className="subview-data-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Date</th>
                    <th>Project Code &amp; Title</th>
                    <th>Area</th>
                    <th>Remarks</th>
                    <th>Media</th>
                  </tr>
                </thead>
                <tbody>
                  {photosLoading ? (
                    <tr>
                      <td colSpan={6} className="empty-subview-cell">
                        Loading site photos from studio drive...
                      </td>
                    </tr>
                  ) : filteredPhotos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-subview-cell">
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '20px 0' }}>
                          <Camera size={28} color="#B89A74" />
                          <span style={{ fontWeight: 600, color: '#1E1A17' }}>No site photos found</span>
                          <Button size="sm" variant="primary" icon={Plus} onClick={() => setPhotoModalOpen(true)}>
                            Upload Site Photo
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredPhotos.map((photo, idx) => (
                      <tr key={photo.id}>
                        <td>{idx + 1}</td>
                        <td>{photo.date}</td>
                        <td className="log-td-project">{photo.project}</td>
                        <td><Badge variant="neutral">{photo.category}</Badge></td>
                        <td>{photo.title}</td>
                        <td>
                          {photo.imageUrl ? (
                            <img
                              src={photo.imageUrl}
                              alt={photo.title}
                              onClick={() => setPreviewPhoto(photo)}
                              style={{ width: '56px', height: '40px', objectFit: 'cover', borderRadius: '6px', cursor: 'pointer', border: '1px solid #E5DFD5' }}
                              title="Click to preview"
                            />
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Download}
                              onClick={() => driveService.downloadFile(photo.id, photo.title)}
                            >
                              View
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Record Site Visit Log Modal */}
      <Modal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        title="Record Site Visit Log"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const chosenName = newLogForm.project || projects[0]?.name || '';
            const matchedProj = projects.find((p) => p.name === chosenName || (p._id || p.id) === chosenName) || projects[0];
            if (!matchedProj) {
              showToast('Please select a valid project before recording a visit log.', 'error');
              return;
            }
            const newEntry = {
              id: `log_${Date.now()}`,
              projectId: matchedProj._id || matchedProj.id,
              project: matchedProj.name || chosenName || 'Studio Project',
              engineer: newLogForm.engineer || user?.name || usersDirectory[0]?.name || 'Studio Architect',
              weather: newLogForm.weather || 'Sunny (32°C)',
              laborCount: Number(newLogForm.laborCount) || 16,
              hoursWorked: Number(newLogForm.hoursWorked) || 8,
              summary: newLogForm.summary || 'Routine architectural site progress and reinforcement checking completed.',
              tradeBreakdown: newLogForm.tradeBreakdown || 'Civil & Masons',
              date: new Date().toISOString()
            };
            try {
              await logService.createLog(newEntry);
              const refreshed = await logService.getLogs().catch(() => null);
              if (Array.isArray(refreshed) && refreshed.length > 0) {
                setSiteLogs(refreshed);
              } else {
                setSiteLogs((prev) => [newEntry, ...prev.filter((l) => l.id !== newEntry.id)]);
              }
              setIsLogModalOpen(false);
              setNewLogForm({
                project: '',
                engineer: '',
                weather: 'Sunny (32°C)',
                laborCount: '18',
                hoursWorked: '8',
                tradeBreakdown: '',
                summary: ''
              });
              showToast('Site visit log recorded successfully', 'success');
            } catch (err) {
              showToast(extractErrorMessage(err, 'Failed to record site visit log'), 'error');
            }
          }}
          className="subview-modal-form"
        >
          <div className="form-group">
            <Select
              label="Select Project *"
              id="new-log-project"
              value={newLogForm.project}
              onChange={(e) => setNewLogForm((prev) => ({ ...prev, project: e.target.value }))}
              options={projects.length > 0 ? projects.map((p) => ({ value: p.name, label: p.name })) : [
                { value: '', label: 'No projects available' }
              ]}
              required
            />
          </div>

          <div className="form-grid-2">
            <Input
              label="Site Engineer / Architect *"
              value={newLogForm.engineer}
              onChange={(e) => setNewLogForm({ ...newLogForm, engineer: e.target.value })}
              required
            />
            <Input
              label="Weather Conditions *"
              value={newLogForm.weather}
              onChange={(e) => setNewLogForm({ ...newLogForm, weather: e.target.value })}
              required
            />
          </div>

          <div className="form-grid-2">
            <Input
              label="Labor Count on Site *"
              type="number"
              value={newLogForm.laborCount}
              onChange={(e) => setNewLogForm({ ...newLogForm, laborCount: e.target.value })}
              required
            />
            <Input
              label="Hours Worked *"
              type="number"
              value={newLogForm.hoursWorked}
              onChange={(e) => setNewLogForm({ ...newLogForm, hoursWorked: e.target.value })}
              required
            />
          </div>

          <div className="form-grid-1">
            <Input
              label="Active Contractors & Trades *"
              value={newLogForm.tradeBreakdown}
              onChange={(e) => setNewLogForm({ ...newLogForm, tradeBreakdown: e.target.value })}
              placeholder="Enter trades or crew deployed"
              required
            />
          </div>

          <div className="form-grid-1">
            <div className="form-field">
              <label className="form-label">Observations, Snags & Quality Notes *</label>
              <textarea
                className="form-input"
                style={{ width: '100%', height: '84px', padding: '10px 14px', resize: 'vertical' }}
                rows={3}
                value={newLogForm.summary}
                onChange={(e) => setNewLogForm({ ...newLogForm, summary: e.target.value })}
                placeholder="Describe work completed, quality checks passed, or issues noted on site..."
                required
              />
            </div>
          </div>

          <div className="form-actions-row">
            <Button variant="secondary" onClick={() => setIsLogModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={Plus}>
              Save Visit Log
            </Button>
          </div>
        </form>
      </Modal>

      {/* Upload Site Photo Modal */}
      <Modal
        isOpen={photoModalOpen}
        onClose={() => {
          if (!photoUploading) setPhotoModalOpen(false);
        }}
        title="Upload Site Progress Photo"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const targetProjectId = newPhotoForm.projectId || projects[0]?._id || projects[0]?.id;
            if (!targetProjectId) {
              showToast('Please select a project first', 'error');
              return;
            }
            if (!newPhotoForm.file) {
              showToast('Please select an image file to upload', 'error');
              return;
            }
            setPhotoUploading(true);
            try {
              const normalized = await normalizeFileForUpload(newPhotoForm.file);
              const trimmedTitle = newPhotoForm.title?.trim();
              let fileToUpload = normalized;
              if (trimmedTitle) {
                const origName = normalized.name || 'photo.jpg';
                const dotIdx = origName.lastIndexOf('.');
                const ext = dotIdx !== -1 ? origName.slice(dotIdx) : '.jpg';
                const safeTitle = trimmedTitle.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);
                fileToUpload = new File([normalized], `${safeTitle}${ext}`, { type: normalized.type });
              }
              const browseRoot = await driveService.browse({ space: 'PROJECT', projectId: targetProjectId }).catch(() => null);
              const siteFolder = (browseRoot?.folders || []).find((fld) =>
                /(site|photo|progress|media)/i.test(fld.name || '')
              );
              const formDataUpload = new FormData();
              formDataUpload.append('projectId', targetProjectId);
              if (siteFolder?._id || siteFolder?.id) {
                formDataUpload.append('folderId', siteFolder._id || siteFolder.id);
              }
              formDataUpload.append('files', fileToUpload);
              await driveService.uploadFiles(formDataUpload);
              setPhotoModalOpen(false);
              setNewPhotoForm({ projectId: '', title: '', category: 'Site Progress', file: null });
              showToast('Site photo uploaded to project drive', 'success');
              loadSitePhotos(projects);
            } catch (err) {
              showToast(extractErrorMessage(err, 'Failed to upload site photo'), 'error');
            } finally {
              setPhotoUploading(false);
            }
          }}
          className="subview-modal-form"
        >
          <div className="form-group">
            <Select
              label="Project *"
              id="new-photo-project"
              value={newPhotoForm.projectId || projects[0]?._id || projects[0]?.id || ''}
              onChange={(e) => setNewPhotoForm({ ...newPhotoForm, projectId: e.target.value })}
              options={projects.map((p) => ({ value: p._id || p.id, label: p.name }))}
              required
            />
          </div>

          <Input
            label="Photo Title / Description"
            value={newPhotoForm.title}
            onChange={(e) => setNewPhotoForm({ ...newPhotoForm, title: e.target.value })}
            placeholder="Enter inspection title"
          />

          <div className="form-group">
            <label className="form-label">Site Photo File (JPEG, PNG, WebP) *</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => setNewPhotoForm({ ...newPhotoForm, file: e.target.files?.[0] || null })}
              required
              disabled={photoUploading}
            />
          </div>

          <div className="modal-actions-row">
            <Button variant="secondary" onClick={() => setPhotoModalOpen(false)} disabled={photoUploading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={Camera} disabled={photoUploading}>
              {photoUploading ? 'Uploading...' : 'Upload Photo'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Photo Lightbox Preview Modal */}
      {previewPhoto && (
        <Modal
          isOpen={Boolean(previewPhoto)}
          onClose={() => setPreviewPhoto(null)}
          title={`${previewPhoto.title} (${previewPhoto.project})`}
          maxWidth="740px"
        >
          <div className="photo-lightbox-body">
            <img src={previewPhoto.imageUrl} alt={previewPhoto.title} className="lightbox-img" />
            <div className="lightbox-meta">
              <div>
                <strong>Project:</strong> {previewPhoto.project} • <strong>Category:</strong> {previewPhoto.category}
              </div>
              <div style={{ color: '#7B6F62', fontSize: '12px' }}>
                Captured on {previewPhoto.date} by {previewPhoto.photographer}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
              <Button variant="secondary" onClick={() => setPreviewPhoto(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* 5. Project Dashboard View / Management Modal */}
      {viewModalProject && (
        <Modal
          isOpen={Boolean(viewModalProject)}
          onClose={handleCloseViewModal}
          title={
            <div className="pmodal-header-nav">
              <span className="pmodal-header-name">{viewModalProject.name}</span>
              <span className="pmodal-header-code">{viewModalProject.projectCode}</span>
            </div>
          }
          maxWidth="940px"
        >
          <div className="project-detail-modal-body">
            {/* Architectural Hero Card */}
            <div className="project-detail-hero">
              <div className="detail-hero-left">
                <div className="hero-status-row">
                  <span className={`pmodal-status-badge status-${(viewModalProject.status || 'not_started').toLowerCase().replace(/\s+/g, '_')}`}>
                    <span className="status-dot-indicator" />
                    {viewModalProject.status ? viewModalProject.status.replace(/_/g, ' ') : 'Not Started'}
                  </span>
                  <span className="pmodal-priority-pill">
                    {viewModalProject.priority || 'MEDIUM'} PRIORITY
                  </span>
                  {[resolveCategory(viewModalProject), resolveTypology(viewModalProject)].filter(Boolean).length > 0 && (
                    <span className="pmodal-type-pill">
                      {[resolveCategory(viewModalProject), resolveTypology(viewModalProject)].filter(Boolean).join(' • ')}
                    </span>
                  )}
                </div>

                <h2 className="hero-project-name">{viewModalProject.name}</h2>

                <div className="hero-meta-row">
                  <div className="hero-meta-item">
                    <User size={13} className="hero-meta-icon" />
                    <strong className="capitalize">{viewModalProject.client?.name || 'Private Client'}</strong>
                  </div>
                  <span className="hero-meta-divider">•</span>
                  <div className="hero-meta-item">
                    <MapPin size={13} className="hero-meta-icon" />
                    <span className="capitalize">{[viewModalProject.site?.city, viewModalProject.site?.state].filter(Boolean).join(', ') || 'Location N/A'}</span>
                  </div>
                  {extractArea(viewModalProject) && (
                    <>
                      <span className="hero-meta-divider">•</span>
                      <div className="hero-meta-item">
                        <Layers size={13} className="hero-meta-icon" />
                        <span>{extractArea(viewModalProject)}</span>
                      </div>
                    </>
                  )}
                  {formatBudget(viewModalProject) && (
                    <>
                      <span className="hero-meta-divider">•</span>
                      <div className="hero-meta-item hero-budget-item">
                        <IndianRupee size={12} className="hero-meta-icon" />
                        <span>{formatBudget(viewModalProject)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Client Portal Access Card */}
              <div className="detail-portal-card">
                <div className="portal-header-row">
                  <div className="portal-live-tag">
                    <span className="portal-live-dot" />
                    <span>Client Portal</span>
                  </div>
                  <span className="portal-chip-secure">Guest Access</span>
                </div>
                <div className="portal-action-group">
                  <button
                    type="button"
                    className={`copy-portal-btn ${linkCopied ? 'copied' : ''}`}
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/portal/${viewModalProject.projectCode}`);
                      setLinkCopied(true);
                      setTimeout(() => setLinkCopied(false), 2500);
                    }}
                  >
                    {linkCopied ? <Check size={13} /> : <Copy size={13} />}
                    <span>{linkCopied ? 'Portal Link Copied' : 'Copy Client Link'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Segmented Tabs */}
            <div className="project-modal-tabs-wrapper">
              <div className="project-modal-tabs">
                <button
                  type="button"
                  className={`pmodal-tab ${modalTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setModalTab('overview')}
                >
                  <FileText size={14} />
                  <span>Overview & Specs</span>
                </button>
                <button
                  type="button"
                  className={`pmodal-tab ${modalTab === 'stages' ? 'active' : ''}`}
                  onClick={() => setModalTab('stages')}
                >
                  <Layers size={14} />
                  <span>Stages & Progress</span>
                  <span className="pmodal-count-pill">{stages.length}</span>
                </button>
                <button
                  type="button"
                  className={`pmodal-tab ${modalTab === 'team' ? 'active' : ''}`}
                  onClick={() => setModalTab('team')}
                >
                  <Users size={14} />
                  <span>Team Members</span>
                  <span className="pmodal-count-pill">{viewModalProject.members?.length || 1}</span>
                </button>
                <button
                  type="button"
                  className={`pmodal-tab ${modalTab === 'activity' ? 'active' : ''}`}
                  onClick={() => {
                    setModalTab('activity');
                    loadProjectActivity(viewModalProject._id || viewModalProject.id);
                  }}
                >
                  <Clock size={14} />
                  <span>Activity</span>
                  {projectActivity.length > 0 && (
                    <span className="pmodal-count-pill">{projectActivity.length}</span>
                  )}
                </button>
              </div>
            </div>

            {/* Tab 1: Overview */}
            {modalTab === 'overview' && (
              <div className="pmodal-tab-content">
                {/* 3 Cohesive Architectural Specification Cards */}
                <div className="pmodal-specs-sections">
                  {/* Group 1: Project Identity & Typology */}
                  <div className="pmodal-spec-group">
                    <div className="spec-group-header">
                      <Building size={14} />
                      <span>Project Identity & Typology</span>
                    </div>
                    <div className="spec-group-body">
                      <div className="spec-item">
                        <span className="spec-label">Typology / Category</span>
                        <span className="spec-value capitalize">
                          {[resolveCategory(viewModalProject), resolveTypology(viewModalProject)].filter(Boolean).join(' • ') || 'Architectural Design'}
                        </span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Built-Up Area</span>
                        <span className="spec-value">{extractArea(viewModalProject) || 'Not Specified'}</span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Estimated Budget</span>
                        <span className="spec-value-budget">{formatBudget(viewModalProject) || '—'}</span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Client Portal</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="spec-value-code">{viewModalProject.projectCode}</span>
                          <Button
                            size="sm"
                            variant={viewModalProject.clientPortalEnabled === false ? 'secondary' : 'primary'}
                            onClick={async () => {
                              const pid = viewModalProject._id || viewModalProject.id;
                              const nextEnabled = viewModalProject.clientPortalEnabled === false;
                              try {
                                await projectService.setClientPortalVisibility(pid, nextEnabled);
                                setViewModalProject((prev) => ({ ...prev, clientPortalEnabled: nextEnabled }));
                                setProjects((prev) => prev.map((p) => ((p._id || p.id) === pid ? { ...p, clientPortalEnabled: nextEnabled } : p)));
                                showToast(nextEnabled ? 'Client Portal enabled for this project.' : 'Client Portal hidden for this project.');
                              } catch (err) {
                                showToast(extractErrorMessage(err, 'Failed to update Client Portal visibility'), 'error');
                              }
                            }}
                          >
                            {viewModalProject.clientPortalEnabled === false ? 'Portal: Off (Enable)' : 'Portal: Visible'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Group 2: Client & Site Location */}
                  <div className="pmodal-spec-group">
                    <div className="spec-group-header">
                      <MapPin size={14} />
                      <span>Client & Site Location</span>
                    </div>
                    <div className="spec-group-body">
                      <div className="spec-item">
                        <span className="spec-label">Client Name</span>
                        <span className="spec-value capitalize">{viewModalProject.client?.name || 'Private Client'}</span>
                        {(viewModalProject.client?.contactPerson || extractContact(viewModalProject)) && (
                          <span className="spec-sub">Attn: {viewModalProject.client?.contactPerson || extractContact(viewModalProject)}</span>
                        )}
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Client Contact</span>
                        <div className="spec-contact-links">
                          {viewModalProject.client?.phone ? (
                            <a href={`tel:${viewModalProject.client.phone}`} className="spec-contact-link">
                              <Phone size={11} /> {viewModalProject.client.phone}
                            </a>
                          ) : (
                            <span className="spec-sub">No phone provided</span>
                          )}
                          {viewModalProject.client?.email && (
                            <a href={`mailto:${viewModalProject.client.email}`} className="spec-contact-link">
                              <Mail size={11} /> {viewModalProject.client.email}
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Site Location</span>
                        <span className="spec-value capitalize">{viewModalProject.site?.city || 'City N/A'}</span>
                        <span className="spec-sub">{[viewModalProject.site?.state, viewModalProject.site?.pincode].filter(Boolean).join(' - ') || 'India'}</span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Site Address</span>
                        <span className="spec-value">{viewModalProject.site?.line1 || viewModalProject.site?.address || extractSiteAddress(viewModalProject) || 'On file'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Group 3: Timeline & Supervision */}
                  <div className="pmodal-spec-group">
                    <div className="spec-group-header">
                      <Calendar size={14} />
                      <span>Timeline & Supervision</span>
                    </div>
                    <div className="spec-group-body">
                      <div className="spec-item">
                        <span className="spec-label">Planned Timeline</span>
                        <span className="spec-value">
                          {extractTargetDate(viewModalProject) ? `Target: ${extractTargetDate(viewModalProject)}` : 'Timeline TBD'}
                        </span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Actual Status</span>
                        <span className="spec-value">
                          <span className={`pmodal-status-badge status-${(viewModalProject.status || 'not_started').toLowerCase().replace(/\s+/g, '_')}`}>
                            <span className="status-dot-indicator" />
                            {viewModalProject.status ? viewModalProject.status.replace(/_/g, ' ') : 'Not Started'}
                          </span>
                        </span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Assigned Project Manager</span>
                        <div className="spec-manager-row">
                          <span className="spec-manager-avatar">
                            {(resolveManager(viewModalProject) || 'U').slice(0, 1).toUpperCase()}
                          </span>
                          <span className="spec-value capitalize">{resolveManager(viewModalProject)}</span>
                        </div>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Drawing Stage Progress</span>
                        <span className="spec-value">
                          {stages.length > 0 ? `${stages.filter((s) => s.status === 'DONE').length} of ${stages.length} milestones complete` : 'No stages configured'}
                        </span>
                        {stages.length > 0 && (
                          <div className="spec-mini-progress">
                            <div
                              className="spec-mini-progress-bar"
                              style={{ width: `${Math.round((stages.filter((s) => s.status === 'DONE').length / stages.length) * 100)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Scope & Architectural Brief Card */}
                {viewModalProject.description && (
                  <div className="pmodal-brief-card">
                    <div className="pmodal-brief-header">
                      <FileText size={14} />
                      <span>Project Scope & Architectural Brief</span>
                    </div>
                    <p className="pmodal-brief-text">{viewModalProject.description}</p>
                  </div>
                )}

                {/* Tags Row */}
                {viewModalProject.tags && viewModalProject.tags.length > 0 && (
                  <div className="pmodal-tags-section">
                    <span className="pmodal-tags-label"><Tag size={12} /> Tags:</span>
                    <div className="pmodal-tags-list">
                      {viewModalProject.tags.map((t, idx) => (
                        <span key={idx} className="pmodal-tag-chip">{t}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Stages & Progress */}
            {modalTab === 'stages' && (
              <div className="pmodal-tab-content">
                <div className="stages-header-banner">
                  <div>
                    <h4>Project Drawing & Execution Stages</h4>
                    <p>Track drawing package milestones, approval stages, and overall completion progress.</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Sparkles}
                      onClick={handleApplyDefaultStages}
                    >
                      Apply Standard Stages
                    </Button>
                  </div>
                </div>

                {/* Progress bar gauge + Auto/Manual Mode Controls */}
                <div className="m17-stage-progress-card">
                  <div className="stage-progress-label-row">
                    <span>Overall Project Progress:</span>
                    <strong>{viewModalProject.progress?.percent || 0}% ({stages.filter((s) => s.status === 'DONE').length} of {stages.length} done)</strong>
                  </div>
                  <div className="stage-progress-track">
                    <div
                      className="stage-progress-indicator"
                      style={{ width: `${Math.min(100, Math.max(0, viewModalProject.progress?.percent || 0))}%` }}
                    />
                  </div>

                  {/* Mode switcher & slider */}
                  <div className="progress-mode-bar">
                    <div className="mode-toggle-group">
                      <button
                        type="button"
                        className={`mode-btn ${(viewModalProject.progress?.mode || 'STAGES') === 'STAGES' || viewModalProject.progress?.mode === 'AUTO' ? 'active' : ''}`}
                        onClick={() => handleToggleProgressMode('STAGES')}
                      >
                        Automatic Progress
                      </button>
                      <button
                        type="button"
                        className={`mode-btn ${viewModalProject.progress?.mode === 'MANUAL' ? 'active' : ''}`}
                        onClick={() => handleToggleProgressMode('MANUAL', manualProgressInput)}
                      >
                        Manual Override
                      </button>
                    </div>

                    {viewModalProject.progress?.mode === 'MANUAL' && (
                      <div className="manual-progress-slider-box">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={manualProgressInput}
                          onChange={(e) => setManualProgressInput(Number(e.target.value))}
                          onMouseUp={() => handleToggleProgressMode('MANUAL', manualProgressInput)}
                          onTouchEnd={() => handleToggleProgressMode('MANUAL', manualProgressInput)}
                        />
                        <span className="manual-val-label">{manualProgressInput}%</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Stages List */}
                <div className="m17-stages-list">
                  {stagesLoading ? (
                    <div className="pmodal-loading">Loading stages...</div>
                  ) : stages.length === 0 ? (
                    <div className="no-stages-box">
                      <p>No drawing stages configured yet for this project.</p>
                      <Button size="sm" variant="primary" onClick={handleApplyDefaultStages}>
                        Populate Default Architectural Stages
                      </Button>
                    </div>
                  ) : (
                    stages.map((stg, idx) => (
                      <div key={stg._id || stg.id} className="m17-stage-item">
                        <div className="stage-order-box" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span className="stage-order-num">{idx + 1}</span>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleReorderStages(idx, idx - 1)}
                              title="Move stage up"
                              style={{ border: 'none', background: 'transparent', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.25 : 0.85, padding: 0 }}
                            >
                              <ChevronUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === stages.length - 1}
                              onClick={() => handleReorderStages(idx, idx + 1)}
                              title="Move stage down"
                              style={{ border: 'none', background: 'transparent', cursor: idx === stages.length - 1 ? 'default' : 'pointer', opacity: idx === stages.length - 1 ? 0.25 : 0.85, padding: 0 }}
                            >
                              <ChevronDown size={12} />
                            </button>
                          </div>
                        </div>
                        <div className="stage-details">
                          <strong>{stg.name}</strong>
                          <span className="stage-code-text">{stg.code}</span>
                        </div>
                        <div className="stage-status-actions">
                          <Select
                            size="sm"
                            value={stg.status || 'NOT_STARTED'}
                            onChange={(e) => handleUpdateStageStatus(stg._id || stg.id, e.target.value)}
                            options={[
                              { value: 'NOT_STARTED', label: 'Not Started' },
                              { value: 'IN_PROGRESS', label: 'In Progress' },
                              { value: 'DONE', label: 'Done' },
                              { value: 'SKIPPED', label: 'Skipped' }
                            ]}
                            style={{ width: '135px' }}
                          />
                          {stg.status === 'NOT_STARTED' && (
                            <button
                              type="button"
                              className="stage-del-btn"
                              title="Delete stage (allowed for NOT_STARTED)"
                              onClick={() => handleDeleteStage(stg._id || stg.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Custom Stage Form */}
                <form onSubmit={handleAddStage} className="add-stage-inline-form">
                  <Input
                    placeholder="Enter stage name"
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    className="stage-input-field"
                  />
                  <Input
                    placeholder="Enter stage code"
                    value={newStageCode}
                    onChange={(e) => setNewStageCode(e.target.value)}
                    style={{ maxWidth: 140 }}
                  />
                  <Button size="sm" variant="primary" type="submit" icon={Plus}>
                    Add Stage
                  </Button>
                </form>
              </div>
            )}

            {/* Tab 3: Project Team Members */}
            {modalTab === 'team' && (
              <div className="pmodal-tab-content">
                <div className="team-header-banner">
                  <div>
                    <h4>Project Team & Access Permissions</h4>
                    <p>Assign studio architects, interior leads, and designated project team roles.</p>
                  </div>
                </div>

                {/* Members list */}
                <div className="m17-team-list">
                  {(viewModalProject.members || []).map((mem) => (
                    <div key={mem.userId || mem._id} className="team-member-row">
                      <div className="member-avatar-box">
                        {(mem.name || 'User').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="member-info">
                        <strong>{mem.name || 'Team Member'}</strong>
                        <span className="member-email">{mem.email || 'Company User'}</span>
                      </div>
                      <div className="member-role-badge">
                        <Select
                          size="sm"
                          value={mem.role || 'MEMBER'}
                          onChange={(e) => handleUpdateMemberRole(mem.userId || mem._id, e.target.value)}
                          options={[
                            { value: 'MEMBER', label: 'MEMBER' },
                            { value: 'LEAD', label: 'LEAD' },
                            { value: 'VIEWER', label: 'VIEWER' },
                            { value: 'MANAGER', label: 'MANAGER' }
                          ]}
                          style={{ width: '115px' }}
                        />
                      </div>
                      <div className="member-actions">
                        {mem.role !== 'MANAGER' && (
                          <button
                            type="button"
                            className="member-remove-btn"
                            title="Remove from project"
                            onClick={() => handleRemoveTeamMember(mem.userId || mem._id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Team Member */}
                <form onSubmit={handleAddTeamMember} className="add-member-form">
                  <Select
                    size="sm"
                    value={selectedUserToAdd}
                    onChange={(e) => setSelectedUserToAdd(e.target.value)}
                    placeholder="Select Company User to Add..."
                    options={[
                      { value: '', label: 'Select Company User to Add...' },
                      ...usersDirectory.map((u) => ({
                        value: u._id || u.id,
                        label: u.name,
                        sublabel: u.designation || u.email
                      }))
                    ]}
                    style={{ flex: 1 }}
                  />

                  <Select
                    size="sm"
                    value={selectedRoleToAdd}
                    onChange={(e) => setSelectedRoleToAdd(e.target.value)}
                    options={[
                      { value: 'MEMBER', label: 'MEMBER' },
                      { value: 'LEAD', label: 'LEAD' },
                      { value: 'VIEWER', label: 'VIEWER' },
                      { value: 'MANAGER', label: 'MANAGER (Reassign)' }
                    ]}
                    style={{ width: '165px' }}
                  />

                  <Button size="sm" variant="primary" type="submit" icon={Plus}>
                    Assign to Project
                  </Button>
                </form>
              </div>
            )}

            {/* Tab 5: Project Activity Logs (GET /projects/{id}/activity) */}
            {modalTab === 'activity' && (
              <div className="pmodal-tab-content">
                {activityLoading ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#7B6F62', fontSize: '13px' }}>
                    Loading project activity logs...
                  </div>
                ) : projectActivity.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#7B6F62', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <Clock size={24} style={{ margin: '0 auto 8px', opacity: 0.55 }} />
                    <div style={{ fontWeight: 600, color: '#1E1A17', marginBottom: '4px' }}>No Activity Recorded Yet</div>
                    <div style={{ fontSize: '12.5px' }}>Status transitions, stage updates, and member assignments will appear here.</div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
                    {projectActivity.map((act, idx) => (
                      <div
                        key={act._id || act.id || idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '12px',
                          padding: '12px 14px',
                          background: '#FAF8F5',
                          border: '1px solid #E8E3DB',
                          borderRadius: '10px'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#1E1A17' }}>
                            {act.action || act.type || 'Project Update'}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#7B6F62', marginTop: '2px' }}>
                            {act.description || act.message || act.summary || 'Activity logged'}
                          </div>
                          {(act.actorName || act.user?.name) && (
                            <div style={{ fontSize: '11.5px', color: '#B89A74', fontWeight: 600, marginTop: '4px' }}>
                              By {act.actorName || act.user?.name}
                            </div>
                          )}
                        </div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', color: '#7B6F62', whiteSpace: 'nowrap', flexShrink: 0 }}>
                          <Clock size={12} />
                          <span>{act.createdAt ? new Date(act.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pmodal-footer">
              <Button variant="secondary" onClick={handleCloseViewModal}>
                Close Record
              </Button>
              <Button
                variant="primary"
                icon={Edit}
                onClick={() => {
                  const proj = viewModalProject;
                  handleCloseViewModal();
                  handleOpenEdit(proj);
                }}
              >
                Edit Project
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* 6. Simple & Elegant Architectural Project Modal */}
      <ProjectModal
        isOpen={createModalOpen || Boolean(editModalProject)}
        onClose={() => {
          setCreateModalOpen(false);
          setEditModalProject(null);
        }}
        projectToEdit={editModalProject}
        onSaved={() => {
          loadProjects(1);
          loadSummary();
        }}
      />

      {/* 7. Status Machine Modal (Module M1.7 Requirement) */}
      {statusModalProject && (
        <Modal
          isOpen={Boolean(statusModalProject)}
          onClose={() => setStatusModalProject(null)}
          title={`Transition Status: ${statusModalProject.projectCode}`}
          maxWidth="520px"
        >
          <form onSubmit={handleStatusTransition} className="status-modal-form">
            <div className="status-current-box">
              <span>Current Status:</span>
              <Badge
                variant={getStatusBadgeVariant(statusModalProject.status)}
                className={getStatusBadgeClass(statusModalProject.status)}
              >
                {statusModalProject.status ? statusModalProject.status.replace('_', ' ') : 'NOT STARTED'}
              </Badge>
            </div>

            <div>
              <Select
                label="Target Status"
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                options={[
                  { value: 'NOT_STARTED', label: 'Not Started', sublabel: 'Initial stage' },
                  { value: 'IN_PROGRESS', label: 'In Progress', sublabel: 'Sets actual start date' },
                  { value: 'ON_HOLD', label: 'On Hold', sublabel: 'Requires reason' },
                  { value: 'COMPLETED', label: 'Completed', sublabel: 'Sets actual completion date' },
                  { value: 'CANCELLED', label: 'Cancelled', sublabel: 'Requires reason' }
                ]}
              />
            </div>

            {(targetStatus === 'ON_HOLD' || targetStatus === 'CANCELLED') && (
              <div>
                <label className="m17-field-label">Mandatory Reason *</label>
                <textarea
                  className="m17-textarea-input"
                  rows={2}
                  required
                  placeholder="Explain why this project is being paused or cancelled..."
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
            )}

            <div className="form-action-row">
              <Button variant="secondary" type="button" onClick={() => setStatusModalProject(null)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit">
                Execute Transition
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* 8. Trash Bin Modal */}
      {trashModalOpen && (
        <Modal
          isOpen={trashModalOpen}
          onClose={() => setTrashModalOpen(false)}
          title="Trash Bin — Deleted Projects"
          maxWidth="700px"
        >
          <div className="trash-modal-content">
            <div className="trash-banner-info">
              <AlertTriangle size={18} color="#C4841D" />
              <span>
                Deleted projects are safely retained here for 30 days before permanent deletion. You can restore any project at any time.
              </span>
            </div>

            {trashedProjects.length === 0 ? (
              <div className="no-trash-box">
                <CheckCircle2 size={32} color="#5E7A6B" />
                <p>Trash bin is empty. No projects scheduled for purge.</p>
              </div>
            ) : (
              <div className="trashed-items-list">
                {trashedProjects.map((p) => (
                  <div key={p._id || p.id} className="trashed-item-row">
                    <div className="trashed-info">
                      <strong>{p.name}</strong>
                      <span className="trashed-meta">
                        Code: {p.projectCode} • Deleted on: {new Date(p.deletedAt || Date.now()).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="trashed-days-badge">
                      <span className="days-left-count">{p.daysLeft ?? 30} days</span>
                      <span className="days-sub">left until purge</span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={RotateCcw}
                      onClick={() => handleRestoreProject(p._id || p.id)}
                    >
                      Restore
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="pmodal-footer">
              <Button variant="secondary" onClick={() => setTrashModalOpen(false)}>
                Close Bin
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default ProjectsPage;
