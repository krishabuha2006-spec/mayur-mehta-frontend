import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit,
  Trash2,
  Copy,
  Lock,
  Unlock,
  RotateCcw,
  Ban,
  Upload,
  Users,
  FileSpreadsheet,
  History,
  Calendar,
  CheckCircle2,
  Download,
  Award,
  Share2,
  BarChart2,
  ClipboardCheck,
  Receipt,
  ShieldCheck
} from 'lucide-react';
import { rfqService } from '../../services/rfqService';
import { directoryService } from '../../services/directoryService';
import { drawingService } from '../../services/drawingService';
import { WorkOrdersPanel } from './WorkOrdersPanel';
import { ClientQuotationsPanel } from './ClientQuotationsPanel';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { Toast } from '../../components/common/Toast/Toast';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatCurrency } from '../../utils/formatCurrency';
import './ProcurementWorkbench.css';

const RFQ_STATUSES = ['ALL', 'DRAFT', 'OPEN', 'CLOSED', 'CANCELLED'];

const RFQ_BADGE_MAP = {
  DRAFT: { label: 'Draft', variant: 'neutral' },
  OPEN: { label: 'Open Bidding', variant: 'success' },
  CLOSED: { label: 'Closed / Unsealed', variant: 'warning' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
  AWARDED: { label: 'Awarded', variant: 'success' }
};

const CATEGORIES = [
  'Civil & Structural',
  'Electrical & Lighting',
  'Plumbing & Sanitary',
  'HVAC & MEP',
  'Carpentry & Joinery',
  'Stone, Tile & Flooring',
  'Glass, Glazing & Aluminum',
  'Loose Furniture & Decor',
  'Landscape',
  'General Contracting'
];

const BOQ_UNITS = ['Sq.ft', 'Sq.m', 'Nos', 'Rft', 'Rmt', 'Kg', 'Ltr', 'LS', 'Set', 'Lot'];

function getId(obj) {
  return obj?._id || obj?.id || '';
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toInputDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function getActorName(u) {
  if (!u) return 'Studio User';
  if (typeof u === 'string') return u;
  return u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Studio User';
}

export function ProcurementWorkbench({
  projectId = null,
  projectsList = []
}) {
  const [moduleView, setModuleView] = useState('rfqs'); // 'rfqs' | 'work-orders' | 'client-quotations'
  const [rfqs, setRfqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Create RFQ Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [projectDrawings, setProjectDrawings] = useState([]);
  const [createForm, setCreateForm] = useState({
    projectId: projectId || '',
    title: '',
    category: CATEGORIES[0],
    dueDate: '',
    description: '',
    drawingIds: []
  });

  // Inspector Modal
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('overview'); // 'overview' | 'items' | 'invites' | 'events'
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [selectedRfq, setSelectedRfq] = useState(null);
  const [items, setItems] = useState([]);
  const [invites, setInvites] = useState([]);
  const [events, setEvents] = useState([]);

  // Overview edit state
  const [editingDraft, setEditingDraft] = useState(false);
  const [draftForm, setDraftForm] = useState({});
  const [savingDraft, setSavingDraft] = useState(false);

  // Reopen / Cancel prompt
  const [gatePrompt, setGatePrompt] = useState(null); // { type: 'reopen'|'cancel', title }
  const [gateDueDate, setGateDueDate] = useState('');
  const [gateReason, setGateReason] = useState('');

  // Vendor Portal Connect Codes & Link Admin Modal
  const [vendorCodesOpen, setVendorCodesOpen] = useState(false);
  const [vendorCodePartnerId, setVendorCodePartnerId] = useState('');
  const [vendorCodesList, setVendorCodesList] = useState([]);
  const [vendorCodesLoading, setVendorCodesLoading] = useState(false);
  const [generatingVendorCode, setGeneratingVendorCode] = useState(false);

  const loadVendorCodes = async (partnerId) => {
    if (!partnerId) {
      setVendorCodesList([]);
      return;
    }
    setVendorCodesLoading(true);
    try {
      const res = await rfqService.getVendorConnectCodes(partnerId);
      setVendorCodesList(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load vendor connect codes'), 'error');
      setVendorCodesList([]);
    } finally {
      setVendorCodesLoading(false);
    }
  };

  const handleGenerateVendorCode = async () => {
    if (!vendorCodePartnerId) return;
    setGeneratingVendorCode(true);
    try {
      await rfqService.generateVendorConnectCode(vendorCodePartnerId, {});
      showToast('Vendor Connect Code generated.');
      await loadVendorCodes(vendorCodePartnerId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to generate vendor connect code'), 'error');
    } finally {
      setGeneratingVendorCode(false);
    }
  };

  const handleRevokeVendorCode = async (codeId) => {
    if (!vendorCodePartnerId || !codeId) return;
    try {
      await rfqService.revokeVendorConnectCode(vendorCodePartnerId, codeId);
      showToast('Unused connect code revoked.');
      await loadVendorCodes(vendorCodePartnerId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to revoke connect code'), 'error');
    }
  };

  const handleRevokeVendorLink = async (linkId) => {
    if (!linkId) return;
    try {
      await rfqService.revokeVendorLink(linkId, { reason: 'Revoked from Procurement Workbench' });
      showToast('Active vendor portal link revoked.');
      if (vendorCodePartnerId) await loadVendorCodes(vendorCodePartnerId);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to revoke vendor link'), 'error');
    }
  };
  const [submittingGate, setSubmittingGate] = useState(false);

  // BOQ Items state
  const [newItemForm, setNewItemForm] = useState({
    itemCode: '',
    name: '',
    description: '',
    unit: 'Sq.ft',
    quantity: 1,
    estimatedRate: ''
  });
  const [savingItem, setSavingItem] = useState(false);
  const [editingItemId, setEditingItemId] = useState('');
  const [editItemForm, setEditItemForm] = useState({});
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  // Invites state
  const [partners, setPartners] = useState([]);
  const [selectedPartnerIds, setSelectedPartnerIds] = useState([]);
  const [inviting, setInviting] = useState(false);
  const [inviteDueEdits, setInviteDueEdits] = useState({});

  // Quotes & Comparison state (7 Endpoints)
  const [quotes, setQuotes] = useState([]);
  const [activeQuoteDetail, setActiveQuoteDetail] = useState(null);
  const [offlineQuoteOpen, setOfflineQuoteOpen] = useState(false);
  const [offlineQuoteForm, setOfflineQuoteForm] = useState({ partnerId: '', notes: '', rates: {} });
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [comparison, setComparison] = useState(null);
  const [shareSnippet, setShareSnippet] = useState('');
  const [awardMode, setAwardMode] = useState('WHOLE'); // 'WHOLE' | 'SPLIT'
  const [awardQuoteId, setAwardQuoteId] = useState('');
  const [splitSelections, setSplitSelections] = useState({});
  const [awarding, setAwarding] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (projectId) setCreateForm((p) => ({ ...p, projectId }));
  }, [projectId]);

  const loadRfqs = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        limit: 100,
        ...(projectId ? { projectId } : {}),
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {})
      };
      const res = await rfqService.getRfqs(params);
      setRfqs(res?.items || []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load RFQs'), 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId, statusFilter, showToast]);

  useEffect(() => {
    loadRfqs();
  }, [loadRfqs]);

  // Load project drawings when project chosen inside Create RFQ modal
  useEffect(() => {
    const pid = createForm.projectId || projectId;
    if (!createOpen || !pid) {
      setProjectDrawings([]);
      return;
    }
    drawingService
      .getProjectDrawings(pid, { limit: 100 })
      .then((res) => setProjectDrawings(res?.items || []))
      .catch(() => setProjectDrawings([]));
  }, [createOpen, createForm.projectId, projectId]);

  const kpis = useMemo(() => {
    const total = rfqs.length;
    const draft = rfqs.filter((r) => String(r.status).toUpperCase() === 'DRAFT').length;
    const open = rfqs.filter((r) => String(r.status).toUpperCase() === 'OPEN').length;
    const closed = rfqs.filter((r) => String(r.status).toUpperCase() === 'CLOSED').length;
    const cancelled = rfqs.filter((r) => String(r.status).toUpperCase() === 'CANCELLED').length;
    return { total, draft, open, closed, cancelled };
  }, [rfqs]);

  const filteredRfqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rfqs.filter((r) => {
      if (statusFilter !== 'ALL' && String(r.status).toUpperCase() !== statusFilter) return false;
      if (!q) return true;
      const hay = [r.rfqNumber, r.code, r.title, r.category, r.scope, r.project?.name, r.projectName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rfqs, statusFilter, search]);

  const openInspector = async (rfqOrId, initialTab = 'overview') => {
    const id = typeof rfqOrId === 'string' ? rfqOrId : getId(rfqOrId);
    if (!id) return;

    setInspectorOpen(true);
    setInspectorTab(initialTab);
    setInspectorLoading(true);
    setEditingDraft(false);
    setEditingItemId('');
    setActiveQuoteDetail(null);
    setShareSnippet('');

    try {
      const [detailRes, itemsRes, invitesRes, quotesRes, compRes, eventsRes, partnersRes] = await Promise.allSettled([
        rfqService.getRfqById(id),
        rfqService.getRfqItems(id),
        rfqService.getRfqInvites(id),
        rfqService.getRfqQuotes(id),
        rfqService.getRfqComparison(id),
        rfqService.getRfqEvents(id),
        directoryService.getPartners({ limit: 150 })
      ]);

      const detail = detailRes.status === 'fulfilled' && detailRes.value ? detailRes.value : (typeof rfqOrId === 'object' ? rfqOrId : null);
      setSelectedRfq(detail);
      if (detail) {
        setDraftForm({
          title: detail.title || '',
          category: detail.category || CATEGORIES[0],
          dueDate: toInputDate(detail.dueDate || detail.submissionDeadline),
          description: detail.description || ''
        });
      }

      setItems(itemsRes.status === 'fulfilled' ? (itemsRes.value?.items || detail?.items || []) : (detail?.items || []));
      setInvites(invitesRes.status === 'fulfilled' ? (invitesRes.value?.items || detail?.invites || []) : (detail?.invites || []));
      const loadedQuotes = quotesRes.status === 'fulfilled' ? (quotesRes.value?.items || []) : [];
      setQuotes(loadedQuotes);
      if (loadedQuotes.length > 0) setAwardQuoteId(getId(loadedQuotes[0]));
      setComparison(compRes.status === 'fulfilled' ? compRes.value : null);
      setEvents(eventsRes.status === 'fulfilled' ? (eventsRes.value?.items || []) : []);
      if (partnersRes.status === 'fulfilled') setPartners(Array.isArray(partnersRes.value) ? partnersRes.value : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load RFQ details'), 'error');
    } finally {
      setInspectorLoading(false);
    }
  };

  const refreshInspector = () => {
    if (selectedRfq) openInspector(getId(selectedRfq), inspectorTab);
  };

  const todayInputDate = new Date().toISOString().slice(0, 10);

  const toFutureDueIso = (dateStr) => {
    if (!dateStr) return undefined;
    const endOfDay = new Date(`${dateStr}T23:59:59`);
    if (Number.isNaN(endOfDay.getTime())) return undefined;
    return endOfDay.toISOString();
  };

  const isDueDateInPast = (dateStr) => {
    if (!dateStr) return false;
    const endOfDay = new Date(`${dateStr}T23:59:59`);
    return Number.isNaN(endOfDay.getTime()) || endOfDay.getTime() <= Date.now();
  };

  const handleCreateRfq = async (e) => {
    e.preventDefault();
    const targetPid = projectId || createForm.projectId;
    if (!targetPid || !createForm.title.trim()) {
      showToast('Project and RFQ title are required.', 'error');
      return;
    }
    if (isDueDateInPast(createForm.dueDate)) {
      showToast('Submission due date must be today or a future date.', 'error');
      return;
    }

    setCreating(true);
    try {
      const created = await rfqService.createRfq({
        projectId: targetPid,
        title: createForm.title.trim(),
        ...(createForm.dueDate ? { dueAt: toFutureDueIso(createForm.dueDate) } : {}),
        sealedBids: true,
        ...(createForm.description.trim() || createForm.category
          ? { scopeOfWork: [createForm.category ? `[${createForm.category}]` : '', createForm.description.trim()].filter(Boolean).join(' ') }
          : {})
      });
      showToast('RFQ created in DRAFT status.');
      setCreateOpen(false);
      setCreateForm({
        projectId: projectId || '',
        title: '',
        category: CATEGORIES[0],
        dueDate: '',
        description: '',
        drawingIds: []
      });
      await loadRfqs();
      if (getId(created)) openInspector(getId(created), 'items');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create RFQ'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!selectedRfq) return;
    if (isDueDateInPast(draftForm.dueDate)) {
      showToast('Submission due date must be today or a future date.', 'error');
      return;
    }
    setSavingDraft(true);
    try {
      await rfqService.updateRfq(getId(selectedRfq), {
        title: draftForm.title?.trim(),
        ...(draftForm.dueDate ? { dueAt: toFutureDueIso(draftForm.dueDate) } : {}),
        ...(draftForm.description?.trim() || draftForm.category
          ? { scopeOfWork: [draftForm.category ? `[${draftForm.category}]` : '', draftForm.description?.trim()].filter(Boolean).join(' ') }
          : {})
      });
      showToast('Draft RFQ updated.');
      setEditingDraft(false);
      refreshInspector();
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update draft RFQ'), 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteRfq = async (rfq) => {
    try {
      await rfqService.deleteRfq(getId(rfq));
      showToast('Draft RFQ deleted.');
      if (inspectorOpen && getId(selectedRfq) === getId(rfq)) setInspectorOpen(false);
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete draft RFQ'), 'error');
    }
  };

  const handleDuplicateRfq = async (rfq) => {
    try {
      const dup = await rfqService.duplicateRfq(getId(rfq));
      showToast('RFQ duplicated into a new DRAFT.');
      await loadRfqs();
      if (getId(dup)) openInspector(getId(dup), 'overview');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to duplicate RFQ'), 'error');
    }
  };

  const handleOpenRfq = async (rfq) => {
    try {
      await rfqService.openRfq(getId(rfq), {});
      showToast('RFQ opened & published to vendors.');
      if (inspectorOpen && getId(selectedRfq) === getId(rfq)) refreshInspector();
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to open RFQ'), 'error');
    }
  };

  const handleCloseRfq = async (rfq) => {
    try {
      await rfqService.closeRfq(getId(rfq), {});
      showToast('Submission gate closed & vendor bids unsealed.');
      if (inspectorOpen && getId(selectedRfq) === getId(rfq)) refreshInspector();
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to close RFQ'), 'error');
    }
  };

  const handleSubmitGatePrompt = async (e) => {
    e.preventDefault();
    if (!selectedRfq || !gatePrompt) return;
    setSubmittingGate(true);
    try {
      if (gatePrompt.type === 'reopen') {
        if (isDueDateInPast(gateDueDate)) {
          showToast('New submission due date must be today or a future date.', 'error');
          setSubmittingGate(false);
          return;
        }
        await rfqService.reopenRfq(getId(selectedRfq), {
          dueAt: toFutureDueIso(gateDueDate)
        });
        showToast('RFQ reopened with updated due date.');
      } else if (gatePrompt.type === 'cancel') {
        await rfqService.cancelRfq(getId(selectedRfq), {
          reason: gateReason.trim() || 'Cancelled by studio'
        });
        showToast('RFQ cancelled and invited vendors notified.');
      }
      setGatePrompt(null);
      setGateDueDate('');
      setGateReason('');
      refreshInspector();
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Gate action failed'), 'error');
    } finally {
      setSubmittingGate(false);
    }
  };

  // BOQ Line Items handlers
  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!selectedRfq || (!newItemForm.name.trim() && !newItemForm.description.trim())) {
      showToast('Item name or description is required.', 'error');
      return;
    }
    setSavingItem(true);
    try {
      const titleText = newItemForm.name.trim() || newItemForm.description.trim();
      const descText = [newItemForm.itemCode.trim() ? `[${newItemForm.itemCode.trim()}]` : '', newItemForm.description.trim()]
        .filter(Boolean)
        .join(' ');
      await rfqService.addRfqItem(getId(selectedRfq), {
        title: titleText,
        ...(descText ? { description: descText } : {}),
        uom: newItemForm.unit || 'SQFT',
        quantityMilli: Math.max(1, Math.round((Number(newItemForm.quantity) || 1) * 1000)),
        ...(newItemForm.estimatedRate !== '' ? { targetUnitPaise: Math.round(Number(newItemForm.estimatedRate) * 100) } : {}),
        isMandatory: true
      });
      showToast('BOQ item added.');
      setNewItemForm({ itemCode: '', name: '', description: '', unit: 'Sq.ft', quantity: 1, estimatedRate: '' });
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add BOQ line item'), 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleSaveItemEdit = async (itemId) => {
    if (!selectedRfq || !itemId) return;
    try {
      const titleText = editItemForm.name?.trim();
      const descText = [editItemForm.itemCode?.trim() ? `[${editItemForm.itemCode.trim()}]` : '', editItemForm.description?.trim()]
        .filter(Boolean)
        .join(' ');
      await rfqService.updateRfqItem(getId(selectedRfq), itemId, {
        ...(titleText ? { title: titleText } : {}),
        ...(descText ? { description: descText } : {}),
        ...(editItemForm.unit ? { uom: editItemForm.unit } : {}),
        quantityMilli: Math.max(1, Math.round((Number(editItemForm.quantity) || 1) * 1000)),
        ...(editItemForm.estimatedRate !== '' ? { targetUnitPaise: Math.round(Number(editItemForm.estimatedRate) * 100) } : {})
      });
      showToast('BOQ item updated.');
      setEditingItemId('');
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update line item'), 'error');
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!selectedRfq || !itemId) return;
    try {
      await rfqService.deleteRfqItem(getId(selectedRfq), itemId);
      showToast('Line item removed.');
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove line item'), 'error');
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!selectedRfq) return;
    if (!csvFile && !csvText.trim()) {
      showToast('Choose a .csv file or paste CSV lines.', 'error');
      return;
    }
    setImportingCsv(true);
    try {
      await rfqService.importRfqItemsCsv(getId(selectedRfq), csvFile || csvText.trim());
      showToast('BOQ items imported from CSV.');
      setCsvImportOpen(false);
      setCsvFile(null);
      setCsvText('');
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to import CSV line items'), 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const downloadSampleBoqCsv = () => {
    const sample = 'itemCode,name,description,unit,quantity,estimatedRate\nBOQ-01,Italian Marble Flooring,Statuario polished slabs 18mm thick,Sq.ft,1200,650\nBOQ-02,Modular Wardrobe Carcass,HDHMR matte laminate finish,Sq.ft,480,1450\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'Sample_RFQ_BOQ_Import.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  // Vendor Invite handlers
  const handleInviteVendors = async (e) => {
    e.preventDefault();
    if (!selectedRfq || selectedPartnerIds.length === 0) {
      showToast('Select at least one ACVC vendor partner.', 'error');
      return;
    }
    setInviting(true);
    try {
      await rfqService.inviteVendorsToRfq(getId(selectedRfq), {
        partnerIds: selectedPartnerIds,
        ...(selectedPartnerIds.length === 1 ? { partnerId: selectedPartnerIds[0] } : {})
      });
      showToast(`Invited ${selectedPartnerIds.length} vendor(s) cleanly.`);
      setSelectedPartnerIds([]);
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to invite vendor partners'), 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveInvite = async (inviteId) => {
    if (!selectedRfq || !inviteId) return;
    try {
      await rfqService.removeRfqInvite(getId(selectedRfq), inviteId);
      showToast('Vendor invitation removed.');
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove vendor invitation'), 'error');
    }
  };

  const handleUpdateInviteDueDate = async (inviteId) => {
    const val = inviteDueEdits[inviteId];
    if (!selectedRfq || !inviteId || !val) {
      showToast('Select a valid due date first.', 'warning');
      return;
    }
    if (isDueDateInPast(val)) {
      showToast('Vendor deadline must be today or a future date.', 'error');
      return;
    }
    try {
      await rfqService.updateInviteDueDate(getId(selectedRfq), inviteId, {
        dueAt: toFutureDueIso(val)
      });
      showToast('Vendor deadline extended.');
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to extend vendor deadline'), 'error');
    }
  };

  // Quotes & Comparison handlers
  const handleInspectQuote = async (q) => {
    if (!selectedRfq) return;
    try {
      const detail = await rfqService.getRfqQuoteById(getId(selectedRfq), getId(q));
      setActiveQuoteDetail(detail || q);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load quote details'), 'error');
    }
  };

  const handleSubmitOfflineQuote = async (e) => {
    e.preventDefault();
    if (!selectedRfq || !offlineQuoteForm.partnerId) {
      showToast('Select a vendor partner first.', 'error');
      return;
    }
    setSubmittingQuote(true);
    try {
      const quoteItems = items.map((it) => {
        const iid = getId(it);
        const rupeeVal = Number(offlineQuoteForm.rates[iid] || 0);
        const unitRatePaise = Math.round(rupeeVal * 100);
        return {
          itemId: iid,
          rfqItemId: iid,
          unitRatePaise,
          ratePaise: unitRatePaise,
          unitRate: rupeeVal
        };
      });
      await rfqService.submitOfflineQuote(getId(selectedRfq), {
        partnerId: offlineQuoteForm.partnerId,
        notes: offlineQuoteForm.notes.trim() || undefined,
        items: quoteItems,
        lines: quoteItems
      });
      showToast('Offline vendor quote recorded.');
      setOfflineQuoteOpen(false);
      setOfflineQuoteForm({ partnerId: '', notes: '', rates: {} });
      refreshInspector();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to enter offline vendor quote'), 'error');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleExportComparison = async () => {
    if (!selectedRfq) return;
    try {
      await rfqService.exportRfqComparisonCsv(getId(selectedRfq), {}, selectedRfq.rfqNumber || selectedRfq.code || 'RFQ');
      showToast('Comparison matrix CSV downloaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to export comparison CSV'), 'error');
    }
  };

  const handleGenerateShareSummary = async () => {
    if (!selectedRfq) return;
    try {
      const res = await rfqService.getRfqComparisonShareSummary(getId(selectedRfq));
      const text = typeof res === 'string' ? res : (res?.summary || res?.text || res?.snippet || JSON.stringify(res, null, 2));
      setShareSnippet(text);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast('L1/L2 summary snippet generated and copied.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to generate summary snippet'), 'error');
    }
  };

  const handleAwardRfq = async () => {
    if (!selectedRfq) return;
    setAwarding(true);
    try {
      const selectedQuote = quotes.find((q) => getId(q) === awardQuoteId);
      const selectedPartnerId = selectedQuote?.partnerId || selectedQuote?.partner?._id || selectedQuote?.partner?.id || awardQuoteId;
      const payload = awardMode === 'WHOLE'
        ? { awardMode: 'WHOLE', ...(selectedPartnerId ? { partnerId: selectedPartnerId } : {}) }
        : {
            awardMode: 'SPLIT',
            allocations: Object.entries(splitSelections)
              .filter(([, qid]) => Boolean(qid))
              .map(([itemId, quoteId]) => {
                const q = quotes.find((item) => getId(item) === quoteId);
                const pid = q?.partnerId || q?.partner?._id || q?.partner?.id;
                return { itemId, rfqItemId: itemId, quoteId, ...(pid ? { partnerId: pid } : {}) };
              })
          };
      await rfqService.awardRfq(getId(selectedRfq), payload);
      showToast('RFQ awarded & Work Order(s) generated cleanly.');
      refreshInspector();
      loadRfqs();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to finalize RFQ award'), 'error');
    } finally {
      setAwarding(false);
    }
  };

  const renderStatus = (status) => {
    const key = String(status || 'DRAFT').toUpperCase();
    const cfg = RFQ_BADGE_MAP[key] || { label: key, variant: 'neutral' };
    return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
  };

  return (
    <div className="rfq-workbench">
      {toast && (
        <div className="toast-container">
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      {/* Procurement Module Switcher (RFQs & Comparison | Work Orders | Client Quotations) */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '12px', padding: '8px 12px' }}>
        {[
          { id: 'rfqs', label: 'RFQs & Bid Comparison', icon: FileSpreadsheet },
          { id: 'work-orders', label: 'Work Orders & Progress', icon: ClipboardCheck },
          { id: 'client-quotations', label: 'Client Quotations', icon: Receipt }
        ].map((mod) => {
          const Icon = mod.icon;
          const active = moduleView === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              className={`rfq-tab-btn ${active ? 'is-active' : ''}`}
              onClick={() => setModuleView(mod.id)}
            >
              <Icon size={14} /> {mod.label}
            </button>
          );
        })}
      </div>

      {moduleView === 'work-orders' ? (
        <WorkOrdersPanel projectId={projectId} projectsList={projectsList} showToast={showToast} />
      ) : moduleView === 'client-quotations' ? (
        <ClientQuotationsPanel projectId={projectId} projectsList={projectsList} showToast={showToast} />
      ) : (
        <>
      {/* KPI Strip */}
      <div className="rfq-kpi-strip">
        <div className="rfq-kpi-card">
          <span className="rfq-kpi-label">Total RFQs</span>
          <span className="rfq-kpi-value">{kpis.total}</span>
          <span className="rfq-kpi-sub">Tender packages</span>
        </div>
        <div className="rfq-kpi-card">
          <span className="rfq-kpi-label">Drafts</span>
          <span className="rfq-kpi-value">{kpis.draft}</span>
          <span className="rfq-kpi-sub">Preparing BOQ</span>
        </div>
        <div className="rfq-kpi-card is-open">
          <span className="rfq-kpi-label">Open Bidding</span>
          <span className="rfq-kpi-value">{kpis.open}</span>
          <span className="rfq-kpi-sub">Receiving quotes</span>
        </div>
        <div className="rfq-kpi-card is-closed">
          <span className="rfq-kpi-label">Closed / Unsealed</span>
          <span className="rfq-kpi-value">{kpis.closed}</span>
          <span className="rfq-kpi-sub">Ready for comparison</span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rfq-toolbar">
        <div className="rfq-toolbar-top">
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
            <div className="rfq-search-box">
              <Search size={14} color="#7B6F62" />
              <input
                type="text"
                placeholder="Search RFQ code, title, trade/category, project..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="rfq-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter RFQs by status"
            >
              {RFQ_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL' ? 'All Statuses' : (RFQ_BADGE_MAP[st]?.label || st)}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="secondary"
              icon={ShieldCheck}
              onClick={() => {
                setVendorCodesOpen(true);
                const firstPid = vendorCodePartnerId || getId(partners[0]);
                if (firstPid) {
                  setVendorCodePartnerId(firstPid);
                  loadVendorCodes(firstPid);
                }
              }}
            >
              Vendor Portal Codes
            </Button>
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadRfqs}>
              Refresh
            </Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
              New RFQ
            </Button>
          </div>
        </div>
      </div>

      {/* RFQs Table */}
      <div className="rfq-table-card">
        {loading ? (
          <div className="rfq-empty-state">Loading procurement RFQs...</div>
        ) : filteredRfqs.length === 0 ? (
          <div className="rfq-empty-state">
            <FileSpreadsheet size={34} color="#C7B69E" />
            <div style={{ fontWeight: 700, color: '#1E1A17' }}>No RFQs found</div>
            <div style={{ fontSize: '12.5px' }}>Click &ldquo;+ New RFQ&rdquo; to create your first tender package.</div>
          </div>
        ) : (
          <div className="rfq-table-scroll">
            <table className="rfq-table">
              <thead>
                <tr>
                  <th>RFQ Code</th>
                  <th>Title &amp; Category</th>
                  {!projectId && <th>Project</th>}
                  <th>Due Date</th>
                  <th>BOQ Items</th>
                  <th>Invited Vendors</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRfqs.map((rfq) => {
                  const id = getId(rfq);
                  const st = String(rfq.status || 'DRAFT').toUpperCase();
                  return (
                    <tr key={id}>
                      <td>
                        <span className="rfq-code-tag">{rfq.rfqNumber || rfq.code || `RFQ-${id.slice(-4)}`}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#1E1A17' }}>{rfq.title || 'Untitled RFQ'}</div>
                        {rfq.category && <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{rfq.category}</div>}
                      </td>
                      {!projectId && <td>{rfq.project?.name || rfq.projectName || 'Project'}</td>}
                      <td style={{ fontSize: '12.5px', color: '#6B5F53' }}>
                        {formatDate(rfq.dueDate || rfq.submissionDeadline)}
                      </td>
                      <td>{rfq.itemsCount ?? rfq.itemCount ?? rfq.items?.length ?? '—'}</td>
                      <td>{rfq.invitesCount ?? rfq.inviteCount ?? rfq.invites?.length ?? '—'}</td>
                      <td>{renderStatus(st)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="rfq-row-actions">
                          <button
                            type="button"
                            className="rfq-icon-btn"
                            title="Manage BOQ, Invites & Bidding Gate"
                            onClick={() => openInspector(rfq, 'overview')}
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            className="rfq-icon-btn"
                            title="Duplicate RFQ as New Draft"
                            onClick={() => handleDuplicateRfq(rfq)}
                          >
                            <Copy size={14} />
                          </button>
                          {st === 'DRAFT' && (
                            <button
                              type="button"
                              className="rfq-icon-btn is-danger"
                              title="Delete Draft RFQ"
                              onClick={() => handleDeleteRfq(rfq)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE RFQ MODAL */}
      <Modal isOpen={createOpen} onClose={() => !creating && setCreateOpen(false)} title="Create New RFQ Package" size="lg">
        <form onSubmit={handleCreateRfq} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="rfq-form-grid">
            {!projectId && (
              <div className="rfq-input-group rfq-form-full">
                <label>Project *</label>
                <select
                  className="rfq-select"
                  value={createForm.projectId}
                  onChange={(e) => setCreateForm((p) => ({ ...p, projectId: e.target.value, drawingIds: [] }))}
                  required
                >
                  <option value="">Select a project...</option>
                  {projectsList.map((p) => (
                    <option key={getId(p)} value={getId(p)}>{p.name || p.code}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="rfq-input-group rfq-form-full">
              <label>RFQ Title *</label>
              <input
                className="rfq-input"
                placeholder="Enter tender or RFQ title"
                value={createForm.title}
                onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </div>

            <div className="rfq-input-group">
              <label>Trade / Category</label>
              <select
                className="rfq-select"
                value={createForm.category}
                onChange={(e) => setCreateForm((p) => ({ ...p, category: e.target.value }))}
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="rfq-input-group">
              <label>Bid Submission Due Date</label>
              <input
                type="date"
                className="rfq-input"
                min={todayInputDate}
                value={createForm.dueDate}
                onChange={(e) => setCreateForm((p) => ({ ...p, dueDate: e.target.value }))}
              />
            </div>

            <div className="rfq-input-group rfq-form-full">
              <label>Scope &amp; Commercial Terms</label>
              <textarea
                className="rfq-textarea"
                rows={3}
                placeholder="GST terms, delivery schedule, warranty, site conditions..."
                value={createForm.description}
                onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            {projectDrawings.length > 0 && (
              <div className="rfq-input-group rfq-form-full">
                <label>Attach Reference Drawings (Snapshot on Publish)</label>
                <div className="rfq-box" style={{ maxHeight: '140px', overflowY: 'auto' }}>
                  {projectDrawings.map((d) => {
                    const did = getId(d);
                    const checked = createForm.drawingIds.includes(did);
                    return (
                      <label key={did} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCreateForm((p) => ({
                              ...p,
                              drawingIds: checked ? p.drawingIds.filter((x) => x !== did) : [...p.drawingIds, did]
                            }))
                          }
                        />
                        <span><strong>{d.drawingNumber || d.code}</strong> · {d.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Creating...' : 'Create Draft RFQ'}</Button>
          </div>
        </form>
      </Modal>

      {/* RFQ INSPECTOR MODAL */}
      <Modal
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title={
          selectedRfq
            ? `${selectedRfq.rfqNumber || selectedRfq.code || 'RFQ'} · ${selectedRfq.title || ''}`
            : 'RFQ Details'
        }
        size="xl"
      >
        {inspectorLoading && !selectedRfq ? (
          <div className="rfq-empty-state">Loading RFQ package...</div>
        ) : !selectedRfq ? (
          <div className="rfq-empty-state">RFQ unavailable.</div>
        ) : (
          <div>
            <div className="rfq-modal-tabs">
              {[
                { id: 'overview', label: 'Overview & Gate', icon: Lock },
                { id: 'items', label: `BOQ Items (${items.length})`, icon: FileSpreadsheet },
                { id: 'invites', label: `Vendor Invites (${invites.length})`, icon: Users },
                { id: 'quotes', label: `Quotes (${quotes.length})`, icon: Receipt },
                { id: 'compare', label: 'Compare & Award', icon: Award },
                { id: 'events', label: `Audit Events (${events.length})`, icon: History }
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`rfq-tab-btn ${inspectorTab === t.id ? 'is-active' : ''}`}
                    onClick={() => setInspectorTab(t.id)}
                  >
                    <Icon size={14} /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & GATE */}
            {inspectorTab === 'overview' && (() => {
              const st = String(selectedRfq.status || 'DRAFT').toUpperCase();
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="rfq-box">
                    <div className="rfq-meta-grid">
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62', textTransform: 'uppercase' }}>Status</div>
                        <div style={{ marginTop: '4px' }}>{renderStatus(st)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62', textTransform: 'uppercase' }}>Category / Trade</div>
                        <div style={{ fontWeight: 600, marginTop: '4px' }}>{selectedRfq.category || '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62', textTransform: 'uppercase' }}>Submission Due</div>
                        <div style={{ fontWeight: 600, marginTop: '4px' }}>{formatDate(selectedRfq.dueDate || selectedRfq.submissionDeadline)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#7B6F62', textTransform: 'uppercase' }}>Drawing Snapshots</div>
                        <div style={{ fontWeight: 600, marginTop: '4px' }}>
                          {Array.isArray(selectedRfq.drawingSnapshots)
                            ? `${selectedRfq.drawingSnapshots.length} snapshot(s)`
                            : (Array.isArray(selectedRfq.drawings) ? `${selectedRfq.drawings.length} linked` : '0')}
                        </div>
                      </div>
                    </div>
                    {selectedRfq.description && (
                      <div style={{ fontSize: '13px', color: '#4A4036', borderTop: '1px solid #EAE3D8', paddingTop: '10px' }}>
                        {selectedRfq.description}
                      </div>
                    )}
                  </div>

                  {/* Lifecycle Gate Actions */}
                  <div className="rfq-box">
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>Tendering Gate Controls</div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {st === 'DRAFT' && (
                        <>
                          <Button size="sm" variant="primary" icon={Unlock} onClick={() => handleOpenRfq(selectedRfq)}>
                            Open / Publish RFQ
                          </Button>
                          <Button size="sm" variant="secondary" icon={Edit} onClick={() => setEditingDraft((v) => !v)}>
                            Edit Draft
                          </Button>
                          <Button size="sm" variant="secondary" icon={Trash2} onClick={() => handleDeleteRfq(selectedRfq)}>
                            Delete Draft
                          </Button>
                        </>
                      )}
                      {st === 'OPEN' && (
                        <>
                          <Button size="sm" variant="primary" icon={Lock} onClick={() => handleCloseRfq(selectedRfq)}>
                            Close Gate &amp; Unseal Bids
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Ban}
                            onClick={() => setGatePrompt({ type: 'cancel', title: 'Cancel RFQ & Notify Vendors' })}
                          >
                            Cancel RFQ
                          </Button>
                        </>
                      )}
                      {st === 'CLOSED' && (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={RotateCcw}
                          onClick={() => setGatePrompt({ type: 'reopen', title: 'Reopen Closed RFQ' })}
                        >
                          Reopen with New Due Date
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" icon={Copy} onClick={() => handleDuplicateRfq(selectedRfq)}>
                        Duplicate into New Draft
                      </Button>
                    </div>
                  </div>

                  {/* Edit Draft Form */}
                  {editingDraft && st === 'DRAFT' && (
                    <form onSubmit={handleSaveDraft} className="rfq-box">
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>Edit Draft RFQ</div>
                      <div className="rfq-form-grid">
                        <div className="rfq-input-group rfq-form-full">
                          <label>Title</label>
                          <input
                            className="rfq-input"
                            value={draftForm.title || ''}
                            onChange={(e) => setDraftForm((p) => ({ ...p, title: e.target.value }))}
                          />
                        </div>
                        <div className="rfq-input-group">
                          <label>Category</label>
                          <input
                            className="rfq-input"
                            value={draftForm.category || ''}
                            onChange={(e) => setDraftForm((p) => ({ ...p, category: e.target.value }))}
                          />
                        </div>
                        <div className="rfq-input-group">
                          <label>Due Date</label>
                          <input
                            type="date"
                            className="rfq-input"
                            min={todayInputDate}
                            value={draftForm.dueDate || ''}
                            onChange={(e) => setDraftForm((p) => ({ ...p, dueDate: e.target.value }))}
                          />
                        </div>
                        <div className="rfq-input-group rfq-form-full">
                          <label>Description</label>
                          <textarea
                            className="rfq-textarea"
                            rows={2}
                            value={draftForm.description || ''}
                            onChange={(e) => setDraftForm((p) => ({ ...p, description: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <Button type="button" size="sm" variant="secondary" onClick={() => setEditingDraft(false)}>Cancel</Button>
                        <Button type="submit" size="sm" variant="primary" disabled={savingDraft}>
                          {savingDraft ? 'Saving...' : 'Save Changes'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })()}

            {/* TAB 2: BOQ LINE ITEMS & CSV IMPORT */}
            {inspectorTab === 'items' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#1E1A17' }}>BOQ Schedule of Quantities</div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Button size="sm" variant="secondary" icon={Download} onClick={downloadSampleBoqCsv}>
                      Sample CSV
                    </Button>
                    <Button size="sm" variant="secondary" icon={Upload} onClick={() => setCsvImportOpen((v) => !v)}>
                      {csvImportOpen ? 'Close CSV Import' : 'Import CSV'}
                    </Button>
                  </div>
                </div>

                {csvImportOpen && (
                  <form onSubmit={handleImportCsv} className="rfq-box">
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>Bulk Import BOQ Items via CSV</div>
                    <input type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} />
                    <textarea
                      className="rfq-textarea"
                      rows={3}
                      placeholder="Or paste raw CSV lines (itemCode,name,description,unit,quantity,estimatedRate)..."
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setCsvImportOpen(false)}>Cancel</Button>
                      <Button type="submit" size="sm" variant="primary" disabled={importingCsv}>
                        {importingCsv ? 'Importing...' : 'Run CSV Import'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Add Line Item Form */}
                <form onSubmit={handleAddItem} className="rfq-box">
                  <div style={{ fontWeight: 700, fontSize: '12.5px' }}>Add BOQ Line Item</div>
                  <div className="rfq-boq-grid">
                    <input
                      className="rfq-input"
                      placeholder="Code"
                      value={newItemForm.itemCode}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, itemCode: e.target.value }))}
                    />
                    <input
                      className="rfq-input"
                      placeholder="Item Name *"
                      value={newItemForm.name}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, name: e.target.value }))}
                    />
                    <input
                      className="rfq-input"
                      placeholder="Specification"
                      value={newItemForm.description}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, description: e.target.value }))}
                    />
                    <select
                      className="rfq-select"
                      value={newItemForm.unit}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, unit: e.target.value }))}
                    >
                      {BOQ_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="rfq-input"
                      placeholder="Qty"
                      value={newItemForm.quantity}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, quantity: e.target.value }))}
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="rfq-input"
                      placeholder="Est. Rate"
                      value={newItemForm.estimatedRate}
                      onChange={(e) => setNewItemForm((p) => ({ ...p, estimatedRate: e.target.value }))}
                    />
                    <Button type="submit" size="sm" variant="primary" icon={Plus} disabled={savingItem}>
                      Add
                    </Button>
                  </div>
                </form>

                {items.length === 0 ? (
                  <div className="rfq-empty-state">No BOQ line items added yet.</div>
                ) : (
                  <div className="rfq-table-card">
                    <div className="rfq-table-scroll">
                      <table className="rfq-table">
                        <thead>
                          <tr>
                            <th>Code</th>
                            <th>Item &amp; Spec</th>
                            <th>Unit</th>
                            <th>Qty</th>
                            <th>Est. Rate</th>
                            <th style={{ textAlign: 'right' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((it) => {
                            const itemId = getId(it);
                            const isEd = editingItemId === itemId;
                            return (
                              <tr key={itemId}>
                                <td>
                                  {isEd ? (
                                    <input
                                      className="rfq-input"
                                      style={{ width: '90px' }}
                                      value={editItemForm.itemCode || ''}
                                      onChange={(e) => setEditItemForm((p) => ({ ...p, itemCode: e.target.value }))}
                                    />
                                  ) : (
                                    <span className="rfq-code-tag">{it.itemCode || it.code || '—'}</span>
                                  )}
                                </td>
                                <td>
                                  {isEd ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                      <input
                                        className="rfq-input"
                                        value={editItemForm.name || ''}
                                        onChange={(e) => setEditItemForm((p) => ({ ...p, name: e.target.value }))}
                                      />
                                      <input
                                        className="rfq-input"
                                        value={editItemForm.description || ''}
                                        onChange={(e) => setEditItemForm((p) => ({ ...p, description: e.target.value }))}
                                      />
                                    </div>
                                  ) : (
                                    <>
                                      <div style={{ fontWeight: 600 }}>{it.name || it.title || it.description}</div>
                                      {it.description && it.name && (
                                        <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{it.description}</div>
                                      )}
                                    </>
                                  )}
                                </td>
                                <td>
                                  {isEd ? (
                                    <input
                                      className="rfq-input"
                                      style={{ width: '75px' }}
                                      value={editItemForm.unit || ''}
                                      onChange={(e) => setEditItemForm((p) => ({ ...p, unit: e.target.value }))}
                                    />
                                  ) : (
                                    it.unit || 'Nos'
                                  )}
                                </td>
                                <td>
                                  {isEd ? (
                                    <input
                                      type="number"
                                      className="rfq-input"
                                      style={{ width: '75px' }}
                                      value={editItemForm.quantity ?? 1}
                                      onChange={(e) => setEditItemForm((p) => ({ ...p, quantity: e.target.value }))}
                                    />
                                  ) : (
                                    it.quantity ?? 1
                                  )}
                                </td>
                                <td>
                                  {isEd ? (
                                    <input
                                      type="number"
                                      className="rfq-input"
                                      style={{ width: '90px' }}
                                      value={editItemForm.estimatedRate ?? ''}
                                      onChange={(e) => setEditItemForm((p) => ({ ...p, estimatedRate: e.target.value }))}
                                    />
                                  ) : (
                                    it.estimatedRate !== undefined ? formatCurrency(it.estimatedRate) : '—'
                                  )}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <div className="rfq-row-actions">
                                    {isEd ? (
                                      <>
                                        <Button size="sm" variant="primary" onClick={() => handleSaveItemEdit(itemId)}>Save</Button>
                                        <Button size="sm" variant="secondary" onClick={() => setEditingItemId('')}>Cancel</Button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          className="rfq-icon-btn"
                                          title="Edit Item"
                                          onClick={() => {
                                            setEditingItemId(itemId);
                                            setEditItemForm({
                                              itemCode: it.itemCode || it.code || '',
                                              name: it.name || it.title || '',
                                              description: it.description || '',
                                              unit: it.unit || 'Nos',
                                              quantity: it.quantity ?? 1,
                                              estimatedRate: it.estimatedRate ?? ''
                                            });
                                          }}
                                        >
                                          <Edit size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="rfq-icon-btn is-danger"
                                          title="Remove Item"
                                          onClick={() => handleDeleteItem(itemId)}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: VENDOR INVITES */}
            {inspectorTab === 'invites' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <form onSubmit={handleInviteVendors} className="rfq-box">
                  <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>
                    Invite ACVC Vendor Partners (Auto-detects PORTAL vs OFFLINE Channel)
                  </div>
                  {partners.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#7B6F62' }}>
                      No ACVC directory partners found yet. Add Vendors/Contractors in Directory first.
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px', maxHeight: '150px', overflowY: 'auto' }}>
                        {partners.map((pt) => {
                          const pid = getId(pt);
                          const selected = selectedPartnerIds.includes(pid);
                          return (
                            <label
                              key={pid}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid #E5DFD5',
                                background: selected ? '#F3EFE8' : '#FFFEFC',
                                cursor: 'pointer',
                                fontSize: '12.5px'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() =>
                                  setSelectedPartnerIds((prev) =>
                                    selected ? prev.filter((x) => x !== pid) : [...prev, pid]
                                  )
                                }
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <strong>{pt.companyName || pt.name}</strong> ({pt.category || pt.kind || 'Vendor'})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button type="submit" size="sm" variant="primary" icon={Users} disabled={inviting || selectedPartnerIds.length === 0}>
                          {inviting ? 'Sending Invites...' : `Invite Selected (${selectedPartnerIds.length})`}
                        </Button>
                      </div>
                    </>
                  )}
                </form>

                {invites.length === 0 ? (
                  <div className="rfq-empty-state">No vendor partners invited to this RFQ yet.</div>
                ) : (
                  <div className="rfq-table-card">
                    <div className="rfq-table-scroll">
                      <table className="rfq-table">
                        <thead>
                          <tr>
                            <th>Vendor / Partner</th>
                            <th>Channel</th>
                            <th>Quote Status</th>
                            <th>Vendor Due Date</th>
                            <th>Extend Deadline</th>
                            <th style={{ textAlign: 'right' }}>Remove</th>
                          </tr>
                        </thead>
                        <tbody>
                          {invites.map((inv) => {
                            const invId = getId(inv);
                            const ch = String(inv.channel || 'OFFLINE').toUpperCase();
                            return (
                              <tr key={invId}>
                                <td style={{ fontWeight: 600 }}>
                                  {inv.partner?.companyName || inv.partner?.name || inv.partnerName || inv.vendorName || 'Vendor'}
                                </td>
                                <td>
                                  <span className={`rfq-channel-pill ${ch === 'PORTAL' ? 'is-portal' : 'is-offline'}`}>
                                    {ch}
                                  </span>
                                </td>
                                <td><Badge variant="neutral">{inv.quoteStatus || inv.status || 'INVITED'}</Badge></td>
                                <td style={{ fontSize: '12px', color: '#6B5F53' }}>
                                  {formatDate(inv.dueDate || selectedRfq.dueDate)}
                                </td>
                                <td>
                                  <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                    <input
                                      type="date"
                                      className="rfq-input"
                                      min={todayInputDate}
                                      style={{ width: '140px', padding: '5px 8px' }}
                                      value={inviteDueEdits[invId] ?? toInputDate(inv.dueDate || selectedRfq.dueDate)}
                                      onChange={(e) => setInviteDueEdits((p) => ({ ...p, [invId]: e.target.value }))}
                                    />
                                    <Button size="sm" variant="secondary" icon={Calendar} onClick={() => handleUpdateInviteDueDate(invId)}>
                                      Set
                                    </Button>
                                  </div>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    type="button"
                                    className="rfq-icon-btn is-danger"
                                    title="Remove Vendor Invitation"
                                    onClick={() => handleRemoveInvite(invId)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: QUOTES (GET / POST /quotes & GET /quotes/{quoteId}) */}
            {inspectorTab === 'quotes' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <strong style={{ fontSize: '13px', color: '#1E1A17' }}>
                    Submitted &amp; Offline Vendor Quotes ({quotes.length})
                  </strong>
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => setOfflineQuoteOpen((v) => !v)}>
                    {offlineQuoteOpen ? 'Close Offline Entry' : 'Enter Offline Quote'}
                  </Button>
                </div>

                {offlineQuoteOpen && (
                  <form onSubmit={handleSubmitOfflineQuote} className="rfq-box">
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>Enter Offline Vendor Quote on Behalf of Partner</div>
                    <div className="rfq-form-grid">
                      <div className="rfq-input-group">
                        <label>Vendor Partner *</label>
                        <select
                          className="rfq-select"
                          value={offlineQuoteForm.partnerId}
                          onChange={(e) => setOfflineQuoteForm((p) => ({ ...p, partnerId: e.target.value }))}
                          required
                        >
                          <option value="">Select Partner...</option>
                          {partners.map((pt) => (
                            <option key={getId(pt)} value={getId(pt)}>{pt.companyName || pt.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="rfq-input-group">
                        <label>Commercial Notes</label>
                        <input
                          className="rfq-input"
                          placeholder="Validity, delivery lead time, GST..."
                          value={offlineQuoteForm.notes}
                          onChange={(e) => setOfflineQuoteForm((p) => ({ ...p, notes: e.target.value }))}
                        />
                      </div>
                    </div>
                    {items.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto' }}>
                        {items.map((it) => {
                          const iid = getId(it);
                          return (
                            <div key={iid} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 130px', gap: '8px', alignItems: 'center' }}>
                              <span style={{ fontSize: '12.5px', fontWeight: 600 }}>{it.name || it.description}</span>
                              <span style={{ fontSize: '12px', color: '#7B6F62' }}>{it.quantity} {it.unit}</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                className="rfq-input"
                                placeholder="Unit Rate (₹)"
                                value={offlineQuoteForm.rates[iid] ?? ''}
                                onChange={(e) =>
                                  setOfflineQuoteForm((p) => ({ ...p, rates: { ...p.rates, [iid]: e.target.value } }))
                                }
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setOfflineQuoteOpen(false)}>Cancel</Button>
                      <Button type="submit" size="sm" variant="primary" disabled={submittingQuote}>
                        {submittingQuote ? 'Saving...' : 'Submit Offline Quote'}
                      </Button>
                    </div>
                  </form>
                )}

                {quotes.length === 0 ? (
                  <div className="rfq-empty-state">No vendor quotes submitted yet.</div>
                ) : (
                  <div className="rfq-table-card">
                    <div className="rfq-table-scroll">
                      <table className="rfq-table">
                        <thead>
                          <tr>
                            <th>Vendor Partner</th>
                            <th>Channel</th>
                            <th>Total Bid</th>
                            <th>Rank</th>
                            <th>Status</th>
                            <th style={{ textAlign: 'right' }}>Detail</th>
                          </tr>
                        </thead>
                        <tbody>
                          {quotes.map((q) => {
                            const qid = getId(q);
                            const masked = q.isMasked || q.sealed;
                            const totalAmt = q.totalAmountPaise !== undefined
                              ? formatCurrency(Math.round(Number(q.totalAmountPaise) / 100))
                              : (q.totalAmount !== undefined ? formatCurrency(q.totalAmount) : 'Sealed');
                            return (
                              <tr key={qid}>
                                <td style={{ fontWeight: 600 }}>{q.partner?.companyName || q.partner?.name || q.partnerName || 'Vendor'}</td>
                                <td><Badge variant="neutral">{q.channel || 'PORTAL'}</Badge></td>
                                <td><strong>{masked ? 'Sealed until Closed' : totalAmt}</strong></td>
                                <td>{q.rank ? <Badge variant={q.rank === 'L1' ? 'success' : 'neutral'}>{q.rank}</Badge> : '—'}</td>
                                <td><Badge variant="neutral">{q.status || 'SUBMITTED'}</Badge></td>
                                <td style={{ textAlign: 'right' }}>
                                  <Button size="sm" variant="secondary" icon={Eye} onClick={() => handleInspectQuote(q)}>Inspect</Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeQuoteDetail && (
                  <div className="rfq-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>Quote Detail — {activeQuoteDetail.partner?.name || activeQuoteDetail.partnerName || 'Vendor'}</strong>
                      <button type="button" className="rfq-chip" onClick={() => setActiveQuoteDetail(null)}>Close</button>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#4A4036' }}>
                      Notes: {activeQuoteDetail.notes || 'None'} · Items: {(activeQuoteDetail.items || activeQuoteDetail.lines || []).length}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: COMPARE & AWARD */}
            {inspectorTab === 'compare' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BarChart2 size={15} /> Side-by-Side L1/L2 Comparison &amp; Award
                  </strong>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Button size="sm" variant="secondary" icon={Download} onClick={handleExportComparison}>Export Matrix CSV</Button>
                    <Button size="sm" variant="secondary" icon={Share2} onClick={handleGenerateShareSummary}>WhatsApp / Email Snippet</Button>
                  </div>
                </div>

                {shareSnippet && (
                  <div className="rfq-box">
                    <div style={{ fontWeight: 700, fontSize: '12px', color: '#18794E' }}>Shareable L1/L2 Summary (Copied to clipboard)</div>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '12.5px', fontFamily: 'inherit', color: '#1E1A17' }}>{shareSnippet}</pre>
                  </div>
                )}

                {comparison?.vendors?.length > 0 || comparison?.rankings?.length > 0 ? (
                  <div className="rfq-box">
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      {(comparison.rankings || comparison.vendors || []).map((v, i) => (
                        <div key={v.quoteId || v.partnerId || i} style={{ flex: '1 1 180px', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '8px', padding: '10px 12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Badge variant={i === 0 ? 'success' : 'neutral'}>{v.rank || `L${i + 1}`}</Badge>
                            {v.savingsPercent !== undefined && <span style={{ fontSize: '11.5px', color: '#18794E', fontWeight: 700 }}>Save {v.savingsPercent}%</span>}
                          </div>
                          <div style={{ fontWeight: 700, marginTop: '6px' }}>{v.partnerName || v.name || 'Vendor'}</div>
                          <div style={{ fontSize: '13px', color: '#6B5F53', marginTop: '2px' }}>
                            {v.totalAmountPaise !== undefined ? formatCurrency(Math.round(Number(v.totalAmountPaise) / 100)) : formatCurrency(v.totalAmount || 0)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rfq-empty-state" style={{ padding: '20px' }}>
                    Comparison matrix unlocks once RFQ gate is CLOSED and quotes are unsealed.
                  </div>
                )}

                {/* Finalize WHOLE or SPLIT Award -> Generates Work Orders */}
                <div className="rfq-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <strong style={{ fontSize: '13px' }}>Finalize Contract Award (Auto-Generates Work Order)</strong>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className={`rfq-chip ${awardMode === 'WHOLE' ? 'is-active' : ''}`} onClick={() => setAwardMode('WHOLE')}>Whole RFQ</button>
                      <button type="button" className={`rfq-chip ${awardMode === 'SPLIT' ? 'is-active' : ''}`} onClick={() => setAwardMode('SPLIT')}>Split by Line Item</button>
                    </div>
                  </div>

                  {quotes.length === 0 ? (
                    <div style={{ fontSize: '12.5px', color: '#7B6F62' }}>At least one vendor quote is needed before awarding.</div>
                  ) : awardMode === 'WHOLE' ? (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        className="rfq-select"
                        style={{ flex: 1, minWidth: '220px' }}
                        value={awardQuoteId}
                        onChange={(e) => setAwardQuoteId(e.target.value)}
                      >
                        {quotes.map((q) => (
                          <option key={getId(q)} value={getId(q)}>
                            {q.partner?.companyName || q.partner?.name || q.partnerName || 'Vendor'} — {q.totalAmountPaise !== undefined ? formatCurrency(Math.round(Number(q.totalAmountPaise) / 100)) : 'Submitted'}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" variant="primary" icon={Award} onClick={handleAwardRfq} disabled={awarding || !awardQuoteId}>
                        {awarding ? 'Awarding...' : 'Award Whole Package'}
                      </Button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {items.map((it) => {
                        const iid = getId(it);
                        return (
                          <div key={iid} style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: '8px', alignItems: 'center' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 600 }}>{it.name || it.description}</span>
                            <select
                              className="rfq-select"
                              value={splitSelections[iid] || ''}
                              onChange={(e) => setSplitSelections((p) => ({ ...p, [iid]: e.target.value }))}
                            >
                              <option value="">Select winning vendor...</option>
                              {quotes.map((q) => (
                                <option key={getId(q)} value={getId(q)}>
                                  {q.partner?.companyName || q.partner?.name || q.partnerName || 'Vendor'}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button size="sm" variant="primary" icon={Award} onClick={handleAwardRfq} disabled={awarding}>
                          {awarding ? 'Awarding...' : 'Finalize Split Award'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: PROCUREMENT AUDIT EVENTS */}
            {inspectorTab === 'events' && (
              events.length === 0 ? (
                <div className="rfq-empty-state">No procurement audit events recorded yet.</div>
              ) : (
                <div className="rfq-timeline">
                  {events.map((ev, idx) => (
                    <div key={getId(ev) || idx} className="rfq-timeline-event">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>{String(ev.eventType || ev.type || ev.action || 'RFQ_EVENT').replace(/_/g, ' ')}</strong>
                        <span style={{ fontSize: '12px', color: '#7B6F62' }}>{formatDate(ev.createdAt || ev.timestamp)}</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#4A4036', marginTop: '4px' }}>
                        Actor: {getActorName(ev.actor || ev.user || ev.performedBy)}
                      </div>
                      {(ev.message || ev.note || ev.reason) && (
                        <div style={{ fontSize: '12px', color: '#6B5F53', marginTop: '4px' }}>
                          {ev.message || ev.note || ev.reason}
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

      {/* REOPEN / CANCEL MODAL */}
      <Modal
        isOpen={Boolean(gatePrompt)}
        onClose={() => !submittingGate && setGatePrompt(null)}
        title={gatePrompt?.title || 'Update RFQ Gate'}
        size="sm"
      >
        <form onSubmit={handleSubmitGatePrompt} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {gatePrompt?.type === 'reopen' && (
            <div className="rfq-input-group">
              <label>New Submission Due Date *</label>
              <input
                type="date"
                className="rfq-input"
                min={todayInputDate}
                value={gateDueDate}
                onChange={(e) => setGateDueDate(e.target.value)}
                required
              />
            </div>
          )}
          <div className="rfq-input-group">
            <label>{gatePrompt?.type === 'cancel' ? 'Cancellation Reason *' : 'Notes'}</label>
            <textarea
              className="rfq-textarea"
              rows={3}
              required={gatePrompt?.type === 'cancel'}
              placeholder="Enter reason for audit log and vendor notification..."
              value={gateReason}
              onChange={(e) => setGateReason(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setGatePrompt(null)} disabled={submittingGate}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submittingGate}>
              {submittingGate ? 'Processing...' : 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* VENDOR PORTAL CONNECT CODES & LINKS MODAL */}
      <Modal
        isOpen={vendorCodesOpen}
        onClose={() => setVendorCodesOpen(false)}
        title="Vendor Portal Connect Codes & Links"
        size="md"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="rfq-select"
              style={{ flex: 1, minWidth: '220px' }}
              value={vendorCodePartnerId}
              onChange={(e) => {
                setVendorCodePartnerId(e.target.value);
                loadVendorCodes(e.target.value);
              }}
            >
              <option value="">Select ACVC Partner...</option>
              {partners.map((p) => (
                <option key={getId(p)} value={getId(p)}>
                  {p.name || p.companyName} {p.trade ? `(${p.trade})` : ''}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="primary"
              icon={Plus}
              disabled={!vendorCodePartnerId || generatingVendorCode}
              onClick={handleGenerateVendorCode}
            >
              {generatingVendorCode ? 'Generating...' : 'Generate Code'}
            </Button>
          </div>

          {vendorCodesLoading ? (
            <div style={{ fontSize: '12.5px', color: '#7B6F62', padding: '12px 0' }}>Loading partner codes...</div>
          ) : vendorCodesList.length === 0 ? (
            <div style={{ fontSize: '12.5px', color: '#7B6F62', padding: '12px 0' }}>
              No connect codes issued for this partner yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
              {vendorCodesList.map((c) => {
                const cid = getId(c);
                const codeStr = c.code || c.connectCode || '';
                const linkId = c.linkId || c.vendorLinkId || c.link?._id || c.link?.id;
                const statusStr = String(c.status || (c.usedAt ? 'CLAIMED' : 'ACTIVE')).toUpperCase();
                return (
                  <div
                    key={cid}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #E5DFD5',
                      background: '#FAF8F5'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', letterSpacing: '0.06em', color: '#1E1A17' }}>
                        {codeStr || cid}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#6B5F53' }}>
                        Status: <strong>{statusStr}</strong>
                        {c.expiresAt ? ` · Expires ${formatDate(c.expiresAt)}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {codeStr && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            navigator.clipboard?.writeText(codeStr).catch(() => {});
                            showToast(`Copied code ${codeStr}`);
                          }}
                        >
                          Copy
                        </Button>
                      )}
                      {statusStr === 'ACTIVE' && !c.usedAt && (
                        <Button type="button" size="sm" variant="danger" onClick={() => handleRevokeVendorCode(cid)}>
                          Revoke Code
                        </Button>
                      )}
                      {linkId && statusStr !== 'REVOKED' && (
                        <Button type="button" size="sm" variant="danger" onClick={() => handleRevokeVendorLink(linkId)}>
                          Revoke Link
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
        </>
      )}
    </div>
  );
}

export default ProcurementWorkbench;
