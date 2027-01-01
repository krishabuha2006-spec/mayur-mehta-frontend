import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Layers,
  Search,
  Plus,
  Eye,
  Bookmark,
  Share2,
  Tag,
  Download,
  RefreshCw,
  FolderPlus,
  Trash2,
  Image as ImageIcon,
  ExternalLink,
  Sparkles,
  Grid,
  List,
  CheckCircle,
  AlertCircle,
  Copy,
  Star,
  FileText,
  RotateCcw,
  HardDrive,
  FolderArchive,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Briefcase,
  X,
  Filter,
  Edit2,
  MoreVertical
} from 'lucide-react';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { libraryService } from '../../services/libraryService';
import { projectService } from '../../services/projectService';
import { useConfirm } from '../../context/ConfirmationContext';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatBytes } from '../../utils/formatBytes';
import { downloadExcelWorkbook } from '../../utils/csvExport';
import { validateUrl, normalizeUrl } from '../../utils/validators';
import './LibraryPage.css';

const _libThumbCache = new Map();

function LibraryFileImage({ fileId, variant = 'thumb', alt = 'Asset', style = {}, className = '', onClick }) {
  const cacheKey = fileId ? `${fileId}:${variant}` : '';
  const [src, setSrc] = useState(() => (cacheKey ? (_libThumbCache.get(cacheKey) || null) : null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!fileId) {
      setSrc(null);
      return undefined;
    }
    const cached = _libThumbCache.get(cacheKey);
    if (cached) {
      setSrc(cached);
      return undefined;
    }
    libraryService.fetchFileBlobUrl(fileId, variant)
      .then((blobUrl) => {
        if (blobUrl) _libThumbCache.set(cacheKey, blobUrl);
        if (active) setSrc(blobUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [fileId, variant, cacheKey]);

  if (!fileId || failed || !src) return null;
  return <img src={src} alt={alt} className={className} style={style} onClick={onClick} />;
}

const DEFAULT_CATEGORIES = [
  'All',
  'Marble & Stone',
  'Veneers & Wood',
  'Hardware',
  'Textures & Paint',
  'Lighting',
  'Furnishings',
  'Sanitaryware',
  'Glass & Metal'
];

export function LibraryPage() {
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = (searchParams.get('tab') || '').toUpperCase();

  // Active Main Tab: 'REFERENCE' | 'BOQ' | 'MATERIAL' | 'PORTFOLIO' | 'BOARDS' | 'TRASH'
  const [activeTab, setActiveTab] = useState(
    ['REFERENCE', 'BOQ', 'MATERIAL', 'PORTFOLIO', 'BOARDS', 'TRASH'].includes(urlTab) ? urlTab : 'MATERIAL'
  );

  useEffect(() => {
    if (['REFERENCE', 'BOQ', 'MATERIAL', 'PORTFOLIO', 'BOARDS', 'TRASH'].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  // BOQ Library State (Backend-persisted via /library/items with tag 'BOQ_ITEM')
  const [boqItems, setBoqItems] = useState([]);
  const [boqSearch, setBoqSearch] = useState('');
  const [boqTradeFilter, setBoqTradeFilter] = useState('ALL');
  const [boqModalOpen, setBoqModalOpen] = useState(false);
  const [editingBoqId, setEditingBoqId] = useState(null);
  const [boqForm, setBoqForm] = useState({
    title: '',
    trade: 'Civil & Finishing',
    unit: 'SQFT',
    rateRupees: '',
    brand: '',
    description: ''
  });

  const fetchBoqItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await libraryService.getItems({ kind: 'MATERIAL', tag: 'BOQ_ITEM', limit: 200 });
      const list = Array.isArray(res?.items) ? res.items : [];
      setBoqItems(list.filter((it) => Array.isArray(it.tags) && it.tags.includes('BOQ_ITEM')));
    } catch {
      setBoqItems([]);
    } finally {
      setLoading(false);
    }
  }, []);
  const [items, setItems] = useState([]);
  const [boards, setBoards] = useState([]);
  const [trashData, setTrashData] = useState({ items: [], photos: [], datasheets: [] });
  const [storageUsage, setStorageUsage] = useState(null);
  const [studioProjects, setStudioProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [showFavouritesOnly, setShowFavouritesOnly] = useState(false);
  const [facets, setFacets] = useState(null);

  // Modals & Panels
  const [createItemModalOpen, setCreateItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [tagSuggestions, setTagSuggestions] = useState([]);
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [editingBoardId, setEditingBoardId] = useState(null);
  const [detailModalItem, setDetailModalItem] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [uploadModalItem, setUploadModalItem] = useState(null);
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [selectedBoard, setSelectedBoard] = useState(null);
  const [boardDetailLoading, setBoardDetailLoading] = useState(false);
  const [addEntryModalOpen, setAddEntryModalOpen] = useState(false);
  const [selectedItemForBoard, setSelectedItemForBoard] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [editingEntryNote, setEditingEntryNote] = useState('');
  const [entryArea, setEntryArea] = useState('');
  const [boardSearch, setBoardSearch] = useState('');
  const [boardStatusFilter, setBoardStatusFilter] = useState('ACTIVE');
  const [boardProjectFilter, setBoardProjectFilter] = useState('ALL');
  const [boardCandidateItems, setBoardCandidateItems] = useState([]);
  const [boardCandidatesLoading, setBoardCandidatesLoading] = useState(false);
  const [duplicateBoardModalOpen, setDuplicateBoardModalOpen] = useState(false);
  const [duplicateBoardForm, setDuplicateBoardForm] = useState({ name: '', projectId: '' });

  // Create Item Form State
  const [itemForm, setItemForm] = useState({
    kind: 'MATERIAL',
    title: '',
    description: '',
    category: 'Marble & Stone',
    tags: '',
    status: 'ACTIVE',
    visibility: 'INTERNAL',
    // Material specific
    brand: '',
    modelCode: '',
    finish: 'Polished',
    color: '#7B6F62',
    size: '',
    unit: 'SQFT',
    indicativeRateRupees: '',
    rateNote: '',
    // Portfolio specific
    city: 'Ahmedabad',
    state: 'Gujarat',
    year: new Date().getFullYear(),
    areaSqft: '',
    role: 'Architecture + Interiors',
    projectId: '',
    // Reference specific
    sourceUrl: '',
    sourceNote: ''
  });

  // Create Board Form State
  const [boardForm, setBoardForm] = useState({
    name: '',
    description: '',
    status: 'ACTIVE',
    projectId: ''
  });

  const resetItemForm = useCallback(() => {
    setItemForm({
      kind: ['BOARDS', 'TRASH', 'BOQ'].includes(activeTab) ? 'MATERIAL' : activeTab,
      title: '',
      description: '',
      category: activeTab === 'PORTFOLIO' ? 'Residential Architecture' : activeTab === 'REFERENCE' ? 'Facade & Fenestration' : 'Marble & Stone',
      tags: '',
      status: 'ACTIVE',
      visibility: 'INTERNAL',
      brand: '',
      modelCode: '',
      finish: 'Polished',
      color: '#7B6F62',
      size: '',
      unit: 'SQFT',
      indicativeRateRupees: '',
      rateNote: '',
      city: 'Ahmedabad',
      state: 'Gujarat',
      year: new Date().getFullYear(),
      areaSqft: '',
      role: 'Architecture + Interiors',
      projectId: '',
      sourceUrl: '',
      sourceNote: ''
    });
  }, [activeTab]);

  const showToast = (message, type = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // 1. Fetch library items from backend
  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        kind: activeTab,
        status: statusFilter !== 'ALL' ? statusFilter : undefined
      };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (activeCategory !== 'All') params.category = activeCategory;
      if (showFavouritesOnly) params.favourite = true;

      const res = await libraryService.getItems(params);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      console.warn('GET /library/items notice:', err?.message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, statusFilter, searchTerm, activeCategory, showFavouritesOnly]);

  // 2. Fetch mood boards from backend (with status, search & project filters)
  const fetchBoards = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (boardStatusFilter !== 'ALL') params.status = boardStatusFilter;
      if (boardSearch.trim()) params.search = boardSearch.trim();
      if (boardProjectFilter !== 'ALL') params.projectId = boardProjectFilter;
      const res = await libraryService.getBoards(params);
      setBoards(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      console.warn('GET /library/boards notice:', err?.message);
      setBoards([]);
    } finally {
      setLoading(false);
    }
  }, [boardStatusFilter, boardSearch, boardProjectFilter]);

  // 3. Fetch trash items, photos & datasheets from backend
  const fetchTrash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await libraryService.getTrash();
      setTrashData({
        items: Array.isArray(res?.items) ? res.items : [],
        photos: Array.isArray(res?.photos) ? res.photos : [],
        datasheets: Array.isArray(res?.datasheets) ? res.datasheets : []
      });
    } catch (err) {
      console.warn('GET /library/trash notice:', err?.message);
      setTrashData({ items: [], photos: [], datasheets: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  // 4. Initial aggregations: Facets, storage usage, tags & projects for portfolio prefill
  const refreshAggregations = useCallback(() => {
    libraryService.getFacets().then((res) => {
      if (res) setFacets(res);
    }).catch(() => { });

    libraryService.getStorageUsage().then((res) => {
      if (res) setStorageUsage(res);
    }).catch(() => { });

    libraryService.getTags().then((tags) => {
      if (Array.isArray(tags)) setTagSuggestions(tags);
    }).catch(() => { });
  }, []);

  useEffect(() => {
    refreshAggregations();
    projectService.getProjects({ limit: 100 }).then((res) => {
      const list = Array.isArray(res) ? res : (res?.projects || res?.data || []);
      setStudioProjects(Array.isArray(list) ? list : []);
    }).catch(() => { });
  }, [refreshAggregations]);

  const categoryFilterList = useMemo(() => {
    const merged = new Set(DEFAULT_CATEGORIES);
    const facetCats = facets?.categories || [];
    facetCats.forEach((c) => {
      const name = typeof c === 'string' ? c : (c.category || c.name || c._id);
      if (name && typeof name === 'string') merged.add(name);
    });
    return Array.from(merged);
  }, [facets]);

  // Main data trigger on tab change
  useEffect(() => {
    if (activeTab === 'BOARDS') {
      fetchBoards();
    } else if (activeTab === 'TRASH') {
      fetchTrash();
    } else if (activeTab === 'BOQ') {
      fetchBoqItems();
    } else {
      fetchItems();
    }
  }, [activeTab, fetchItems, fetchBoards, fetchTrash, fetchBoqItems]);

  // Handle Export Excel (.xlsx)
  const handleExportCsv = async () => {
    try {
      setActionLoading(true);
      if (activeTab === 'BOQ') {
        downloadExcelWorkbook({
          sheetName: 'BOQ Library',
          headers: ['Sr. No.', 'Code', 'Item Name', 'Trade / Category', 'Unit', 'Indicative Rate (INR)', 'Brand / Spec'],
          rows: boqItems.map((r, i) => [
            i + 1,
            r.code || '',
            r.title || r.category || '',
            (Array.isArray(r.tags) ? r.tags.find((t) => t !== 'BOQ_ITEM') : '') || r.type || 'General',
            r.material?.unit || 'SQFT',
            r.material?.indicativeRatePaise ? Math.round(r.material.indicativeRatePaise / 100) : '',
            r.material?.brand || r.description || ''
          ]),
          filename: `Library_BOQ_${new Date().toISOString().slice(0, 10)}.xlsx`
        });
        showToast('BOQ Library exported to Excel (.xlsx).');
        return;
      }
      downloadExcelWorkbook({
        sheetName: `${activeTab} Library`,
        headers: ['Code', 'Title', 'Kind', 'Category', 'Brand', 'Unit', 'Indicative Rate (INR)', 'Status', 'Description'],
        rows: items.map((it) => [
          it.code || '',
          it.title || '',
          it.kind || activeTab,
          it.material?.category || it.category || '',
          it.material?.brand || '',
          it.material?.unit || '',
          it.material?.indicativeRatePaise ? Math.round(it.material.indicativeRatePaise / 100) : '',
          it.status || 'ACTIVE',
          it.description || ''
        ]),
        filename: `Library_${activeTab}_${new Date().toISOString().slice(0, 10)}.xlsx`
      });
      showToast(`Exported ${items.length} library record(s) to Excel (.xlsx).`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to export Excel'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Toggle Favourite
  const handleToggleFavourite = async (item, e) => {
    e?.stopPropagation();
    try {
      if (item.isFavourite) {
        await libraryService.removeFavourite(item._id || item.id);
        showToast(`Removed from favourites.`);
      } else {
        await libraryService.addFavourite(item._id || item.id);
        showToast(`Added to favourites.`);
      }
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update favourite'), 'error');
    }
  };

  // Handle Clone Item
  const handleCloneItem = async (item, e) => {
    e?.stopPropagation();
    try {
      setActionLoading(true);
      await libraryService.cloneItem(item._id || item.id);
      showToast(`Cloned item "${item.title}".`);
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to clone item'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Create Item
  const handleCreateItemSubmit = async (e) => {
    e.preventDefault();
    if (!itemForm.title.trim() || itemForm.title.trim().length < 2) {
      showToast('Title must be at least 2 characters', 'error');
      return;
    }

    const resolvedKind = editingItemId
      ? itemForm.kind
      : (['BOARDS', 'TRASH', 'BOQ'].includes(activeTab) ? 'MATERIAL' : activeTab);

    if (resolvedKind === 'MATERIAL' && itemForm.indicativeRateRupees) {
      const rateNum = Number(itemForm.indicativeRateRupees);
      if (isNaN(rateNum) || rateNum < 0) {
        showToast('Indicative rate must be a valid non-negative number', 'error');
        return;
      }
    }
    if (resolvedKind === 'PORTFOLIO') {
      if (itemForm.areaSqft && (isNaN(Number(itemForm.areaSqft)) || Number(itemForm.areaSqft) < 0)) {
        showToast('Built-up area must be a positive number', 'error');
        return;
      }
      if (itemForm.year) {
        const y = Number(itemForm.year);
        const maxYear = new Date().getFullYear() + 5;
        if (isNaN(y) || y < 1950 || y > maxYear) {
          showToast(`Completion year must be between 1950 and ${maxYear}`, 'error');
          return;
        }
      }
    }
    if (resolvedKind === 'REFERENCE' && itemForm.sourceUrl?.trim()) {
      const urlErr = validateUrl(itemForm.sourceUrl, { label: 'Source URL' });
      if (urlErr) {
        showToast(urlErr, 'error');
        return;
      }
    }

    const payload = {
      kind: resolvedKind,
      title: itemForm.title.trim(),
      description: itemForm.description.trim() || undefined,
      tags: itemForm.tags ? itemForm.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      status: itemForm.status,
      visibility: itemForm.visibility
    };

    if (payload.kind === 'MATERIAL') {
      payload.material = {
        category: itemForm.category,
        brand: itemForm.brand.trim() || undefined,
        modelCode: itemForm.modelCode.trim() || undefined,
        finish: itemForm.finish,
        color: itemForm.color,
        size: itemForm.size.trim() || undefined,
        unit: itemForm.unit,
        indicativeRatePaise: itemForm.indicativeRateRupees ? Math.round(Number(itemForm.indicativeRateRupees) * 100) : undefined,
        rateNote: itemForm.rateNote.trim() || undefined
      };
    } else if (payload.kind === 'PORTFOLIO') {
      payload.portfolio = {
        category: itemForm.category,
        city: itemForm.city.trim(),
        state: itemForm.state.trim() || undefined,
        year: Number(itemForm.year) || new Date().getFullYear(),
        areaSqft: itemForm.areaSqft ? Number(itemForm.areaSqft) : undefined,
        role: itemForm.role.trim() || undefined,
        projectId: itemForm.projectId || undefined
      };
    } else if (payload.kind === 'REFERENCE') {
      payload.reference = {
        category: itemForm.category,
        sourceUrl: normalizeUrl(itemForm.sourceUrl),
        sourceNote: itemForm.sourceNote.trim() || undefined
      };
    }

    try {
      setActionLoading(true);
      if (editingItemId) {
        const { kind: _kind, status: _status, ...updatePayload } = payload;
        await libraryService.updateItem(editingItemId, updatePayload);
        showToast(`Item "${payload.title}" updated successfully.`);
      } else {
        await libraryService.createItem(payload);
        showToast(`Item "${payload.title}" created successfully.`);
      }
      setCreateItemModalOpen(false);
      setEditingItemId(null);
      setItemForm({
        kind: 'MATERIAL',
        title: '',
        description: '',
        category: 'Marble & Stone',
        tags: '',
        status: 'ACTIVE',
        visibility: 'INTERNAL',
        brand: '',
        modelCode: '',
        finish: 'Polished',
        color: '#7B6F62',
        size: '',
        unit: 'SQFT',
        indicativeRateRupees: '',
        rateNote: '',
        city: 'Ahmedabad',
        state: 'Gujarat',
        year: new Date().getFullYear(),
        areaSqft: '',
        role: 'Architecture + Interiors',
        projectId: '',
        sourceUrl: '',
        sourceNote: ''
      });
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create library item'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Open Edit Item (PATCH /library/items/{id})
  const handleOpenEditItem = (item, e) => {
    e?.stopPropagation();
    const id = item._id || item.id;
    setEditingItemId(id);
    setItemForm({
      kind: item.kind || 'MATERIAL',
      title: item.title || '',
      description: item.description || '',
      category: item.material?.category || item.portfolio?.category || item.reference?.category || 'Marble & Stone',
      tags: Array.isArray(item.tags) ? item.tags.join(', ') : '',
      status: item.status || 'ACTIVE',
      visibility: item.visibility || 'INTERNAL',
      brand: item.material?.brand || '',
      modelCode: item.material?.modelCode || '',
      finish: item.material?.finish || 'Polished',
      color: item.material?.color || '#7B6F62',
      size: item.material?.size || '',
      unit: item.material?.unit || 'SQFT',
      indicativeRateRupees: item.material?.indicativeRatePaise ? String(item.material.indicativeRatePaise / 100) : '',
      rateNote: item.material?.rateNote || '',
      city: item.portfolio?.city || 'Ahmedabad',
      state: item.portfolio?.state || 'Gujarat',
      year: item.portfolio?.year || new Date().getFullYear(),
      areaSqft: item.portfolio?.areaSqft ? String(item.portfolio.areaSqft) : '',
      role: item.portfolio?.role || 'Architecture + Interiors',
      projectId: item.portfolio?.projectId || '',
      sourceUrl: item.reference?.sourceUrl || '',
      sourceNote: item.reference?.sourceNote || ''
    });
    setCreateItemModalOpen(true);
  };

  // Handle Create Mood Board
  const handleCreateBoardSubmit = async (e) => {
    e.preventDefault();
    if (!boardForm.name.trim()) {
      showToast('Board name is required', 'error');
      return;
    }

    try {
      setActionLoading(true);
      if (editingBoardId) {
        await libraryService.updateBoard(editingBoardId, {
          name: boardForm.name.trim(),
          description: boardForm.description.trim() || undefined,
          projectId: boardForm.projectId || undefined
        });
        showToast(`Mood Board "${boardForm.name}" updated.`);
        if (selectedBoard && (selectedBoard._id || selectedBoard.id) === editingBoardId) {
          handleOpenBoardDetails(selectedBoard);
        }
      } else {
        await libraryService.createBoard({
          name: boardForm.name.trim(),
          description: boardForm.description.trim() || undefined,
          status: boardForm.status,
          projectId: boardForm.projectId || undefined
        });
        showToast(`Mood Board "${boardForm.name}" created successfully.`);
      }
      setCreateBoardModalOpen(false);
      setEditingBoardId(null);
      setBoardForm({ name: '', description: '', status: 'ACTIVE', projectId: '' });
      fetchBoards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save mood board'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete Item
  const handleDeleteItem = async (item, e) => {
    e?.stopPropagation();
    const confirmed = await confirm({
      title: `Delete ${item.title || 'Item'}?`,
      message: 'Are you sure you want to delete this library record? This operation will soft-delete the item and its assets into trash retention.',
      confirmText: 'Delete Item',
      confirmVariant: 'danger'
    });

    if (!confirmed) return;

    try {
      await libraryService.deleteItem(item._id || item.id);
      showToast(`Item "${item.title || 'Record'}" moved to trash.`);
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete item'), 'error');
    }
  };

  // Handle Restore Item / Photo / Datasheet from Trash
  const handleRestoreItem = async (item) => {
    try {
      await libraryService.restoreItem(item._id || item.id);
      showToast(`Item "${item.title}" restored successfully.`);
      fetchTrash();
      refreshAggregations();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore item'), 'error');
    }
  };

  const handleRestorePhoto = async (photo) => {
    const fileId = photo._id || photo.id || photo.fileId;
    if (!fileId) return;
    try {
      await libraryService.restorePhoto(fileId);
      showToast('Photo restored to item gallery.');
      fetchTrash();
      refreshAggregations();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore photo'), 'error');
    }
  };

  const handleRestoreDatasheet = async (ds) => {
    const fileId = ds._id || ds.id || ds.fileId;
    if (!fileId) return;
    try {
      await libraryService.restoreDatasheet(fileId);
      showToast('Datasheet restored successfully.');
      fetchTrash();
      refreshAggregations();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to restore datasheet'), 'error');
    }
  };

  const handlePrefillPortfolioFromProject = async (projectId) => {
    setItemForm((prev) => ({ ...prev, projectId }));
    if (!projectId) return;
    try {
      const pre = await libraryService.getPortfolioPrefill(projectId);
      const data = pre?.prefill || pre || {};
      setItemForm((prev) => ({
        ...prev,
        projectId,
        title: data.title || data.name || prev.title,
        description: data.description || prev.description,
        category: data.category || prev.category,
        city: data.city || data.site?.city || prev.city,
        state: data.state || data.site?.state || prev.state,
        year: data.year || prev.year,
        areaSqft: data.areaSqft ? String(data.areaSqft) : prev.areaSqft,
        role: data.role || prev.role
      }));
      showToast('Portfolio fields prefilled from project.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not prefill portfolio fields'), 'error');
    }
  };

  // Handle Photo Upload (automatically batches into <= 10 files per request)
  const handleUploadPhotos = async (e) => {
    e.preventDefault();
    if (!uploadModalItem || !uploadFiles || uploadFiles.length === 0) return;

    let completedBatches = 0;
    try {
      setActionLoading(true);
      await libraryService.uploadPhotos(
        uploadModalItem._id || uploadModalItem.id,
        uploadFiles,
        (progress) => {
          completedBatches = progress.batchIndex - 1;
          setUploadProgress(progress);
        }
      );
      showToast(`Uploaded ${uploadFiles.length} photo${uploadFiles.length > 1 ? 's' : ''} and generated WebP derivatives successfully.`);
      setUploadModalItem(null);
      setUploadFiles([]);
      setUploadProgress(null);
      fetchItems();
    } catch (err) {
      if (completedBatches > 0) {
        fetchItems();
      }
      showToast(extractErrorMessage(err, 'Failed to upload photos'), 'error');
    } finally {
      setActionLoading(false);
      setUploadProgress(null);
    }
  };

  // Open Full Item Details Modal (fetches full item + project usage in parallel)
  const [detailUsage, setDetailUsage] = useState(null);
  const [datasheetUploading, setDatasheetUploading] = useState(false);

  const handleOpenItemDetails = async (item) => {
    setDetailModalItem(item);
    setDetailUsage(null);
    const id = item._id || item.id;
    try {
      const [fullRes, usageRes] = await Promise.allSettled([
        libraryService.getItem(id),
        libraryService.getItemUsage(id)
      ]);
      if (fullRes.status === 'fulfilled' && fullRes.value) {
        setDetailModalItem(fullRes.value);
      }
      if (usageRes.status === 'fulfilled' && usageRes.value) {
        setDetailUsage(usageRes.value);
      }
    } catch (err) {
      console.warn('Could not fetch full details, showing preview', err);
    }
  };

  const handleToggleItemStatus = async (item) => {
    const id = item._id || item.id;
    const next = item.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    try {
      await libraryService.updateItemStatus(id, next);
      setDetailModalItem((prev) => (prev ? { ...prev, status: next } : prev));
      showToast(`Item status changed to ${next}.`);
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const handleSetCover = async (fileId) => {
    if (!detailModalItem || !fileId) return;
    try {
      await libraryService.setCoverPhoto(detailModalItem._id || detailModalItem.id, fileId);
      showToast('Cover photo updated.');
      handleOpenItemDetails(detailModalItem);
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to set cover photo'), 'error');
    }
  };

  const handleDeleteAssetPhoto = async (fileId) => {
    if (!detailModalItem || !fileId) return;
    try {
      await libraryService.deletePhoto(fileId);
      showToast('Photo removed.');
      handleOpenItemDetails(detailModalItem);
      fetchItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove photo'), 'error');
    }
  };

  const handleUploadDatasheets = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!detailModalItem || files.length === 0) return;
    setDatasheetUploading(true);
    try {
      await libraryService.uploadDatasheets(detailModalItem._id || detailModalItem.id, files);
      showToast(`${files.length} datasheet(s) uploaded.`);
      handleOpenItemDetails(detailModalItem);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to upload datasheet'), 'error');
    } finally {
      setDatasheetUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteDatasheet = async (fileId) => {
    if (!detailModalItem || !fileId) return;
    try {
      await libraryService.deleteDatasheet(fileId);
      showToast('Datasheet moved to trash.');
      handleOpenItemDetails(detailModalItem);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove datasheet'), 'error');
    }
  };

  const handleReorderItemPhotos = async (fromIdx, toIdx) => {
    if (!detailModalItem || !Array.isArray(detailModalItem.photos)) return;
    const photos = [...detailModalItem.photos];
    if (toIdx < 0 || toIdx >= photos.length) return;
    const [moved] = photos.splice(fromIdx, 1);
    photos.splice(toIdx, 0, moved);
    const fileIds = photos.map((p) => p.fileId || p._id || p.id).filter(Boolean);
    setDetailModalItem((prev) => (prev ? { ...prev, photos } : prev));
    try {
      await libraryService.reorderPhotos(detailModalItem._id || detailModalItem.id, fileIds);
      showToast('Photo order updated.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reorder photos'), 'error');
      handleOpenItemDetails(detailModalItem);
    }
  };

  const handleEditPhotoCaption = async (ph) => {
    const fileId = ph.fileId || ph._id || ph.id;
    if (!fileId) return;
    const nextCaption = window.prompt('Update photo caption:', ph.caption || ph.name || '');
    if (nextCaption === null) return;
    try {
      await libraryService.updatePhoto(fileId, { caption: nextCaption.trim() });
      showToast('Photo caption updated.');
      handleOpenItemDetails(detailModalItem);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update caption'), 'error');
    }
  };

  const handleEditDatasheetTitle = async (ds) => {
    const fileId = ds.fileId || ds._id || ds.id;
    if (!fileId) return;
    const nextTitle = window.prompt('Update datasheet title:', ds.title || ds.name || '');
    if (nextTitle === null || !nextTitle.trim()) return;
    try {
      await libraryService.updateDatasheet(fileId, { title: nextTitle.trim() });
      showToast('Datasheet title updated.');
      handleOpenItemDetails(detailModalItem);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to rename datasheet'), 'error');
    }
  };

  const handleReorderBoardEntries = async (fromIdx, toIdx) => {
    if (!selectedBoard || !Array.isArray(selectedBoard.entries)) return;
    const entries = [...selectedBoard.entries];
    if (toIdx < 0 || toIdx >= entries.length) return;
    const [moved] = entries.splice(fromIdx, 1);
    entries.splice(toIdx, 0, moved);
    const entryIds = entries.map((e) => e._id || e.id).filter(Boolean);
    setSelectedBoard((prev) => (prev ? { ...prev, entries } : prev));
    try {
      await libraryService.reorderBoardEntries(selectedBoard._id || selectedBoard.id, entryIds);
      showToast('Board entry order updated.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reorder entries'), 'error');
      handleOpenBoardDetails(selectedBoard);
    }
  };

  const handleSaveBoardEntryNote = async (entryId) => {
    if (!selectedBoard || !entryId) return;
    try {
      await libraryService.updateBoardEntry(selectedBoard._id || selectedBoard.id, entryId, {
        note: editingEntryNote.trim()
      });
      setEditingEntryId(null);
      setEditingEntryNote('');
      showToast('Board note updated.');
      handleOpenBoardDetails(selectedBoard);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update note'), 'error');
    }
  };

  // Open Board Details
  const handleOpenBoardDetails = async (board) => {
    setSelectedBoard(board);
    setBoardDetailLoading(true);
    try {
      const fullBoard = await libraryService.getBoard(board._id || board.id);
      if (fullBoard) setSelectedBoard(fullBoard);
    } catch (err) {
      console.warn('Failed to load board detail:', err);
    } finally {
      setBoardDetailLoading(false);
    }
  };

  // Open Pin Item Modal & load active library items directly from backend
  const handleOpenAddEntryModal = async () => {
    setSelectedItemForBoard('');
    setEntryNote('');
    setEntryArea('');
    setAddEntryModalOpen(true);
    setBoardCandidatesLoading(true);
    try {
      const res = await libraryService.getItems({ status: 'ACTIVE', limit: 100 });
      setBoardCandidateItems(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setBoardCandidateItems([]);
    } finally {
      setBoardCandidatesLoading(false);
    }
  };

  // Add Entry to Board (POST /library/boards/{id}/entries)
  const handleAddBoardEntry = async () => {
    if (!selectedBoard || !selectedItemForBoard) return;
    try {
      setActionLoading(true);
      await libraryService.addBoardEntry(selectedBoard._id || selectedBoard.id, {
        itemId: selectedItemForBoard,
        note: entryNote.trim() || undefined,
        areaName: entryArea.trim() || undefined
      });
      showToast('Item added to mood board.');
      setAddEntryModalOpen(false);
      setSelectedItemForBoard('');
      setEntryNote('');
      setEntryArea('');
      handleOpenBoardDetails(selectedBoard);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add item to board'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Duplicate Board (POST /library/boards/{id}/duplicate)
  const handleDuplicateBoardSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBoard) return;
    try {
      setActionLoading(true);
      await libraryService.duplicateBoard(selectedBoard._id || selectedBoard.id, {
        name: duplicateBoardForm.name.trim() || undefined,
        projectId: duplicateBoardForm.projectId || undefined
      });
      showToast('Mood board duplicated successfully.');
      setDuplicateBoardModalOpen(false);
      fetchBoards();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to duplicate board'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="library-page-container">
      {/* Toast Alert */}
      {toastMessage && (
        <div className={`library-top-toast toast-${toastMessage.type}`}>
          {toastMessage.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
          <span>{toastMessage.message}</span>
        </div>
      )}

      {/* 1. CLEAN STUDIO HEADER */}
      <div className="library-header-row">
        <div className="library-header-title-block">
          <div className="library-header-title-line">
            <h1 className="library-heading">
              {activeTab === 'REFERENCE'
                ? 'Reference Library'
                : activeTab === 'PORTFOLIO'
                  ? 'Studio Portfolio'
                  : activeTab === 'BOARDS'
                    ? 'Mood Boards & Shortlists'
                    : activeTab === 'BOQ'
                      ? 'BOQ Library'
                      : activeTab === 'TRASH'
                        ? 'Library Trash Retention'
                        : 'Materials Library'}
            </h1>
            {storageUsage && (
              <span className="library-storage-badge" title="Live storage usage from GET /library/usage">
                <HardDrive size={12} />
                <span>
                  {storageUsage.totalItems ?? storageUsage.itemCount ?? items.length} items &bull;{' '}
                  {formatBytes(storageUsage.totalBytes ?? storageUsage.usedBytes ?? 0)}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="library-header-actions">
          {activeTab !== 'TRASH' && activeTab !== 'BOARDS' && (
            <Dropdown
              align="right"
              trigger={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Download}
                  disabled={actionLoading}
                >
                  Export
                </Button>
              }
            >
              <button
                type="button"
                className="dropdown-item"
                onClick={handleExportCsv}
                disabled={actionLoading}
              >
                <Download size={14} className="dropdown-item-icon" />
                <span>Export Excel (.xlsx)</span>
              </button>
              {activeTab !== 'BOQ' && (
                <button
                  type="button"
                  className="dropdown-item"
                  disabled={actionLoading}
                  onClick={async () => {
                    try {
                      setActionLoading(true);
                      await libraryService.exportCsv();
                      showToast('Backend CSV stream downloaded.');
                    } catch (err) {
                      showToast(extractErrorMessage(err, 'Failed to export server CSV'), 'error');
                    } finally {
                      setActionLoading(false);
                    }
                  }}
                >
                  <FileText size={14} className="dropdown-item-icon" />
                  <span>Download Server CSV</span>
                </button>
              )}
            </Dropdown>
          )}

          {activeTab === 'BOQ' ? (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditingBoqId(null);
                setBoqForm({ title: '', trade: 'Civil & Finishing', unit: 'SQFT', rateRupees: '', brand: '', description: '' });
                setBoqModalOpen(true);
              }}
            >
              Add BOQ Item
            </Button>
          ) : activeTab === 'BOARDS' ? (
            <Button
              variant="primary"
              size="sm"
              icon={FolderPlus}
              onClick={() => {
                setEditingBoardId(null);
                setBoardForm({ name: '', description: '', status: 'ACTIVE' });
                setCreateBoardModalOpen(true);
              }}
            >
              New Mood Board
            </Button>
          ) : activeTab !== 'TRASH' ? (
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditingItemId(null);
                resetItemForm();
                setCreateItemModalOpen(true);
              }}
            >
              Add {activeTab === 'MATERIAL' ? 'Material' : activeTab === 'PORTFOLIO' ? 'Portfolio' : 'Reference'}
            </Button>
          ) : null}
        </div>
      </div>

      {/* 2. COMPLETE STUDIO LIBRARY TABS */}
      <div className="library-nav-bar">
        <div className="library-main-tabs">
          {[
            { id: 'MATERIAL', label: 'Materials', icon: Layers },
            { id: 'REFERENCE', label: 'References', icon: Bookmark },
            { id: 'PORTFOLIO', label: 'Portfolio', icon: Briefcase },
            { id: 'BOARDS', label: 'Mood Boards', icon: Grid },
            { id: 'BOQ', label: 'BOQ', icon: FileText, count: boqItems.length },
            {
              id: 'TRASH',
              label: 'Trash',
              icon: FolderArchive,
              count: (trashData.items.length + trashData.photos.length + trashData.datasheets.length) || undefined
            }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`lib-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSearchParams({ tab: tab.id.toLowerCase() });
                  setSelectedBoard(null);
                }}
              >
                <Icon size={15} strokeWidth={isActive ? 2 : 1.6} />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className={`lib-tab-count ${isActive ? 'is-active' : ''}`}>{tab.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. SINGLE-ROW CLEAN TOOLBAR */}
      {activeTab !== 'BOARDS' && activeTab !== 'TRASH' && activeTab !== 'BOQ' && (
        <div className="library-toolbar-card" style={{ padding: '12px 16px' }}>
          <div className="library-toolbar-top">
            <div className="library-search-box">
              <Search size={15} className="library-search-icon" />
              <input
                type="text"
                placeholder={`Search ${activeTab === 'MATERIAL' ? 'materials by title, company, series...' : 'design references...'} `}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="library-search-input search-input"
                style={{ border: 'none', background: 'transparent', outline: 'none', boxShadow: 'none' }}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="library-search-clear-btn"
                  onClick={() => setSearchTerm('')}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="library-toolbar-controls">
              <div style={{ minWidth: '170px' }}>
                <Select
                  size="sm"
                  value={activeCategory}
                  onChange={(e) => setActiveCategory(e.target.value)}
                  options={categoryFilterList.map((c) => ({ value: c, label: c === 'All' ? 'All Categories' : c }))}
                />
              </div>

              <button
                type="button"
                className={`library-fav-toggle-btn ${showFavouritesOnly ? 'is-active' : ''}`}
                onClick={() => setShowFavouritesOnly(!showFavouritesOnly)}
                title="Filter starred favourites"
              >
                <Star size={13} fill={showFavouritesOnly ? '#B89A74' : 'none'} color={showFavouritesOnly ? '#B89A74' : '#7B6F62'} />
                <span>{showFavouritesOnly ? 'Favourites' : 'All Items'}</span>
              </button>

              <div className="library-status-select-wrap">
                <Select
                  size="sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[
                    { value: 'ACTIVE', label: 'Active Specs' },
                    { value: 'ARCHIVED', label: 'Archived Specs' },
                    { value: 'ALL', label: 'All Statuses' }
                  ]}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Rendering */}
      {loading ? (
        <div className="library-loading-state">
          <RefreshCw size={24} className="spin-icon" />
          <span>Loading specifications from backend...</span>
        </div>
      ) : activeTab === 'TRASH' ? (
        /* Retention Trash Tab (Items + Photos + Datasheets) */
        (trashData.items.length === 0 && trashData.photos.length === 0 && trashData.datasheets.length === 0) ? (
          <div className="library-empty-box">
            <div className="library-empty-icon-outer-ring">
              <div className="library-empty-icon-circle">
                <FolderArchive size={26} strokeWidth={1.8} />
              </div>
            </div>
            <h3 className="library-empty-title">Retention Trash is Empty</h3>
            <p className="library-empty-desc">Soft-deleted specifications, photos, and datasheets reside here before permanent purging.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {trashData.items.length > 0 && (
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: '14px', color: '#1E1A17' }}>Deleted Library Specifications ({trashData.items.length})</h3>
                <div className="materials-grid">
                  {trashData.items.map((item) => (
                    <div key={item._id || item.id} className="material-card is-trash">
                      <div className="material-card-body">
                        <div className="material-meta-row">
                          <Badge variant="neutral">{item.kind}</Badge>
                          <Badge variant="danger">Soft-Deleted</Badge>
                        </div>
                        <h3 className="material-name">{item.title}</h3>
                        <p className="material-desc-excerpt">{item.description || 'Deleted item'}</p>
                        <div className="material-actions" style={{ marginTop: '12px' }}>
                          <Button variant="primary" size="sm" icon={RotateCcw} onClick={() => handleRestoreItem(item)}>
                            Restore Item
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {trashData.photos.length > 0 && (
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: '14px', color: '#1E1A17' }}>Deleted Photos ({trashData.photos.length})</h3>
                <div className="materials-grid">
                  {trashData.photos.map((ph, idx) => {
                    const fId = ph._id || ph.id || ph.fileId;
                    return (
                      <div key={fId || idx} className="material-card is-trash">
                        <div className="material-card-body">
                          <div className="material-meta-row">
                            <Badge variant="neutral">Photo</Badge>
                            <Badge variant="danger">Soft-Deleted</Badge>
                          </div>
                          <h3 className="material-name">{ph.caption || ph.name || `Photo_${idx + 1}`}</h3>
                          <div className="material-actions" style={{ marginTop: '12px' }}>
                            <Button variant="primary" size="sm" icon={RotateCcw} onClick={() => handleRestorePhoto(ph)}>
                              Restore Photo
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {trashData.datasheets.length > 0 && (
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: '14px', color: '#1E1A17' }}>Deleted Datasheets ({trashData.datasheets.length})</h3>
                <div className="materials-grid">
                  {trashData.datasheets.map((ds, idx) => {
                    const fId = ds._id || ds.id || ds.fileId;
                    return (
                      <div key={fId || idx} className="material-card is-trash">
                        <div className="material-card-body">
                          <div className="material-meta-row">
                            <Badge variant="neutral">Datasheet</Badge>
                            <Badge variant="danger">Soft-Deleted</Badge>
                          </div>
                          <h3 className="material-name">{ds.title || ds.name || `Datasheet_${idx + 1}.pdf`}</h3>
                          <div className="material-actions" style={{ marginTop: '12px' }}>
                            <Button variant="primary" size="sm" icon={RotateCcw} onClick={() => handleRestoreDatasheet(ds)}>
                              Restore Datasheet
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )
      ) : activeTab === 'BOQ' ? (
        <div style={{ background: '#FFFFFF', border: '1px solid #E5DFD5', borderRadius: '14px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#FAF8F5', border: '1px solid #E5DFD5', borderRadius: '9px', padding: '0 12px', height: '36px', minWidth: '260px' }}>
                <Search size={14} color="#7B6F62" />
                <input
                  type="text"
                  placeholder="Search BOQ item, trade, brand..."
                  value={boqSearch}
                  onChange={(e) => setBoqSearch(e.target.value)}
                  style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: '13px', color: '#1E1A17', width: '100%' }}
                />
              </div>
              <select
                value={boqTradeFilter}
                onChange={(e) => setBoqTradeFilter(e.target.value)}
                style={{ height: '36px', borderRadius: '9px', border: '1px solid #E5DFD5', padding: '0 10px', fontSize: '13px', color: '#1E1A17', background: '#FAF8F5' }}
              >
                <option value="ALL">All Trades</option>
                {['Civil & Finishing', 'Flooring & Stone', 'Carpentry & Woodwork', 'Electrical & Lighting', 'Plumbing & Sanitary', 'Painting & Finishes', 'False Ceiling', 'HVAC'].map((tr) => (
                  <option key={tr} value={tr}>{tr}</option>
                ))}
              </select>
            </div>
            <span style={{ fontSize: '12.5px', color: '#7B6F62' }}>
              Total BOQ Items: <strong>{boqItems.length}</strong>
            </span>
          </div>
          <div style={{ overflowX: 'auto', border: '1px solid #E5DFD5', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F7F4EE', color: '#6E6256', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <th style={{ padding: '11px 14px', textAlign: 'left', borderBottom: '1px solid #E5DFD5' }}>Code</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', borderBottom: '1px solid #E5DFD5' }}>BOQ Item / Spec</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', borderBottom: '1px solid #E5DFD5' }}>Trade / Category</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', borderBottom: '1px solid #E5DFD5' }}>Unit</th>
                  <th style={{ padding: '11px 14px', textAlign: 'right', borderBottom: '1px solid #E5DFD5' }}>Indicative Rate</th>
                  <th style={{ padding: '11px 14px', textAlign: 'right', borderBottom: '1px solid #E5DFD5' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const q = boqSearch.trim().toLowerCase();
                  const filtered = boqItems.filter((b) => {
                    const trade = (Array.isArray(b.tags) ? b.tags.find((t) => t !== 'BOQ_ITEM') : '') || 'Civil & Finishing';
                    if (boqTradeFilter !== 'ALL' && trade !== boqTradeFilter) return false;
                    if (!q) return true;
                    return [b.title, b.code, trade, b.material?.brand, b.description].filter(Boolean).join(' ').toLowerCase().includes(q);
                  });
                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: '#7B6F62' }}>
                          No BOQ items found. Click &ldquo;+ Add BOQ Item&rdquo; above to add standard rate &amp; specification templates.
                        </td>
                      </tr>
                    );
                  }
                  return filtered.map((b) => {
                    const bid = b._id || b.id;
                    const trade = (Array.isArray(b.tags) ? b.tags.find((t) => t !== 'BOQ_ITEM') : '') || 'Civil & Finishing';
                    const rateRs = b.material?.indicativeRatePaise ? Math.round(b.material.indicativeRatePaise / 100) : 0;
                    return (
                      <tr key={bid} style={{ borderBottom: '1px solid #F0ECE4' }}>
                        <td style={{ padding: '11px 14px', fontFamily: 'monospace', fontSize: '12px', color: '#7B6F62' }}>
                          {b.code || 'BOQ'}
                        </td>
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontWeight: 600, color: '#1E1A17' }}>{b.title}</div>
                          {(b.material?.brand || b.description) && (
                            <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>
                              {[b.material?.brand, b.description].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '11px 14px' }}><Badge variant="neutral">{trade}</Badge></td>
                        <td style={{ padding: '11px 14px', fontWeight: 500 }}>{b.material?.unit || 'SQFT'}</td>
                        <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 600 }}>
                          {rateRs > 0 ? `₹${rateRs.toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Edit2}
                              onClick={() => {
                                setEditingBoqId(bid);
                                setBoqForm({
                                  title: b.title || '',
                                  trade,
                                  unit: b.material?.unit || 'SQFT',
                                  rateRupees: rateRs > 0 ? String(rateRs) : '',
                                  brand: b.material?.brand || '',
                                  description: b.description || ''
                                });
                                setBoqModalOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Trash2}
                              onClick={async () => {
                                try {
                                  await libraryService.deleteItem(bid);
                                  showToast('BOQ item moved to Trash.');
                                  fetchBoqItems();
                                } catch (err) {
                                  showToast(extractErrorMessage(err, 'Failed to delete BOQ item'), 'error');
                                }
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
          <Modal isOpen={boqModalOpen} onClose={() => setBoqModalOpen(false)} title={editingBoqId ? 'Edit BOQ Item' : 'Add BOQ Item'} size="md">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!boqForm.title.trim()) return;
                setActionLoading(true);
                try {
                  const payload = {
                    kind: 'MATERIAL',
                    title: boqForm.title.trim(),
                    description: boqForm.description.trim() || undefined,
                    tags: ['BOQ_ITEM', boqForm.trade.trim() || 'Civil & Finishing'],
                    material: {
                      unit: boqForm.unit || 'SQFT',
                      brand: boqForm.brand.trim() || undefined,
                      ...(boqForm.rateRupees !== '' ? { indicativeRatePaise: Math.round(Number(boqForm.rateRupees) * 100) } : {})
                    }
                  };
                  if (editingBoqId) {
                    const { kind: _kind, status: _status, ...updatePayload } = payload;
                    await libraryService.updateItem(editingBoqId, updatePayload);
                    showToast('BOQ item updated.');
                  } else {
                    await libraryService.createItem(payload);
                    showToast('BOQ item added to Studio Library.');
                  }
                  setBoqModalOpen(false);
                  setEditingBoqId(null);
                  fetchBoqItems();
                } catch (err) {
                  showToast(extractErrorMessage(err, 'Failed to save BOQ item'), 'error');
                } finally {
                  setActionLoading(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <Input
                label="BOQ Item Name *"
                placeholder="e.g. Italian Marble Flooring (Statuario)"
                value={boqForm.title}
                onChange={(e) => setBoqForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px', color: '#4A4036' }}>
                    Trade / Category
                  </label>
                  <select
                    value={boqForm.trade}
                    onChange={(e) => setBoqForm((f) => ({ ...f, trade: e.target.value }))}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #D8CFC4', padding: '0 10px', fontSize: '13px' }}
                  >
                    {['Civil & Finishing', 'Flooring & Stone', 'Carpentry & Woodwork', 'Electrical & Lighting', 'Plumbing & Sanitary', 'Painting & Finishes', 'False Ceiling', 'HVAC'].map((tr) => (
                      <option key={tr} value={tr}>{tr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, marginBottom: '4px', color: '#4A4036' }}>
                    Unit
                  </label>
                  <select
                    value={boqForm.unit}
                    onChange={(e) => setBoqForm((f) => ({ ...f, unit: e.target.value }))}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #D8CFC4', padding: '0 10px', fontSize: '13px' }}
                  >
                    {['SQFT', 'SQM', 'RFT', 'NOS', 'LS', 'KG', 'LTR'].map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <Input
                  label="Indicative Rate (₹)"
                  type="number"
                  placeholder="e.g. 650"
                  value={boqForm.rateRupees}
                  onChange={(e) => setBoqForm((f) => ({ ...f, rateRupees: e.target.value }))}
                />
                <Input
                  label="Brand / Make"
                  placeholder="e.g. Saint-Gobain / Kajaria"
                  value={boqForm.brand}
                  onChange={(e) => setBoqForm((f) => ({ ...f, brand: e.target.value }))}
                />
              </div>
              <Input
                label="Specification / Notes"
                placeholder="Thickness, finish, installation notes..."
                value={boqForm.description}
                onChange={(e) => setBoqForm((f) => ({ ...f, description: e.target.value }))}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <Button type="button" variant="secondary" onClick={() => setBoqModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={actionLoading}>
                  {actionLoading ? 'Saving...' : (editingBoqId ? 'Update BOQ Item' : 'Save BOQ Item')}
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      ) : activeTab === 'BOARDS' ? (
        /* Mood Boards Toolbar, Grid, or Board Detail View */
        selectedBoard ? (
          <div className="board-detail-container">
            <div className="board-detail-header">
              <div>
                <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => setSelectedBoard(null)}>
                  Back to Mood Boards
                </Button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <h2 className="board-title" style={{ margin: 0 }}>{selectedBoard.name}</h2>
                  <Badge variant={selectedBoard.status === 'ACTIVE' ? 'success' : 'neutral'}>{selectedBoard.status || 'ACTIVE'}</Badge>
                  {(selectedBoard.project?.name || selectedBoard.projectId?.name) && (
                    <Badge variant="neutral">{selectedBoard.project?.name || selectedBoard.projectId?.name}</Badge>
                  )}
                </div>
                <p className="board-desc">{selectedBoard.description || 'No description entered.'}</p>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <Button variant="primary" size="sm" icon={Plus} onClick={handleOpenAddEntryModal}>
                  Add Material
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Edit2}
                  onClick={() => {
                    setEditingBoardId(selectedBoard._id || selectedBoard.id);
                    setBoardForm({
                      name: selectedBoard.name || '',
                      description: selectedBoard.description || '',
                      status: selectedBoard.status || 'ACTIVE',
                      projectId: selectedBoard.projectId?._id || selectedBoard.projectId || selectedBoard.project?._id || ''
                    });
                    setCreateBoardModalOpen(true);
                  }}
                >
                  Edit Board
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Copy}
                  onClick={() => {
                    setDuplicateBoardForm({
                      name: `${selectedBoard.name || 'Mood Board'} (Copy)`,
                      projectId: selectedBoard.projectId?._id || selectedBoard.projectId || ''
                    });
                    setDuplicateBoardModalOpen(true);
                  }}
                >
                  Duplicate
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={CheckCircle}
                  onClick={async () => {
                    const nextStatus = selectedBoard.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
                    try {
                      await libraryService.updateBoardStatus(selectedBoard._id || selectedBoard.id, nextStatus);
                      setSelectedBoard((prev) => (prev ? { ...prev, status: nextStatus } : prev));
                      showToast(`Board status set to ${nextStatus}.`);
                      fetchBoards();
                    } catch (err) {
                      showToast(extractErrorMessage(err, 'Failed to update board status'), 'error');
                    }
                  }}
                >
                  {selectedBoard.status === 'ACTIVE' ? 'Archive Board' : 'Activate Board'}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={Trash2}
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Delete Mood Board?',
                      message: 'Are you sure you want to delete this mood board and its curated items?',
                      confirmVariant: 'danger'
                    });
                    if (ok) {
                      await libraryService.deleteBoard(selectedBoard._id || selectedBoard.id);
                      showToast('Mood board deleted.');
                      setSelectedBoard(null);
                      fetchBoards();
                    }
                  }}
                >
                  Delete Board
                </Button>
              </div>
            </div>

            {/* Board Entries List */}
            {boardDetailLoading ? (
              <div className="library-loading-state">
                <RefreshCw size={20} className="spin-icon" />
                <span>Loading board entries...</span>
              </div>
            ) : !selectedBoard.entries || selectedBoard.entries.length === 0 ? (
              <div className="library-empty-box">
                <div className="library-empty-icon-outer-ring">
                  <div className="library-empty-icon-circle">
                    <Layers size={26} strokeWidth={1.8} />
                  </div>
                </div>
                <h3 className="library-empty-title">No Items Curated on this Board</h3>
                <p className="library-empty-desc">Pin material finishes, stone swatches, and lighting references to prepare client presentation boards.</p>
                <Button variant="primary" icon={Plus} onClick={handleOpenAddEntryModal}>
                  Pin First Material
                </Button>
              </div>
            ) : (
              <div className="materials-grid">
                {selectedBoard.entries.map((entry, idx) => {
                  const it = (entry.item && typeof entry.item === 'object' ? entry.item : null) ||
                    (entry.itemId && typeof entry.itemId === 'object' ? entry.itemId : null) ||
                    entry;
                  const eId = entry._id || entry.id || entry.entryId;
                  const coverId = it.coverFileId || it.coverPhotoId || it.cover?.fileId || it.photos?.[0]?.fileId || it.photos?.[0]?._id;
                  const swatchColor = it.material?.color || '#7B6F62';
                  const isEditingThis = editingEntryId === eId;
                  return (
                    <div key={eId || idx} className="material-card">
                      <div
                        className="material-swatch-box"
                        style={{
                          backgroundColor: swatchColor,
                          position: 'relative',
                          overflow: 'hidden',
                          cursor: it._id || it.id ? 'pointer' : 'default'
                        }}
                        onClick={() => (it._id || it.id) && handleOpenItemDetails(it)}
                      >
                        {coverId && (
                          <LibraryFileImage
                            fileId={coverId}
                            variant="thumb"
                            alt={it.title || 'Entry'}
                            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        )}
                        <span className="material-code-chip" style={{ position: 'relative', zIndex: 1 }}>{it.code || it.kind || 'MAT'}</span>
                      </div>
                      <div className="material-card-body">
                        <div className="material-meta-row">
                          {(it.material?.category || it.category) && <Badge variant="neutral">{it.material?.category || it.category}</Badge>}
                          {entry.areaId && <Badge variant="primary">{entry.areaId}</Badge>}
                        </div>
                        <h3 className="material-name">{it.title || entry.note || 'Curated Item'}</h3>
                        {isEditingThis ? (
                          <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                            <input
                              type="text"
                              className="form-input"
                              style={{ padding: '4px 8px', fontSize: '12px', flex: 1 }}
                              value={editingEntryNote}
                              onChange={(e) => setEditingEntryNote(e.target.value)}
                              placeholder="Placement or specification note"
                            />
                            <Button size="sm" variant="primary" onClick={() => handleSaveBoardEntryNote(eId)}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingEntryId(null)}>Cancel</Button>
                          </div>
                        ) : (
                          entry.note && <p className="spec-val" style={{ fontStyle: 'italic', marginTop: '4px' }}>"{entry.note}"</p>
                        )}
                        <div className="material-actions" style={{ marginTop: '12px', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={ArrowUp}
                              disabled={idx === 0}
                              onClick={() => handleReorderBoardEntries(idx, idx - 1)}
                              title="Move Up"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={ArrowDown}
                              disabled={idx === selectedBoard.entries.length - 1}
                              onClick={() => handleReorderBoardEntries(idx, idx + 1)}
                              title="Move Down"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Edit2}
                              onClick={() => {
                                setEditingEntryId(eId);
                                setEditingEntryNote(entry.note || '');
                              }}
                              title="Edit Note"
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            onClick={async () => {
                              await libraryService.removeBoardEntry(selectedBoard._id || selectedBoard.id, eId);
                              showToast('Item unpinned from board.');
                              handleOpenBoardDetails(selectedBoard);
                            }}
                          >
                            Unpin
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="library-toolbar-card" style={{ padding: '12px 16px' }}>
              <div className="library-toolbar-top">
                <div className="library-search-box">
                  <Search size={15} className="library-search-icon" />
                  <input
                    type="text"
                    placeholder="Search mood boards by name or description..."
                    value={boardSearch}
                    onChange={(e) => setBoardSearch(e.target.value)}
                    className="library-search-input search-input"
                    style={{ border: 'none', background: 'transparent', outline: 'none', boxShadow: 'none' }}
                  />
                  {boardSearch && (
                    <button type="button" className="library-search-clear-btn" onClick={() => setBoardSearch('')} title="Clear search">
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div className="library-toolbar-controls">
                  {studioProjects.length > 0 && (
                    <div style={{ minWidth: '185px' }}>
                      <Select
                        size="sm"
                        value={boardProjectFilter}
                        onChange={(e) => setBoardProjectFilter(e.target.value)}
                        options={[
                          { value: 'ALL', label: 'All Projects & Studio' },
                          ...studioProjects.map((p) => ({ value: p._id || p.id, label: p.name || p.title }))
                        ]}
                      />
                    </div>
                  )}
                  <div style={{ minWidth: '150px' }}>
                    <Select
                      size="sm"
                      value={boardStatusFilter}
                      onChange={(e) => setBoardStatusFilter(e.target.value)}
                      options={[
                        { value: 'ACTIVE', label: 'Active Boards' },
                        { value: 'ARCHIVED', label: 'Archived Boards' },
                        { value: 'ALL', label: 'All Boards' }
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>

            {boards.length === 0 ? (
              <div className="library-empty-box">
                <div className="library-empty-icon-outer-ring">
                  <div className="library-empty-icon-circle">
                    <FolderPlus size={26} strokeWidth={1.8} />
                  </div>
                </div>
                <h3 className="library-empty-title">No Mood Boards Found</h3>
                <p className="library-empty-desc">Create client presentation mood boards to curate finishes, hardware palettes, and spatial schemes.</p>
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => {
                    setEditingBoardId(null);
                    setBoardForm({ name: '', description: '', status: 'ACTIVE', projectId: '' });
                    setCreateBoardModalOpen(true);
                  }}
                >
                  Create First Mood Board
                </Button>
              </div>
            ) : (
              <div className="boards-grid">
                {boards.map((b) => (
                  <div
                    key={b._id || b.id}
                    className="board-card"
                    onClick={() => handleOpenBoardDetails(b)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="board-card-header">
                      <span className="card-code-pill">{b.code || 'BRD-0001'}</span>
                      <Badge variant={b.status === 'ACTIVE' ? 'success' : 'neutral'}>{b.status || 'ACTIVE'}</Badge>
                    </div>
                    <h3 className="board-title">{b.name}</h3>
                    <p className="board-desc">{b.description || 'No description provided.'}</p>
                    <div className="board-footer">
                      <span className="board-count">{b.entryCount ?? b.entries?.length ?? 0} Curated Items</span>
                      <span className="board-date">{b.createdAt ? new Date(b.createdAt).toLocaleDateString() : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
        /* Items Grid (Materials, Portfolio, Reference) */
        items.length === 0 ? (
          <div className="library-empty-box">
            <div className="library-empty-icon-outer-ring">
              <div className="library-empty-icon-circle">
                <Layers size={28} strokeWidth={1.8} />
              </div>
            </div>
            <h3 className="library-empty-title">
              {searchTerm || activeCategory !== 'All' || showFavouritesOnly
                ? 'No Matching Specifications Found'
                : `No ${activeTab === 'MATERIAL' ? 'Material Specifications' : activeTab === 'PORTFOLIO' ? 'Portfolio Projects' : 'Design References'} Found`}
            </h3>
            <p className="library-empty-desc">
              {searchTerm || activeCategory !== 'All' || showFavouritesOnly
                ? 'No library items match your current filter criteria. Try resetting your search or category filter.'
                : `Store curated ${activeTab === 'MATERIAL' ? 'material specifications, physical samples, and finishes' : activeTab === 'PORTFOLIO' ? 'completed architectural projects' : 'design inspiration'} directly in your studio cloud.`}
            </p>
            {searchTerm || activeCategory !== 'All' || showFavouritesOnly ? (
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                onClick={() => {
                  setSearchTerm('');
                  setActiveCategory('All');
                  setShowFavouritesOnly(false);
                  setStatusFilter('ACTIVE');
                }}
              >
                Reset Filters
              </Button>
            ) : (
              <div className="library-empty-actions-col">
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => {
                    setEditingItemId(null);
                    resetItemForm();
                    setCreateItemModalOpen(true);
                  }}
                >
                  Add {activeTab === 'MATERIAL' ? 'First Material Spec' : activeTab === 'PORTFOLIO' ? 'First Project' : 'First Reference'}
                </Button>
                {activeTab === 'MATERIAL' && (
                  <div className="library-empty-features-hint">
                    <span className="hint-pill">Physical Samples</span>
                    <span className="dot-sep">&bull;</span>
                    <span className="hint-pill">High-Res Textures</span>
                    <span className="dot-sep">&bull;</span>
                    <span className="hint-pill">Data Sheets</span>
                    <span className="dot-sep">&bull;</span>
                    <span className="hint-pill">Vendor Rates</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="materials-grid">
            {items.map((item) => {
              const coverFileId = item.coverFileId || item.coverPhotoId || item.cover?.fileId || item.photos?.[0]?.fileId || item.photos?.[0]?._id;
              const swatchColor = item.material?.color || '#7B6F62';
              const code = item.code || (item.kind === 'MATERIAL' ? 'MAT' : item.kind === 'PORTFOLIO' ? 'PRT' : 'REF');

              return (
                <div
                  key={item._id || item.id}
                  className="material-card"
                  onClick={() => handleOpenItemDetails(item)}
                >
                  {/* Swatch or Authenticated Image Cover */}
                  <div
                    className="material-swatch-box"
                    style={{
                      backgroundColor: swatchColor,
                      position: 'relative',
                      overflow: 'hidden'
                    }}
                  >
                    {coverFileId && (
                      <LibraryFileImage
                        fileId={coverFileId}
                        variant="thumb"
                        alt={item.title}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )}
                    <span className="material-code-chip" style={{ position: 'relative', zIndex: 1 }}>{code}</span>
                    <button
                      type="button"
                      className={`material-fav-chip-btn ${item.isFavourite ? 'is-fav' : ''}`}
                      onClick={(e) => handleToggleFavourite(item, e)}
                      title={item.isFavourite ? 'Remove Favourite' : 'Mark Favourite'}
                    >
                      <Star size={13} fill={item.isFavourite ? '#B89A74' : 'none'} color="#B89A74" />
                    </button>
                  </div>

                  <div className="material-card-body">
                    <div className="material-meta-row">
                      <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#7B6F62', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {item.material?.category || item.portfolio?.category || item.reference?.category || item.kind}
                      </span>
                      <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>{item.status}</Badge>
                    </div>

                    <h3 className="material-name" style={{ margin: 0 }}>{item.title}</h3>
                    {item.description && <p className="material-desc-excerpt">{item.description}</p>}

                    {/* Specs section based on kind */}
                    {item.kind === 'MATERIAL' && item.material && (
                      <div className="material-specs-list">
                        {item.material.finish && (
                          <div className="spec-row">
                            <span className="spec-label">Finish:</span>
                            <span className="spec-val">{item.material.finish}</span>
                          </div>
                        )}
                        {item.material.brand && (
                          <div className="spec-row">
                            <span className="spec-label">Brand:</span>
                            <span className="spec-val">{item.material.brand}</span>
                          </div>
                        )}
                        {item.material.indicativeRatePaise && (
                          <div className="spec-row">
                            <span className="spec-label">Rate:</span>
                            <span className="spec-val">₹{(item.material.indicativeRatePaise / 100).toLocaleString('en-IN')} /{item.material.unit || 'sqft'}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {item.kind === 'PORTFOLIO' && item.portfolio && (
                      <div className="material-specs-list">
                        {item.portfolio.city && (
                          <div className="spec-row">
                            <span className="spec-label">Location:</span>
                            <span className="spec-val">{item.portfolio.city}</span>
                          </div>
                        )}
                        {item.portfolio.year && (
                          <div className="spec-row">
                            <span className="spec-label">Year:</span>
                            <span className="spec-val">{item.portfolio.year}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Card Actions */}
                    <div className="material-actions" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={ImageIcon}
                        onClick={() => setUploadModalItem(item)}
                        title="Upload Photos"
                      >
                        {item.photoCount || 0} Photos
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Edit2}
                        onClick={(e) => handleOpenEditItem(item, e)}
                        title="Edit Item"
                      />

                      <Dropdown
                        align="right"
                        trigger={
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={MoreVertical}
                            title="More actions"
                          />
                        }
                      >
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={(e) => handleCloneItem(item, e)}
                        >
                          <Copy size={14} className="dropdown-item-icon" />
                          <span>Clone Item</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={(e) => handleDeleteItem(item, e)}
                        >
                          <Trash2 size={14} className="dropdown-item-icon" />
                          <span>Move to Trash</span>
                        </button>
                      </Dropdown>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Modal: Create / Edit Item */}
      <Modal
        isOpen={createItemModalOpen}
        onClose={() => {
          setCreateItemModalOpen(false);
          setEditingItemId(null);
        }}
        title={`${editingItemId ? 'Edit' : 'Add New'} ${itemForm.kind === 'MATERIAL' ? 'Material Specification' : itemForm.kind === 'PORTFOLIO' ? 'Portfolio Project' : 'Design Reference'}`}
        size="lg"
      >
        <form onSubmit={handleCreateItemSubmit} className="lib-modal-form">
          {itemForm.kind === 'PORTFOLIO' && !editingItemId && studioProjects.length > 0 && (
            <Select
              label="Prefill from Existing Project (Optional)"
              value={itemForm.projectId}
              onChange={(e) => handlePrefillPortfolioFromProject(e.target.value)}
              placeholder="-- Choose Studio Project to Prefill --"
              options={[
                { value: '', label: '-- Choose Studio Project to Prefill --' },
                ...studioProjects.map((p) => ({
                  value: p._id || p.id,
                  label: p.name || p.title,
                  sublabel: p.projectCode || p.code || null
                }))
              ]}
            />
          )}

          <Input
            label="Title / Name *"
            placeholder="Enter item title"
            value={itemForm.title}
            onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
            required
          />

          <div className="form-grid-2">
            <Select
              label="Category"
              value={itemForm.category}
              onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
              options={categoryFilterList.filter((c) => c !== 'All').map((c) => ({ value: c, label: c }))}
            />

            <div>
              <Input
                label="Tags (Comma separated)"
                placeholder="Enter tags (comma separated)"
                value={itemForm.tags}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemForm({ ...itemForm, tags: val });
                  const lastPart = val.split(',').pop().trim();
                  if (lastPart.length >= 1) {
                    libraryService.getTags(lastPart).then((tags) => {
                      if (Array.isArray(tags)) setTagSuggestions(tags);
                    }).catch(() => { });
                  }
                }}
              />
              {tagSuggestions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                  {tagSuggestions.slice(0, 8).map((tagObj) => {
                    const tName = typeof tagObj === 'string' ? tagObj : (tagObj.tag || tagObj.name || tagObj._id);
                    if (!tName) return null;
                    return (
                      <button
                        key={tName}
                        type="button"
                        onClick={() => {
                          const existing = itemForm.tags.split(',').map((s) => s.trim()).filter(Boolean);
                          if (!existing.includes(tName)) {
                            setItemForm({ ...itemForm, tags: [...existing, tName].join(', ') });
                          }
                        }}
                        style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          background: '#FAF8F5',
                          border: '1px solid #E8E3DB',
                          color: '#7B6F62',
                          cursor: 'pointer'
                        }}
                      >
                        + {tName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="form-field-group">
            <label className="field-label">Description</label>
            <textarea
              className="field-textarea"
              rows={3}
              placeholder="Detailed architectural and material description..."
              value={itemForm.description}
              onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
            />
          </div>

          {itemForm.kind === 'MATERIAL' && (
            <>
              <h4 className="section-divider-title">Material Properties</h4>
              <div className="form-grid-2">
                <Input
                  label="Brand / Supplier"
                  placeholder="Enter brand or supplier name"
                  value={itemForm.brand}
                  onChange={(e) => setItemForm({ ...itemForm, brand: e.target.value })}
                />
                <Input
                  label="Model / Product Code"
                  placeholder="Enter SKU or catalog code"
                  value={itemForm.modelCode}
                  onChange={(e) => setItemForm({ ...itemForm, modelCode: e.target.value })}
                />
              </div>

              <div className="form-grid-3">
                <Input
                  label="Finish"
                  placeholder="Enter finish"
                  value={itemForm.finish}
                  onChange={(e) => setItemForm({ ...itemForm, finish: e.target.value })}
                />
                <Input
                  label="Size / Dimensions"
                  placeholder="Enter dimensions"
                  value={itemForm.size}
                  onChange={(e) => setItemForm({ ...itemForm, size: e.target.value })}
                />
                <Input
                  label="Unit"
                  placeholder="Enter unit of measure"
                  value={itemForm.unit}
                  onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
                />
              </div>

              <div className="form-grid-2">
                <Input
                  label="Indicative Rate (₹)"
                  type="number"
                  placeholder="Enter base rate"
                  value={itemForm.indicativeRateRupees}
                  onChange={(e) => setItemForm({ ...itemForm, indicativeRateRupees: e.target.value })}
                />
                <Input
                  label="Rate Note / Tax Note"
                  placeholder="Enter rate notes"
                  value={itemForm.rateNote}
                  onChange={(e) => setItemForm({ ...itemForm, rateNote: e.target.value })}
                />
              </div>
            </>
          )}

          {itemForm.kind === 'PORTFOLIO' && (
            <>
              <h4 className="section-divider-title">Portfolio Showcase Details</h4>
              <div className="form-grid-3">
                <Input
                  label="City"
                  placeholder="Enter city"
                  value={itemForm.city}
                  onChange={(e) => setItemForm({ ...itemForm, city: e.target.value })}
                />
                <Input
                  label="Year"
                  type="number"
                  placeholder="Enter year"
                  value={itemForm.year}
                  onChange={(e) => setItemForm({ ...itemForm, year: e.target.value })}
                />
                <Input
                  label="Built-up Area (Sq.Ft)"
                  type="number"
                  placeholder="Enter area"
                  value={itemForm.areaSqft}
                  onChange={(e) => setItemForm({ ...itemForm, areaSqft: e.target.value })}
                />
              </div>
            </>
          )}

          {itemForm.kind === 'REFERENCE' && (
            <>
              <h4 className="section-divider-title">Reference Source Details</h4>
              <div className="form-grid-2">
                <Input
                  label="Source URL"
                  placeholder="Enter reference URL"
                  value={itemForm.sourceUrl}
                  onChange={(e) => setItemForm({ ...itemForm, sourceUrl: e.target.value })}
                />
                <Input
                  label="Source / Attribution Note"
                  placeholder="Enter source name"
                  value={itemForm.sourceNote}
                  onChange={(e) => setItemForm({ ...itemForm, sourceNote: e.target.value })}
                />
              </div>
            </>
          )}

          <div className="modal-actions-bar">
            <Button
              variant="secondary"
              onClick={() => {
                setCreateItemModalOpen(false);
                setEditingItemId(null);
              }}
              type="button"
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={actionLoading}>
              Save Specification
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create / Edit Mood Board */}
      <Modal
        isOpen={createBoardModalOpen}
        onClose={() => {
          setCreateBoardModalOpen(false);
          setEditingBoardId(null);
        }}
        title={editingBoardId ? 'Edit Mood Board' : 'Create New Mood Board'}
        size="md"
      >
        <form onSubmit={handleCreateBoardSubmit} className="lib-modal-form">
          <Input
            label="Board Name *"
            placeholder="Enter mood board name"
            value={boardForm.name}
            onChange={(e) => setBoardForm({ ...boardForm, name: e.target.value })}
            required
          />

          {studioProjects.length > 0 && (
            <Select
              label="Associated Project (Optional)"
              value={boardForm.projectId || ''}
              onChange={(e) => setBoardForm({ ...boardForm, projectId: e.target.value })}
              placeholder="Company-wide Studio Mood Board"
              options={[
                { value: '', label: 'Company-wide Studio Mood Board' },
                ...studioProjects.map((p) => ({
                  value: p._id || p.id,
                  label: p.name || p.title,
                  sublabel: p.projectCode || p.code || null
                }))
              ]}
            />
          )}

          <div className="form-field-group">
            <label className="field-label">Description</label>
            <textarea
              className="field-textarea"
              rows={3}
              placeholder="Curated mood board notes and design intent..."
              value={boardForm.description}
              onChange={(e) => setBoardForm({ ...boardForm, description: e.target.value })}
            />
          </div>

          <div className="modal-actions-bar">
            <Button
              variant="secondary"
              onClick={() => {
                setCreateBoardModalOpen(false);
                setEditingBoardId(null);
              }}
              type="button"
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={actionLoading}>
              {editingBoardId ? 'Save Board Changes' : 'Create Board'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Upload Photos */}
      <Modal
        isOpen={Boolean(uploadModalItem)}
        onClose={() => {
          if (actionLoading) return;
          setUploadModalItem(null);
          setUploadFiles([]);
          setUploadProgress(null);
        }}
        title={`Upload Photos for "${uploadModalItem?.title}"`}
        size="md"
      >
        <form onSubmit={handleUploadPhotos} className="lib-modal-form">
          <p className="modal-help-text" style={{ marginBottom: '2px' }}>
            Upload JPEG, PNG, or WebP photos. Large selections upload automatically in batches of 10.
          </p>

          <label className={`lib-upload-dropzone ${uploadFiles.length > 0 ? 'has-files' : ''} ${actionLoading ? 'is-disabled' : ''}`}>
            <input
              key={uploadModalItem?._id || uploadModalItem?.id || 'upload-closed'}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
              disabled={actionLoading}
              required
            />
            <div className="lib-upload-dropzone-icon">
              {uploadFiles.length > 0 ? <CheckCircle size={22} /> : <ImageIcon size={22} />}
            </div>
            {uploadFiles.length > 0 ? (
              <div className="lib-upload-dropzone-copy">
                <span className="lib-upload-dropzone-title">
                  {uploadProgress
                    ? `Uploading batch ${uploadProgress.batchIndex} of ${uploadProgress.totalBatches}...`
                    : `${uploadFiles.length} photo${uploadFiles.length > 1 ? 's' : ''} selected`}
                </span>
                <span className="lib-upload-dropzone-hint">
                  {uploadFiles.length > 10
                    ? `Will upload in ${Math.ceil(uploadFiles.length / 10)} batches • Click to change`
                    : 'Click to change selection'}
                </span>
              </div>
            ) : (
              <div className="lib-upload-dropzone-copy">
                <span className="lib-upload-dropzone-title">
                  Drag &amp; drop photos here, or <span className="lib-upload-dropzone-link">Choose Files</span>
                </span>
                <span className="lib-upload-dropzone-hint">
                  Supports JPEG, PNG, and WebP
                </span>
              </div>
            )}
          </label>

          <div className="modal-actions-bar lib-upload-actions">
            <Button
              variant="secondary"
              onClick={() => {
                setUploadModalItem(null);
                setUploadFiles([]);
                setUploadProgress(null);
              }}
              type="button"
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={actionLoading || uploadFiles.length === 0}>
              {actionLoading
                ? uploadProgress
                  ? `Uploading (${uploadProgress.batchIndex}/${uploadProgress.totalBatches})...`
                  : 'Uploading...'
                : 'Upload Photos'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Duplicate Mood Board */}
      <Modal
        isOpen={duplicateBoardModalOpen}
        onClose={() => setDuplicateBoardModalOpen(false)}
        title="Duplicate Mood Board"
        size="md"
      >
        <form onSubmit={handleDuplicateBoardSubmit} className="lib-modal-form">
          <Input
            label="New Board Name"
            placeholder="Enter mood board name"
            value={duplicateBoardForm.name}
            onChange={(e) => setDuplicateBoardForm((prev) => ({ ...prev, name: e.target.value }))}
          />
          {studioProjects.length > 0 && (
            <Select
              label="Target Space / Project"
              value={duplicateBoardForm.projectId || ''}
              onChange={(e) => setDuplicateBoardForm((prev) => ({ ...prev, projectId: e.target.value }))}
              placeholder="Keep in Company Library"
              options={[
                { value: '', label: 'Company Library Space' },
                ...studioProjects.map((p) => ({
                  value: p._id || p.id,
                  label: p.name || p.title,
                  sublabel: p.projectCode || p.code || null
                }))
              ]}
            />
          )}
          <div className="modal-actions-bar">
            <Button variant="secondary" type="button" onClick={() => setDuplicateBoardModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={actionLoading}>
              {actionLoading ? 'Duplicating...' : 'Duplicate Board'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Material to Mood Board */}
      <Modal
        isOpen={addEntryModalOpen}
        onClose={() => setAddEntryModalOpen(false)}
        title="Pin Material / Reference to Mood Board"
        size="md"
      >
        <div className="lib-modal-form">
          <Select
            label="Select Item *"
            id="board-entry-item-select"
            value={selectedItemForBoard}
            onChange={(e) => setSelectedItemForBoard(e.target.value)}
            placeholder={boardCandidatesLoading ? 'Loading studio library items...' : '-- Choose from Library --'}
            options={[
              { value: '', label: boardCandidatesLoading ? 'Loading studio library items...' : '-- Choose from Library --' },
              ...(boardCandidateItems.length > 0 ? boardCandidateItems : items).map((it) => ({
                value: it._id || it.id,
                label: `[${it.code || it.kind}] ${it.title}`,
                sublabel: it.material?.category || it.reference?.category || it.kind
              }))
            ]}
            required
          />

          <Input
            label="Room / Space Area (Optional)"
            placeholder="Enter room or area name"
            value={entryArea}
            onChange={(e) => setEntryArea(e.target.value)}
          />

          <Input
            label="Placement Note / Usage Details"
            placeholder="Enter specification or quantity note"
            value={entryNote}
            onChange={(e) => setEntryNote(e.target.value)}
          />

          <div className="modal-actions-bar">
            <Button variant="secondary" onClick={() => setAddEntryModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!selectedItemForBoard || actionLoading}
              onClick={handleAddBoardEntry}
            >
              Pin to Board
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Item Detail Preview */}
      <Modal
        isOpen={Boolean(detailModalItem)}
        onClose={() => setDetailModalItem(null)}
        title={detailModalItem?.title || 'Specification Details'}
        size="lg"
      >
        {detailModalItem && (
          <div className="detail-modal-content">
            <div className="detail-header-chips">
              <Badge variant="primary">{detailModalItem.kind}</Badge>
              <Badge variant="neutral">{detailModalItem.code || 'M2.5'}</Badge>
              <Badge variant={detailModalItem.status === 'ACTIVE' ? 'success' : 'neutral'}>
                {detailModalItem.status}
              </Badge>
              {detailModalItem.visibility && (
                <Badge variant="neutral">{detailModalItem.visibility}</Badge>
              )}
            </div>

            <p className="detail-desc">{detailModalItem.description || 'No detailed description entered.'}</p>

            {detailModalItem.material && (
              <div className="detail-specs-table">
                <h4>Material Specifications</h4>
                <div className="spec-grid">
                  <div><strong>Category:</strong> {detailModalItem.material.category || '-'}</div>
                  <div><strong>Brand:</strong> {detailModalItem.material.brand || '-'}</div>
                  <div><strong>Model Code:</strong> {detailModalItem.material.modelCode || '-'}</div>
                  <div><strong>Finish:</strong> {detailModalItem.material.finish || '-'}</div>
                  <div><strong>Size:</strong> {detailModalItem.material.size || '-'}</div>
                  <div>
                    <strong>Rate:</strong>{' '}
                    {detailModalItem.material.indicativeRatePaise
                      ? `₹${(detailModalItem.material.indicativeRatePaise / 100).toLocaleString('en-IN')} / ${detailModalItem.material.unit || 'sqft'}`
                      : '-'}
                  </div>
                </div>
              </div>
            )}

            {detailModalItem.portfolio && (
              <div className="detail-specs-table">
                <h4>Portfolio Specifications</h4>
                <div className="spec-grid">
                  <div><strong>Location:</strong> {detailModalItem.portfolio.city}, {detailModalItem.portfolio.state || ''}</div>
                  <div><strong>Completion Year:</strong> {detailModalItem.portfolio.year || '-'}</div>
                  <div><strong>Area:</strong> {detailModalItem.portfolio.areaSqft ? `${detailModalItem.portfolio.areaSqft} Sq.Ft` : '-'}</div>
                  <div><strong>Role:</strong> {detailModalItem.portfolio.role || '-'}</div>
                </div>
              </div>
            )}

            {(detailModalItem.photos || []).length > 0 && (
              <div className="detail-specs-table" style={{ marginTop: '12px' }}>
                <h4>Photos &amp; Original Assets ({detailModalItem.photos.length})</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '8px' }}>
                  {detailModalItem.photos.map((ph, idx) => {
                    const fileId = ph.fileId || ph._id || ph.id;
                    const isCover = String(detailModalItem.coverPhotoId || detailModalItem.coverFileId || '') === String(fileId);
                    return (
                      <div
                        key={fileId || idx}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          padding: '8px',
                          background: '#FAF8F5',
                          border: isCover ? '1.5px solid #B08D57' : '1px solid #E8E3DB',
                          borderRadius: '8px',
                          width: '154px'
                        }}
                      >
                        {fileId && (
                          <div
                            style={{ cursor: 'pointer', position: 'relative', height: '88px', background: '#EDE7DE', borderRadius: '6px', overflow: 'hidden' }}
                            onClick={() => setLightboxPhoto({ fileId, title: ph.caption || ph.name || `Asset ${idx + 1}` })}
                            title="Click to inspect full preview"
                          >
                            <LibraryFileImage
                              fileId={fileId}
                              variant="thumb"
                              alt={ph.caption || 'Asset'}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        )}
                        {ph.caption && (
                          <div style={{ fontSize: '11px', color: '#5A524A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ph.caption}
                          </div>
                        )}
                        {fileId && (
                          <div style={{ display: 'flex', gap: '3px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleReorderItemPhotos(idx, idx - 1)}
                              title="Move Photo Left"
                              style={{ padding: '4px 5px', borderRadius: '6px', border: '1px solid #E8E3DB', background: '#FFFFFF', color: '#7B6F62', cursor: idx === 0 ? 'not-allowed' : 'pointer' }}
                            >
                              <ArrowLeft size={11} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === detailModalItem.photos.length - 1}
                              onClick={() => handleReorderItemPhotos(idx, idx + 1)}
                              title="Move Photo Right"
                              style={{ padding: '4px 5px', borderRadius: '6px', border: '1px solid #E8E3DB', background: '#FFFFFF', color: '#7B6F62', cursor: idx === detailModalItem.photos.length - 1 ? 'not-allowed' : 'pointer' }}
                            >
                              <ArrowRight size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditPhotoCaption(ph)}
                              title="Edit Caption"
                              style={{ padding: '4px 5px', borderRadius: '6px', border: '1px solid #E8E3DB', background: '#FFFFFF', color: '#7B6F62', cursor: 'pointer' }}
                            >
                              <Edit2 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetCover(fileId)}
                              title="Set as Cover"
                              style={{
                                padding: '4px 5px',
                                borderRadius: '6px',
                                border: '1px solid #E8E3DB',
                                background: isCover ? '#FDF4E3' : '#FFFFFF',
                                color: isCover ? '#947A5C' : '#7B6F62',
                                cursor: 'pointer'
                              }}
                            >
                              <Star size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => libraryService.downloadFile(fileId, ph.name || `asset_${idx + 1}`).catch((err) => showToast(extractErrorMessage(err, 'Download failed'), 'error'))}
                              title="Download Original"
                              style={{ padding: '4px 5px', borderRadius: '6px', border: '1px solid #E8E3DB', background: '#FFFFFF', color: '#1E1A17', cursor: 'pointer' }}
                            >
                              <Download size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAssetPhoto(fileId)}
                              title="Remove Photo"
                              style={{
                                padding: '4px 5px',
                                borderRadius: '6px',
                                border: '1px solid #E8E3DB',
                                background: '#FFFFFF',
                                color: '#B5483A',
                                cursor: 'pointer'
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Technical Datasheets (PDF) */}
            <div className="detail-specs-table" style={{ marginTop: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h4 style={{ margin: 0 }}>Datasheets &amp; Specifications ({(detailModalItem.datasheets || []).length})</h4>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    border: '1px solid #DFD8CE',
                    background: '#FAF8F5',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#1E1A17',
                    cursor: datasheetUploading ? 'wait' : 'pointer'
                  }}
                >
                  <Plus size={12} /> {datasheetUploading ? 'Uploading...' : 'Add Datasheet'}
                  <input type="file" accept=".pdf,.doc,.docx" multiple style={{ display: 'none' }} onChange={handleUploadDatasheets} disabled={datasheetUploading} />
                </label>
              </div>
              {(detailModalItem.datasheets || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {detailModalItem.datasheets.map((ds, idx) => {
                    const dsId = ds.fileId || ds._id || ds.id;
                    return (
                      <div key={dsId || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '6px', fontSize: '12.5px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <FileText size={13} color="#947A5C" /> {ds.title || ds.name || `Datasheet_${idx + 1}.pdf`}
                        </span>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          {dsId && (
                            <button
                              type="button"
                              onClick={() => handleEditDatasheetTitle(ds)}
                              style={{ border: 'none', background: 'transparent', color: '#7B6F62', cursor: 'pointer', padding: '2px' }}
                              title="Edit Datasheet Title"
                            >
                              <Edit2 size={12} />
                            </button>
                          )}
                          {dsId && (
                            <button
                              type="button"
                              onClick={() => libraryService.downloadFile(dsId, ds.name || `datasheet_${idx + 1}.pdf`).catch((err) => showToast(extractErrorMessage(err, 'Download failed'), 'error'))}
                              style={{ border: 'none', background: 'transparent', color: '#7B6F62', fontWeight: 600, fontSize: '12px', cursor: 'pointer', padding: 0 }}
                            >
                              Download
                            </button>
                          )}
                          {dsId && (
                            <button type="button" onClick={() => handleDeleteDatasheet(dsId)} style={{ border: 'none', background: 'transparent', color: '#B5483A', cursor: 'pointer', padding: '2px' }} title="Delete Datasheet">
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {detailUsage && (
              <div style={{ marginTop: '10px', padding: '8px 12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '8px', fontSize: '12px', color: '#7B6F62' }}>
                Used in <strong>{Array.isArray(detailUsage.projects) ? detailUsage.projects.length : (detailUsage.count || 0)}</strong> project(s)
              </div>
            )}

            <div className="modal-actions-bar">
              <Button
                variant="secondary"
                icon={CheckCircle}
                onClick={() => handleToggleItemStatus(detailModalItem)}
              >
                {detailModalItem.status === 'ACTIVE' ? 'Archive Item' : 'Activate Item'}
              </Button>
              <Button
                variant="secondary"
                icon={Edit2}
                onClick={(e) => {
                  const it = detailModalItem;
                  setDetailModalItem(null);
                  handleOpenEditItem(it, e);
                }}
              >
                Edit Item
              </Button>
              <Button variant="secondary" onClick={() => setDetailModalItem(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: High-Res Photo Preview Lightbox (GET /library/files/{fileId}/preview) */}
      <Modal
        isOpen={Boolean(lightboxPhoto)}
        onClose={() => setLightboxPhoto(null)}
        title={lightboxPhoto?.title || 'Asset Preview'}
        size="lg"
      >
        {lightboxPhoto && (
          <div className="lightbox-modal-content">
            <div className="lightbox-img-frame" style={{ minHeight: '280px', width: '100%' }}>
              <LibraryFileImage
                fileId={lightboxPhoto.fileId}
                variant="preview"
                alt={lightboxPhoto.title}
                className="lightbox-full-img"
              />
            </div>
            <div className="modal-actions-bar" style={{ marginTop: '14px', width: '100%', justifyContent: 'flex-end' }}>
              <Button
                variant="secondary"
                icon={Download}
                onClick={() => libraryService.downloadFile(lightboxPhoto.fileId, lightboxPhoto.title).catch((err) => showToast(extractErrorMessage(err, 'Download failed'), 'error'))}
              >
                Download Original
              </Button>
              <Button variant="primary" onClick={() => setLightboxPhoto(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default LibraryPage;
