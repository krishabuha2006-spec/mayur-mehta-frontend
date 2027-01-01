import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Users,
  Building2,
  Briefcase,
  UserCheck,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  Share2,
  Download,
  Upload,
  ShieldAlert,
  Edit2,
  Trash2,
  LayoutGrid,
  Table as TableIcon,
  RotateCw,
  Copy,
  Check,
  FileSpreadsheet,
  Link,
  Unlink,
  Send,
  Globe,
  AlertTriangle,
  FolderKanban,
  X,
  Tag,
  User,
  Calendar,
  FileText,
  MessageCircle,
  Layers,
  Filter,
  MoreVertical,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Button } from '../../components/common/Button/Button';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { Select } from '../../components/common/Select/Select';
import { directoryService } from '../../services/directoryService';
import { rfqService } from '../../services/rfqService';
import { masterService } from '../../services/masterService';
import { projectService } from '../../services/projectService';
import { teamService } from '../../services/teamService';
import { extractErrorMessage } from '../../utils/errorHandler';
import {
  extractPhoneDigits10,
  sanitizePhoneInput,
  formatPhoneE164India,
  validatePhone,
  validateEmail,
  validateGSTIN,
  validatePincode,
  validateUrl,
  normalizeUrl
} from '../../utils/validators';
import { downloadExcelWorkbook } from '../../utils/csvExport';
import { useConfirm } from '../../context/ConfirmationContext';
import { useAuth } from '../../hooks/useAuth';
import './DirectoryPage.css';

export function DirectoryPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');

  // Active Tab: 'clients' | 'partners' | 'employees' | 'projects'
  const [activeTab, setActiveTab] = useState(
    urlTab === 'partners' || urlTab === 'acvc' ? 'partners' : 'partners'
  );

  // View Mode: 'grid' | 'table'
  const [viewMode, setViewMode] = useState('table');

  useEffect(() => {
    if (urlTab === 'clients' || urlTab === 'partners' || urlTab === 'employees' || urlTab === 'projects') {
      setActiveTab(urlTab);
    } else if (urlTab === 'acvc') {
      setActiveTab('partners');
    }

    if (searchParams.get('action') === 'create') {
      if (urlTab === 'clients') {
        handleOpenCreateClient();
      } else {
        setActiveTab('partners');
        handleOpenCreatePartner();
      }
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [urlTab, searchParams, setSearchParams]);

  // Loading States
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [subFilter, setSubFilter] = useState('ALL');

  // Data Collections
  const [summary, setSummary] = useState({
    totalClients: 0,
    totalPartners: 0,
    totalEmployees: 0,
    activeClients: 0,
    activePartners: 0,
    activeEmployees: 0
  });

  const [clients, setClients] = useState([]);
  const [partners, setPartners] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Client Directory Pagination
  const [clientPage, setClientPage] = useState(1);
  const CLIENTS_PER_PAGE = 12;
  const totalClientPages = Math.max(1, Math.ceil(clients.length / CLIENTS_PER_PAGE));
  const safeClientPage = Math.min(clientPage, totalClientPages);
  const displayedClients = useMemo(() => {
    const start = (safeClientPage - 1) * CLIENTS_PER_PAGE;
    return clients.slice(start, start + CLIENTS_PER_PAGE);
  }, [clients, safeClientPage]);

  // Partner Directory Pagination (20 per page matching ACVC Directory layout)
  const [partnerPage, setPartnerPage] = useState(1);
  const PARTNERS_PER_PAGE = 20;
  const totalPartnerPages = Math.max(1, Math.ceil(partners.length / PARTNERS_PER_PAGE));
  const safePartnerPage = Math.min(partnerPage, totalPartnerPages);
  const displayedPartners = useMemo(() => {
    const start = (safePartnerPage - 1) * PARTNERS_PER_PAGE;
    return partners.slice(start, start + PARTNERS_PER_PAGE);
  }, [partners, safePartnerPage]);

  // ACVC Filter Drawer, Overflow Menu & Row Selection / Action Menu
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState(null);
  const [selectedPartnerIds, setSelectedPartnerIds] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectPartners, setProjectPartners] = useState([]);
  const [projectDetails, setProjectDetails] = useState(null);

  // Master Items Lookups
  const [acvcCategories, setAcvcCategories] = useState([]);
  const [trades, setTrades] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);

  // In-App Notification / Toast
  const [notice, setNotice] = useState(null);

  const showNotice = (message, type = 'info') => {
    setNotice({ message, type });
    setTimeout(() => setNotice(null), 5000);
  };

  // Modals Visibility
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [anonymiseModalOpen, setAnonymiseModalOpen] = useState(false);
  const [userLinkModalOpen, setUserLinkModalOpen] = useState(false);
  const [selectedPartnerDetail, setSelectedPartnerDetail] = useState(null);
  const [partnerDetailTab, setPartnerDetailTab] = useState('basic');
  const [vendorPortalCodes, setVendorPortalCodes] = useState([]);
  const [latestVendorCode, setLatestVendorCode] = useState(null);
  const [vendorPortalLinks, setVendorPortalLinks] = useState([]);
  const [vendorPortalLoading, setVendorPortalLoading] = useState(false);
  const [partnerWorkOrders, setPartnerWorkOrders] = useState([]);

  // Project partner inline role/note edit & Client portal links (M2.6)
  const [editingProjPartnerId, setEditingProjPartnerId] = useState(null);
  const [projPartnerEditForm, setProjPartnerEditForm] = useState({ role: '', note: '' });
  const [portalModalClient, setPortalModalClient] = useState(null);
  const [portalLinks, setPortalLinks] = useState([]);
  const [portalLinksLoading, setPortalLinksLoading] = useState(false);
  const [linkExpiryEdits, setLinkExpiryEdits] = useState({});
  const [connectCodeInput, setConnectCodeInput] = useState('');
  const [connectCodePreview, setConnectCodePreview] = useState(null);
  const [portalActionLoading, setPortalActionLoading] = useState(false);

  const loadVendorPortalData = useCallback(async (partnerId) => {
    if (!partnerId) return;
    setVendorPortalLoading(true);
    try {
      const [codesRes, woRes] = await Promise.allSettled([
        rfqService.getVendorConnectCodes(partnerId),
        rfqService.getWorkOrders({ partnerId, limit: 50 })
      ]);
      if (codesRes.status === 'fulfilled') {
        const raw = codesRes.value?.raw || codesRes.value;
        setVendorPortalCodes(codesRes.value?.items || raw?.codes || []);
        setVendorPortalLinks(Array.isArray(raw?.links) ? raw.links : (Array.isArray(raw?.activeLinks) ? raw.activeLinks : []));
      }
      if (woRes.status === 'fulfilled') {
        setPartnerWorkOrders(woRes.value?.items || []);
      }
    } catch {
      setVendorPortalCodes([]);
    } finally {
      setVendorPortalLoading(false);
    }
  }, []);

  useEffect(() => {
    const pid = selectedPartnerDetail?._id || selectedPartnerDetail?.id;
    setLatestVendorCode(null);
    if (pid) {
      loadVendorPortalData(pid);
    } else {
      setVendorPortalCodes([]);
      setVendorPortalLinks([]);
      setPartnerWorkOrders([]);
    }
  }, [selectedPartnerDetail, loadVendorPortalData]);

  const handleGenerateVendorCode = async () => {
    const pid = selectedPartnerDetail?._id || selectedPartnerDetail?.id;
    if (!pid) return;
    setVendorPortalLoading(true);
    try {
      const created = await rfqService.generateVendorConnectCode(pid, {});
      const codeStr = created?.code || created?.rawCode || created?.connectCode || '';
      if (codeStr) {
        setLatestVendorCode({
          id: created?.id || created?._id || '',
          code: codeStr,
          expiresAt: created?.expiresAt || null
        });
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(codeStr).catch(() => { });
        }
      }
      showNotice(codeStr ? `Generated Vendor Connect Code ${codeStr} (copied).` : 'Vendor Connect Code generated.', 'success');
      await loadVendorPortalData(pid);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to generate Vendor Connect Code'), 'error');
    } finally {
      setVendorPortalLoading(false);
    }
  };

  const handleRevokeVendorCode = async (codeId) => {
    const pid = selectedPartnerDetail?._id || selectedPartnerDetail?.id;
    if (!pid || !codeId) return;
    try {
      await rfqService.revokeVendorConnectCode(pid, codeId);
      showNotice('Unused connect code revoked.', 'info');
      await loadVendorPortalData(pid);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to revoke connect code'), 'error');
    }
  };

  const handleRevokeVendorLink = async (linkId) => {
    const pid = selectedPartnerDetail?._id || selectedPartnerDetail?.id;
    if (!linkId) return;
    try {
      await rfqService.revokeVendorLink(linkId, { reason: 'Revoked by firm admin' });
      showNotice('Vendor portal access link revoked.', 'info');
      if (pid) await loadVendorPortalData(pid);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to revoke VendorLink'), 'error');
    }
  };

  // Active item in modal
  const [editingItem, setEditingItem] = useState(null);

  // Fast typeahead lookup autocomplete (GET /api/v1/directory/lookup)
  const [lookupResults, setLookupResults] = useState([]);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [showLookupDropdown, setShowLookupDropdown] = useState(false);
  const [activeShareTarget, setActiveShareTarget] = useState(null);
  const [copiedText, setCopiedText] = useState(false);
  const [shareResult, setShareResult] = useState(null);
  const [linkSuggestions, setLinkSuggestions] = useState([]);
  const [selectedUserIdToLink, setSelectedUserIdToLink] = useState('');

  // CSV Import State
  const [importFile, setImportFile] = useState(null);
  const [importDryRun, setImportDryRun] = useState(true);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);

  // Form validation errors per modal
  const [clientErrors, setClientErrors] = useState({});
  const [partnerErrors, setPartnerErrors] = useState({});
  const [employeeErrors, setEmployeeErrors] = useState({});

  const clearModalError = (setter, field) => {
    setter((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));
  };

  // Client Form State
  const [clientForm, setClientForm] = useState({
    type: 'INDIVIDUAL',
    name: '',
    phone: '',
    isWhatsApp: true,
    email: '',
    addressLine1: '',
    city: '',
    state: '',
    pincode: '',
    mapLink: '',
    relationshipManagerId: '',
    gstNumber: '',
    notes: '',
    tags: ''
  });

  // Partner Form State
  const [partnerForm, setPartnerForm] = useState({
    name: '',
    acvcCategoryId: '',
    tradeIds: [],
    phone: '',
    isWhatsApp: true,
    email: '',
    website: '',
    city: '',
    addressLine1: '',
    mapLink: '',
    gstNumber: '',
    notes: '',
    tags: ''
  });

  // Employee Form State
  const [employeeForm, setEmployeeForm] = useState({
    name: '',
    employmentType: 'FULL_TIME',
    designationId: '',
    phone: '',
    workEmail: '',
    city: '',
    reportsToEmployeeId: '',
    dateOfJoining: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
    notes: ''
  });

  // Project Associate Partner Form
  const [assocPartnerForm, setAssocPartnerForm] = useState({
    partnerId: '',
    role: '',
    note: ''
  });

  // =========================================================================
  // 1. DATA FETCHING
  // =========================================================================

  const fetchSummary = async () => {
    try {
      const data = await directoryService.getSummary();
      if (data) setSummary(data);
    } catch (err) {
      console.warn('GET /directory/summary notice:', err?.message);
    }
  };

  const fetchClients = useCallback(async () => {
    try {
      const params = { limit: 100 };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (subFilter !== 'ALL') params.type = subFilter;

      const items = await directoryService.getClients(params);
      setClients(Array.isArray(items) ? items : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to fetch clients', 'error');
    }
  }, [searchTerm, statusFilter, subFilter]);

  const fetchPartners = useCallback(async () => {
    try {
      const params = { limit: 100 };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (subFilter !== 'ALL') params.acvcCategoryId = subFilter;

      const items = await directoryService.getPartners(params);
      setPartners(Array.isArray(items) ? items : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to fetch ACVC partners', 'error');
    }
  }, [searchTerm, statusFilter, subFilter]);

  const fetchEmployees = useCallback(async () => {
    try {
      const params = { limit: 100 };
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (subFilter !== 'ALL') params.employmentType = subFilter;

      const items = await directoryService.getEmployees(params);
      setEmployees(Array.isArray(items) ? items : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to fetch employees', 'error');
    }
  }, [searchTerm, statusFilter, subFilter]);

  // Fast Typeahead Autocomplete (GET /api/v1/directory/lookup)
  useEffect(() => {
    if (!searchTerm || searchTerm.trim().length < 2) {
      setLookupResults([]);
      setShowLookupDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setIsLookingUp(true);
        const res = await directoryService.lookup(searchTerm.trim());
        setLookupResults(Array.isArray(res) ? res : []);
        setShowLookupDropdown(true);
      } catch (e) {
        console.warn('Typeahead lookup notice:', e);
      } finally {
        setIsLookingUp(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchProjects = async () => {
    try {
      const res = await projectService.getProjects({ limit: 100 });
      const items = Array.isArray(res) ? res : (res?.projects || res?.data || []);
      setProjectsList(items);
      if (items.length > 0 && !selectedProjectId) {
        setSelectedProjectId(items[0]._id || items[0].id);
      }
    } catch (err) {
      console.warn('GET /projects notice:', err?.message);
    }
  };

  const fetchProjectDetailsAndPartners = async (projId) => {
    if (!projId) return;
    try {
      const [projRes, partnersRes] = await Promise.allSettled([
        projectService.getProjectById(projId),
        directoryService.getProjectPartners(projId)
      ]);

      if (projRes.status === 'fulfilled') {
        setProjectDetails(projRes.value);
      }
      if (partnersRes.status === 'fulfilled') {
        setProjectPartners(Array.isArray(partnersRes.value) ? partnersRes.value : []);
      }
    } catch (err) {
      console.warn('Project partners fetch notice:', err?.message);
    }
  };

  const fetchMasterLookups = async () => {
    try {
      const [catRes, tradeRes, desigRes, teamRes] = await Promise.allSettled([
        masterService.getItemsByType('ACVC_CATEGORY'),
        masterService.getItemsByType('TRADE'),
        masterService.getItemsByType('DESIGNATION'),
        teamService.getUsers({ limit: 100 })
      ]);

      if (catRes.status === 'fulfilled') {
        setAcvcCategories(Array.isArray(catRes.value) ? catRes.value : (catRes.value?.items || []));
      }
      if (tradeRes.status === 'fulfilled') {
        setTrades(Array.isArray(tradeRes.value) ? tradeRes.value : (tradeRes.value?.items || []));
      }
      if (desigRes.status === 'fulfilled') {
        setDesignations(Array.isArray(desigRes.value) ? desigRes.value : (desigRes.value?.items || []));
      }
      if (teamRes.status === 'fulfilled') {
        const rawUsers = teamRes.value;
        const usersList = Array.isArray(rawUsers) ? rawUsers : (rawUsers?.users || rawUsers?.data || []);
        setTeamMembers(usersList);
      }
    } catch (err) {
      console.warn('Master lookups fetch notice:', err?.message);
    }
  };

  // Initial Load
  useEffect(() => {
    fetchSummary();
    fetchMasterLookups();
    fetchProjects();
  }, []);

  // Tab & Filter Reactive Fetch
  useEffect(() => {
    setLoading(true);
    if (activeTab === 'clients') {
      fetchClients().finally(() => setLoading(false));
    } else if (activeTab === 'partners') {
      fetchPartners().finally(() => setLoading(false));
    } else if (activeTab === 'employees') {
      fetchEmployees().finally(() => setLoading(false));
    } else if (activeTab === 'projects') {
      if (selectedProjectId) {
        fetchProjectDetailsAndPartners(selectedProjectId).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    }
  }, [activeTab, fetchClients, fetchPartners, fetchEmployees, selectedProjectId]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    await Promise.allSettled([
      fetchSummary(),
      activeTab === 'clients' ? fetchClients() : null,
      activeTab === 'partners' ? fetchPartners() : null,
      activeTab === 'employees' ? fetchEmployees() : null,
      activeTab === 'projects' && selectedProjectId ? fetchProjectDetailsAndPartners(selectedProjectId) : null
    ]);
    setRefreshing(false);
  };

  // =========================================================================
  // 2. CLIENT ACTIONS
  // =========================================================================

  const handleOpenCreateClient = () => {
    setEditingItem(null);
    setClientErrors({});
    setClientForm({
      type: 'INDIVIDUAL',
      name: '',
      phone: '',
      isWhatsApp: true,
      email: '',
      addressLine1: '',
      city: '',
      state: '',
      pincode: '',
      mapLink: '',
      relationshipManagerId: '',
      gstNumber: '',
      notes: '',
      tags: ''
    });
    setClientModalOpen(true);
  };

  const handleOpenEditClient = async (client) => {
    const clientId = client._id || client.id;
    setEditingItem(client);
    setClientErrors({});
    setClientForm({
      type: client.type || 'INDIVIDUAL',
      name: client.name || '',
      phone: extractPhoneDigits10(client.phones?.[0]?.number || ''),
      isWhatsApp: client.phones?.[0]?.isWhatsApp ?? true,
      email: client.emails?.[0]?.address || '',
      addressLine1: client.address?.line1 || '',
      city: client.address?.city || '',
      state: client.address?.state || '',
      pincode: client.address?.pincode || '',
      mapLink: client.mapLink || '',
      relationshipManagerId: client.relationshipManagerId || '',
      gstNumber: client.gstNumber || '',
      notes: client.notes || '',
      tags: Array.isArray(client.tags) ? client.tags.join(', ') : ''
    });
    setClientModalOpen(true);

    try {
      const fresh = await directoryService.getClient(clientId);
      if (fresh) {
        setEditingItem(fresh);
        setClientForm({
          type: fresh.type || 'INDIVIDUAL',
          name: fresh.name || '',
          phone: extractPhoneDigits10(fresh.phones?.[0]?.number || ''),
          isWhatsApp: fresh.phones?.[0]?.isWhatsApp ?? true,
          email: fresh.emails?.[0]?.address || '',
          addressLine1: fresh.address?.line1 || '',
          city: fresh.address?.city || '',
          state: fresh.address?.state || '',
          pincode: fresh.address?.pincode || '',
          mapLink: fresh.mapLink || '',
          relationshipManagerId: fresh.relationshipManagerId || '',
          gstNumber: fresh.gstNumber || '',
          notes: fresh.notes || '',
          tags: Array.isArray(fresh.tags) ? fresh.tags.join(', ') : ''
        });
      }
    } catch (err) {
      console.warn('Failed to fetch fresh client details by ID:', err);
    }
  };

  const handleSubmitClient = async (e) => {
    e.preventDefault();
    const errs = {};
    const trimmedName = clientForm.name.trim();
    if (!trimmedName) {
      errs.name = 'Client full name is required';
    } else if (trimmedName.length < 2) {
      errs.name = 'Client name must be at least 2 characters';
    }

    const phoneErr = validatePhone(clientForm.phone, { required: true, label: 'Primary phone' });
    if (phoneErr) errs.phone = phoneErr;

    const emailErr = validateEmail(clientForm.email, { label: 'Primary email' });
    if (emailErr) errs.email = emailErr;

    const pinErr = validatePincode(clientForm.pincode);
    if (pinErr) errs.pincode = pinErr;

    const mapErr = validateUrl(clientForm.mapLink, { label: 'Google Maps URL' });
    if (mapErr) errs.mapLink = mapErr;

    const gstErr = validateGSTIN(clientForm.gstNumber);
    if (gstErr) errs.gstNumber = gstErr;

    if (Object.keys(errs).length > 0) {
      setClientErrors(errs);
      showNotice(Object.values(errs)[0], 'error');
      return;
    }
    setClientErrors({});

    const formattedPhone = formatPhoneE164India(clientForm.phone);
    if (!editingItem) {
      try {
        const dupRes = await directoryService.checkDuplicates({
          kind: 'CLIENT',
          phone: formattedPhone || undefined,
          email: clientForm.email.trim() ? clientForm.email.trim().toLowerCase() : undefined
        });
        const dupList = Array.isArray(dupRes) ? dupRes : (dupRes?.duplicates || dupRes?.matches || []);
        if (dupList.length > 0) {
          const proceed = await confirm({
            title: 'Possible Duplicate Client Found',
            message: `A client with matching phone/email already exists (${dupList[0]?.name || 'Existing Record'}). Create anyway?`,
            confirmText: 'Create Anyway',
            variant: 'warning'
          });
          if (!proceed) return;
        }
      } catch {
        // Non-blocking duplicate check
      }
    }
    const payload = {
      type: clientForm.type,
      name: trimmedName,
      phones: formattedPhone ? [{
        number: formattedPhone,
        label: 'MOBILE',
        isWhatsApp: Boolean(clientForm.isWhatsApp)
      }] : [],
      emails: clientForm.email.trim() ? [{
        address: clientForm.email.trim().toLowerCase(),
        label: 'WORK'
      }] : [],
      address: {
        line1: clientForm.addressLine1.trim(),
        city: clientForm.city.trim(),
        state: clientForm.state.trim(),
        pincode: clientForm.pincode.trim(),
        country: 'India'
      },
      mapLink: normalizeUrl(clientForm.mapLink),
      relationshipManagerId: clientForm.relationshipManagerId || undefined,
      gstNumber: clientForm.gstNumber.trim() ? clientForm.gstNumber.trim().toUpperCase() : undefined,
      notes: clientForm.notes.trim() || undefined,
      tags: clientForm.tags ? clientForm.tags.split(',').map((t) => t.trim()).filter(Boolean) : []
    };

    try {
      if (editingItem) {
        await directoryService.updateClient(editingItem._id || editingItem.id, payload);
        showNotice(`Client "${payload.name}" updated successfully.`, 'success');
      } else {
        await directoryService.createClient(payload);
        showNotice(`Client "${payload.name}" created successfully.`, 'success');
      }
      setClientModalOpen(false);
      fetchClients();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to save client', 'error');
    }
  };

  const handleToggleClientStatus = async (client) => {
    const newStatus = client.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await directoryService.updateClientStatus(client._id || client.id, newStatus);
      showNotice(`Client status set to ${newStatus}.`, 'success');
      fetchClients();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to update status', 'error');
    }
  };

  const handleDeleteClient = async (client) => {
    const ok = await confirm({
      title: 'Delete Client?',
      message: `Are you sure you want to delete client "${client.name}"? This action cannot be undone.`,
      confirmText: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.deleteClient(client._id || client.id);
      showNotice(`Client "${client.name}" deleted.`, 'success');
      fetchClients();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to delete client', 'error');
    }
  };

  // =========================================================================
  // 3. ACVC PARTNER ACTIONS
  // =========================================================================

  const handleOpenCreatePartner = () => {
    setEditingItem(null);
    setPartnerErrors({});
    setPartnerForm({
      name: '',
      acvcCategoryId: acvcCategories[0]?._id || acvcCategories[0]?.id || '',
      tradeIds: [],
      phone: '',
      isWhatsApp: true,
      email: '',
      website: '',
      city: '',
      addressLine1: '',
      mapLink: '',
      gstNumber: '',
      notes: '',
      tags: ''
    });
    setPartnerModalOpen(true);
  };

  const handleOpenEditPartner = (partner) => {
    setEditingItem(partner);
    setPartnerErrors({});
    setPartnerForm({
      name: partner.name || '',
      acvcCategoryId: partner.acvcCategoryId?._id || partner.acvcCategoryId || '',
      tradeIds: Array.isArray(partner.tradeIds)
        ? partner.tradeIds.map((t) => (typeof t === 'object' ? t._id || t.id : t))
        : [],
      phone: extractPhoneDigits10(partner.phones?.[0]?.number || ''),
      isWhatsApp: partner.phones?.[0]?.isWhatsApp ?? true,
      email: partner.emails?.[0]?.address || '',
      website: partner.website || '',
      city: partner.address?.city || '',
      addressLine1: partner.address?.line1 || '',
      mapLink: partner.mapLink || '',
      gstNumber: partner.gstNumber || '',
      notes: partner.notes || '',
      tags: Array.isArray(partner.tags) ? partner.tags.join(', ') : ''
    });
    setPartnerModalOpen(true);
  };

  const handleSubmitPartner = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!partnerForm.acvcCategoryId) {
      errs.acvcCategoryId = 'Please select an ACVC category';
    }
    const trimmedName = partnerForm.name.trim();
    if (!trimmedName) {
      errs.name = 'Company / Partner name is required';
    } else if (trimmedName.length < 2) {
      errs.name = 'Partner name must be at least 2 characters';
    }

    const phoneErr = validatePhone(partnerForm.phone, { required: true, label: 'Primary phone' });
    if (phoneErr) errs.phone = phoneErr;

    const emailErr = validateEmail(partnerForm.email, { label: 'Official email' });
    if (emailErr) errs.email = emailErr;

    const webErr = validateUrl(partnerForm.website, { label: 'Website' });
    if (webErr) errs.website = webErr;

    const mapErr = validateUrl(partnerForm.mapLink, { label: 'Google Maps URL' });
    if (mapErr) errs.mapLink = mapErr;

    const gstErr = validateGSTIN(partnerForm.gstNumber);
    if (gstErr) errs.gstNumber = gstErr;

    if (Object.keys(errs).length > 0) {
      setPartnerErrors(errs);
      showNotice(Object.values(errs)[0], 'error');
      return;
    }
    setPartnerErrors({});

    const formattedPhone = formatPhoneE164India(partnerForm.phone);
    const payload = {
      name: trimmedName,
      acvcCategoryId: partnerForm.acvcCategoryId || undefined,
      tradeIds: partnerForm.tradeIds,
      phones: formattedPhone ? [{
        number: formattedPhone,
        label: 'MOBILE',
        isWhatsApp: Boolean(partnerForm.isWhatsApp)
      }] : [],
      emails: partnerForm.email.trim() ? [{
        address: partnerForm.email.trim().toLowerCase(),
        label: 'WORK'
      }] : [],
      website: normalizeUrl(partnerForm.website),
      address: {
        line1: partnerForm.addressLine1.trim(),
        city: partnerForm.city.trim(),
        country: 'India'
      },
      mapLink: normalizeUrl(partnerForm.mapLink),
      gstNumber: partnerForm.gstNumber.trim() ? partnerForm.gstNumber.trim().toUpperCase() : undefined,
      notes: partnerForm.notes.trim() || undefined,
      tags: partnerForm.tags ? partnerForm.tags.split(',').map((t) => t.trim()).filter(Boolean) : []
    };

    try {
      if (editingItem) {
        await directoryService.updatePartner(editingItem._id || editingItem.id, payload);
        showNotice(`ACVC Partner "${payload.name}" updated.`, 'success');
      } else {
        await directoryService.createPartner(payload);
        showNotice(`ACVC Partner "${payload.name}" registered.`, 'success');
      }
      setPartnerModalOpen(false);
      fetchPartners();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to save ACVC partner', 'error');
    }
  };

  const handleTogglePartnerStatus = async (partner) => {
    const newStatus = partner.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await directoryService.updatePartnerStatus(partner._id || partner.id, newStatus);
      showNotice(`Partner status changed to ${newStatus}.`, 'success');
      fetchPartners();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to change status', 'error');
    }
  };

  const handleDeletePartner = async (partner) => {
    const ok = await confirm({
      title: 'Remove Partner?',
      message: `Are you sure you want to remove partner "${partner.name}"?`,
      confirmText: 'Remove',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.deletePartner(partner._id || partner.id);
      showNotice(`Partner "${partner.name}" deleted.`, 'success');
      fetchPartners();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to delete partner', 'error');
    }
  };

  // =========================================================================
  // 4. EMPLOYEE ACTIONS & USER LINKING
  // =========================================================================

  const handleOpenCreateEmployee = () => {
    setEditingItem(null);
    setEmployeeErrors({});
    setEmployeeForm({
      name: '',
      employmentType: 'FULL_TIME',
      designationId: designations[0]?._id || designations[0]?.id || '',
      phone: '',
      workEmail: '',
      city: '',
      reportsToEmployeeId: '',
      dateOfJoining: '',
      emergencyName: '',
      emergencyRelation: '',
      emergencyPhone: '',
      notes: ''
    });
    setEmployeeModalOpen(true);
  };

  const handleOpenEditEmployee = (emp) => {
    setEditingItem(emp);
    setEmployeeErrors({});
    setEmployeeForm({
      name: emp.name || '',
      employmentType: emp.employmentType || 'FULL_TIME',
      designationId: emp.designationId?._id || emp.designationId || '',
      phone: extractPhoneDigits10(emp.phones?.[0]?.number || ''),
      workEmail: emp.workEmail || '',
      city: emp.city || '',
      reportsToEmployeeId: emp.reportsToEmployeeId?._id || emp.reportsToEmployeeId || '',
      dateOfJoining: emp.dateOfJoining ? emp.dateOfJoining.slice(0, 10) : '',
      emergencyName: emp.emergencyContact?.name || '',
      emergencyRelation: emp.emergencyContact?.relation || '',
      emergencyPhone: extractPhoneDigits10(emp.emergencyContact?.phone || ''),
      notes: emp.notes || ''
    });
    setEmployeeModalOpen(true);
  };

  const handleSubmitEmployee = async (e) => {
    e.preventDefault();
    const errs = {};
    const trimmedName = employeeForm.name.trim();
    if (!trimmedName) {
      errs.name = 'Employee full name is required';
    } else if (trimmedName.length < 2) {
      errs.name = 'Employee name must be at least 2 characters';
    }

    const emailErr = validateEmail(employeeForm.workEmail, { label: 'Work email' });
    if (emailErr) errs.workEmail = emailErr;

    const phoneErr = validatePhone(employeeForm.phone, { required: false, label: 'Phone number' });
    if (phoneErr) errs.phone = phoneErr;

    const emgPhoneErr = validatePhone(employeeForm.emergencyPhone, { required: false, label: 'Emergency phone' });
    if (emgPhoneErr) errs.emergencyPhone = emgPhoneErr;

    if ((employeeForm.emergencyPhone.trim() || employeeForm.emergencyRelation.trim()) && !employeeForm.emergencyName.trim()) {
      errs.emergencyName = 'Emergency contact name is required when emergency phone or relation is provided';
    }

    if (Object.keys(errs).length > 0) {
      setEmployeeErrors(errs);
      showNotice(Object.values(errs)[0], 'error');
      return;
    }
    setEmployeeErrors({});

    const formattedPhone = formatPhoneE164India(employeeForm.phone);
    const formattedEmgPhone = formatPhoneE164India(employeeForm.emergencyPhone);
    const payload = {
      name: trimmedName,
      employmentType: employeeForm.employmentType,
      designationId: employeeForm.designationId || undefined,
      phones: formattedPhone ? [{
        number: formattedPhone,
        label: 'MOBILE'
      }] : [],
      workEmail: employeeForm.workEmail.trim() ? employeeForm.workEmail.trim().toLowerCase() : undefined,
      city: employeeForm.city.trim() || undefined,
      reportsToEmployeeId: employeeForm.reportsToEmployeeId || undefined,
      dateOfJoining: employeeForm.dateOfJoining || undefined,
      emergencyContact: employeeForm.emergencyName.trim() ? {
        name: employeeForm.emergencyName.trim(),
        relation: employeeForm.emergencyRelation.trim(),
        phone: formattedEmgPhone || undefined
      } : undefined,
      notes: employeeForm.notes.trim() || undefined
    };

    try {
      if (editingItem) {
        await directoryService.updateEmployee(editingItem._id || editingItem.id, payload);
        showNotice(`Employee "${payload.name}" updated.`, 'success');
      } else {
        await directoryService.createEmployee(payload);
        showNotice(`Employee "${payload.name}" created.`, 'success');
      }
      setEmployeeModalOpen(false);
      fetchEmployees();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to save employee', 'error');
    }
  };

  const handleToggleEmployeeStatus = async (emp) => {
    const newStatus = emp.status === 'ACTIVE' ? 'FORMER' : 'ACTIVE';
    try {
      await directoryService.updateEmployeeStatus(emp._id || emp.id, newStatus);
      showNotice(`Employee status changed to ${newStatus}.`, 'success');
      fetchEmployees();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to change employee status', 'error');
    }
  };

  const handleDeleteEmployee = async (emp) => {
    const ok = await confirm({
      title: 'Delete Employee?',
      message: `Are you sure you want to delete employee record "${emp.name}"?`,
      confirmText: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.deleteEmployee(emp._id || emp.id);
      showNotice(`Employee "${emp.name}" deleted.`, 'success');
      fetchEmployees();
      fetchSummary();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to delete employee', 'error');
    }
  };

  const handleOpenUserLink = async (emp) => {
    setEditingItem(emp);
    setSelectedUserIdToLink('');
    setUserLinkModalOpen(true);
    try {
      const suggestions = await directoryService.getEmployeeUserLinkSuggestions(emp._id || emp.id);
      setLinkSuggestions(Array.isArray(suggestions) ? suggestions : []);
    } catch {
      setLinkSuggestions([]);
    }
  };

  const handleLinkUser = async (userIdToUse) => {
    const targetUserId = userIdToUse || selectedUserIdToLink;
    if (!targetUserId) {
      showNotice('Please select an app user account to link', 'error');
      return;
    }
    try {
      await directoryService.linkEmployeeUser(editingItem._id || editingItem.id, targetUserId);
      showNotice('Employee linked to app user successfully.', 'success');
      setUserLinkModalOpen(false);
      fetchEmployees();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to link user account', 'error');
    }
  };

  const handleUnlinkUser = async (emp) => {
    const ok = await confirm({
      title: 'Unlink App User?',
      message: `Unlink app user from employee "${emp.name}"?`,
      confirmText: 'Unlink',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.unlinkEmployeeUser(emp._id || emp.id);
      showNotice('Employee unlinked from app user.', 'success');
      fetchEmployees();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to unlink user account', 'error');
    }
  };

  const handleInviteEmployee = async (emp) => {
    try {
      await directoryService.inviteEmployee(emp._id || emp.id);
      showNotice(`App invitation email sent to ${emp.workEmail || emp.name}.`, 'success');
      fetchEmployees();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to send app invitation', 'error');
    }
  };

  // =========================================================================
  // 5. CONTACT SHARING & VCARD 3.0
  // =========================================================================

  const handleOpenShare = (kind, item) => {
    setActiveShareTarget({ kind, item });
    setShareResult(null);
    setCopiedText(false);
    setShareModalOpen(true);
  };

  const handleShareChannel = async (channel) => {
    if (!activeShareTarget) return;
    try {
      const result = await directoryService.shareContact(
        activeShareTarget.kind,
        activeShareTarget.item._id || activeShareTarget.item.id,
        channel
      );
      setShareResult(result);
      if (result?.url) {
        window.open(result.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to generate share link', 'error');
    }
  };

  const handleCopyShareText = () => {
    if (!shareResult?.formattedText) return;
    navigator.clipboard.writeText(shareResult.formattedText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 3000);
  };

  const handleDownloadVCard = async (kind, item) => {
    try {
      const code = item.code || 'contact';
      const cleanName = (item.name || 'contact').replace(/\s+/g, '_');
      await directoryService.downloadVCard(kind, item._id || item.id, `${code}_${cleanName}.vcf`);
      showNotice('vCard downloaded successfully.', 'success');
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to download vCard', 'error');
    }
  };

  // =========================================================================
  // 6. CSV IMPORT & EXPORT
  // =========================================================================

  const handleExportCsv = async () => {
    try {
      if (activeTab === 'partners') {
        const listToExport = selectedPartnerIds.length > 0
          ? partners.filter((p) => selectedPartnerIds.includes(p._id || p.id))
          : partners;
        downloadExcelWorkbook({
          sheetName: 'ACVC Directory',
          headers: ['Sr. No.', 'Code', 'Work Type', 'Company', 'Contact', 'City', 'Mobile', 'Email', 'Status'],
          rows: listToExport.map((p, idx) => [
            idx + 1,
            p.code || '',
            p.acvcCategoryId?.name || 'Partner',
            p.companyName || p.company || '--',
            p.name || '',
            p.address?.city || '--',
            getPrimaryPhone(p)?.number || '--',
            getPrimaryEmail(p) || '',
            p.status === 'ACTIVE' ? 'Active' : (p.status || 'Active')
          ]),
          filename: `ACVC_Directory_${new Date().toISOString().slice(0, 10)}.xlsx`
        });
        showNotice(`Exported ${listToExport.length} ACVC record(s) to Excel (.xlsx).`, 'success');
        return;
      }
      await directoryService.exportCsv(activeTab);
      showNotice(`${activeTab.toUpperCase()} directory exported to CSV.`, 'success');
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Directory export failed', 'error');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await directoryService.downloadImportTemplate(activeTab);
      showNotice(`Sample import template for ${activeTab.toUpperCase()} downloaded.`, 'success');
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to download template', 'error');
    }
  };

  const handleExecuteImport = async () => {
    if (!importFile) {
      showNotice('Please select a CSV file to import', 'error');
      return;
    }
    setImporting(true);
    setImportResult(null);
    try {
      const result = await directoryService.importCsv(activeTab, importFile, importDryRun);
      setImportResult(result);
      if (!importDryRun) {
        showNotice(`Import successful! ${result?.importedCount || 0} records imported.`, 'success');
        setImportModalOpen(false);
        handleRefreshAll();
      }
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Import failed', 'error');
    } finally {
      setImporting(false);
    }
  };

  // =========================================================================
  // 7. GDPR ANONYMISATION
  // =========================================================================

  const handleOpenAnonymise = (kind, item) => {
    setActiveShareTarget({ kind, item });
    setAnonymiseModalOpen(true);
  };

  const handleConfirmAnonymise = async () => {
    if (!activeShareTarget) return;
    try {
      await directoryService.anonymise(
        activeShareTarget.kind,
        activeShareTarget.item._id || activeShareTarget.item.id
      );
      showNotice('Record permanently anonymised per privacy regulations.', 'success');
      setAnonymiseModalOpen(false);
      handleRefreshAll();
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Anonymisation failed', 'error');
    }
  };

  // =========================================================================
  // 8. PROJECT DIRECTORY INTEGRATION
  // =========================================================================

  const handleLinkClientToProject = async (clientId, copyAddress) => {
    if (!selectedProjectId || !clientId) return;
    try {
      await directoryService.linkProjectClient(selectedProjectId, clientId, copyAddress);
      showNotice('Client linked to project successfully.', 'success');
      fetchProjectDetailsAndPartners(selectedProjectId);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to link client to project', 'error');
    }
  };

  const handleUnlinkClientFromProject = async () => {
    if (!selectedProjectId) return;
    const ok = await confirm({
      title: 'Unlink Client?',
      message: 'Unlink client from this project?',
      confirmText: 'Unlink',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.unlinkProjectClient(selectedProjectId);
      showNotice('Client unlinked from project.', 'success');
      fetchProjectDetailsAndPartners(selectedProjectId);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to unlink client', 'error');
    }
  };

  const handleAddPartnerToProject = async (e) => {
    e.preventDefault();
    if (!selectedProjectId || !assocPartnerForm.partnerId) {
      showNotice('Please select an ACVC partner', 'error');
      return;
    }
    try {
      await directoryService.addProjectPartner(selectedProjectId, {
        partnerId: assocPartnerForm.partnerId,
        role: assocPartnerForm.role.trim() || undefined,
        note: assocPartnerForm.note.trim() || undefined
      });
      showNotice('Partner associated with project.', 'success');
      setAssocPartnerForm({ partnerId: '', role: '', note: '' });
      fetchProjectDetailsAndPartners(selectedProjectId);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to add partner to project', 'error');
    }
  };

  const handleRemoveProjectPartner = async (partnerId) => {
    if (!selectedProjectId) return;
    const ok = await confirm({
      title: 'Remove Project Partner?',
      message: 'Remove this partner from project?',
      confirmText: 'Remove',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await directoryService.removeProjectPartner(selectedProjectId, partnerId);
      showNotice('Partner removed from project.', 'success');
      fetchProjectDetailsAndPartners(selectedProjectId);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to remove partner', 'error');
    }
  };

  const handleSaveProjectPartnerEdit = async (partnerId) => {
    if (!selectedProjectId) return;
    try {
      await directoryService.updateProjectPartner(selectedProjectId, partnerId, {
        role: projPartnerEditForm.role.trim() || undefined,
        note: projPartnerEditForm.note.trim() || undefined
      });
      showNotice('Project partner role updated.', 'success');
      setEditingProjPartnerId(null);
      fetchProjectDetailsAndPartners(selectedProjectId);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to update partner role', 'error');
    }
  };

  const handleOpenClientPortalModal = async (client) => {
    const cId = client?._id || client?.id;
    if (!cId) return;
    setPortalModalClient(client);
    setConnectCodeInput('');
    setConnectCodePreview(null);
    setPortalLinksLoading(true);
    try {
      const links = await directoryService.getClientPortalLinks(cId);
      setPortalLinks(Array.isArray(links) ? links : []);
    } catch (err) {
      setPortalLinks([]);
      showNotice(extractErrorMessage(err) || 'Failed to load client portal links', 'error');
    } finally {
      setPortalLinksLoading(false);
    }
  };

  const handlePreviewConnectCode = async (e) => {
    e.preventDefault();
    const cId = portalModalClient?._id || portalModalClient?.id;
    if (!cId || !connectCodeInput.trim()) return;
    setPortalActionLoading(true);
    try {
      const preview = await directoryService.previewClientConnectCode(cId, connectCodeInput);
      setConnectCodePreview(preview);
    } catch (err) {
      setConnectCodePreview(null);
      showNotice(extractErrorMessage(err) || 'Invalid or expired connect code', 'error');
    } finally {
      setPortalActionLoading(false);
    }
  };

  const handleClaimConnectCode = async () => {
    const cId = portalModalClient?._id || portalModalClient?.id;
    const code = (connectCodePreview?.code || connectCodeInput || '').trim().toUpperCase();
    const confirmToken =
      connectCodePreview?.confirmToken ||
      connectCodePreview?.data?.confirmToken ||
      connectCodePreview?.token ||
      '';
    if (!cId || !code) return;
    if (!confirmToken) {
      showNotice('Please verify the connect code first.', 'error');
      return;
    }
    setPortalActionLoading(true);
    try {
      await directoryService.claimClientConnectCode(cId, code, confirmToken);
      showNotice('Client portal link activated.', 'success');
      setConnectCodeInput('');
      setConnectCodePreview(null);
      const links = await directoryService.getClientPortalLinks(cId);
      setPortalLinks(Array.isArray(links) ? links : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to activate portal link', 'error');
    } finally {
      setPortalActionLoading(false);
    }
  };

  const handleRevokePortalLink = async (linkId) => {
    const cId = portalModalClient?._id || portalModalClient?.id;
    if (!cId || !linkId) return;
    const ok = await confirm({
      title: 'Revoke Portal Link?',
      message: 'Revoke this client portal access link?',
      confirmText: 'Revoke',
      variant: 'danger'
    });
    if (!ok) return;
    setPortalActionLoading(true);
    try {
      await directoryService.revokeClientPortalLink(cId, linkId, 'Revoked from Firm Directory');
      showNotice('Client portal link revoked.', 'info');
      const links = await directoryService.getClientPortalLinks(cId);
      setPortalLinks(Array.isArray(links) ? links : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to revoke portal link', 'error');
    } finally {
      setPortalActionLoading(false);
    }
  };

  const handleUpdatePortalLinkExpiry = async (linkId) => {
    const cId = portalModalClient?._id || portalModalClient?.id;
    const rawDate = linkExpiryEdits[linkId];
    if (!cId || !linkId || !rawDate) return;
    setPortalActionLoading(true);
    try {
      const expiresAt = new Date(`${rawDate}T23:59:59`).toISOString();
      await directoryService.updateClientPortalLinkExpiry(cId, linkId, expiresAt);
      showNotice('Portal link expiry updated.', 'success');
      const links = await directoryService.getClientPortalLinks(cId);
      setPortalLinks(Array.isArray(links) ? links : []);
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to update link expiry', 'error');
    } finally {
      setPortalActionLoading(false);
    }
  };

  const handleShareProjectSite = async (channel = 'whatsapp') => {
    if (!selectedProjectId) return;
    try {
      const res = await directoryService.shareProjectSite(selectedProjectId, channel);
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      } else {
        showNotice('Project site details copied/generated.', 'success');
      }
    } catch (err) {
      showNotice(extractErrorMessage(err) || 'Failed to share project site', 'error');
    }
  };

  // Helper getters
  const getPrimaryPhone = (item) => {
    if (item.phones && item.phones.length > 0) return item.phones[0];
    if (item.phone) return { number: item.phone, isWhatsApp: true };
    return null;
  };

  const getPrimaryEmail = (item) => {
    if (item.emails && item.emails.length > 0) return item.emails[0]?.address;
    if (item.workEmail) return item.workEmail;
    if (item.email) return item.email;
    return null;
  };

  return (
    <div className="directory-page-container">
      {/* Notice Toast Banner */}
      {notice && (
        <div className={`directory-notice-banner ${notice.type}`} role="status">
          <AlertTriangle size={16} />
          <span>{notice.message}</span>
        </div>
      )}

      {/* Header Row with Clean Tab Switcher */}
      <div className="directory-header-row">
        <div className="directory-heading-group">
          <h1 className="directory-heading">
            {activeTab === 'partners'
              ? 'ACVC Directory'
              : activeTab === 'clients'
                ? 'Clients Directory'
                : activeTab === 'employees'
                  ? 'Staff Directory'
                  : 'Project Directory Links'}
          </h1>
        </div>

        <div className="directory-tabs-bar">
          <button
            type="button"
            className={`directory-tab-btn ${activeTab === 'partners' ? 'active' : ''}`}
            onClick={() => { setActiveTab('partners'); setSubFilter('ALL'); setMoreMenuOpen(false); }}
          >
            <Building2 size={15} /> ACVC Partners
            <span className="directory-tab-count">{summary.totalPartners || partners.length}</span>
          </button>

          <button
            type="button"
            className={`directory-tab-btn ${activeTab === 'clients' ? 'active' : ''}`}
            onClick={() => { setActiveTab('clients'); setSubFilter('ALL'); setMoreMenuOpen(false); }}
          >
            <Users size={15} /> Clients
            <span className="directory-tab-count">{summary.totalClients || clients.length}</span>
          </button>

          <button
            type="button"
            className={`directory-tab-btn ${activeTab === 'employees' ? 'active' : ''}`}
            onClick={() => { setActiveTab('employees'); setSubFilter('ALL'); setMoreMenuOpen(false); }}
          >
            <Briefcase size={15} /> Staff
            <span className="directory-tab-count">{summary.totalEmployees || employees.length}</span>
          </button>

          <button
            type="button"
            className={`directory-tab-btn ${activeTab === 'projects' ? 'active' : ''}`}
            onClick={() => { setActiveTab('projects'); setMoreMenuOpen(false); }}
          >
            <FolderKanban size={15} /> Project Links
          </button>
        </div>
      </div>

      {/* Reference-style Toolbar: Filter + Search on Left, Share + Add + More Menu on Right */}
      {activeTab !== 'projects' && (
        <div className="acvc-toolbar-wrap">
          <div className="directory-toolbar acvc-toolbar">
            <div className="acvc-toolbar-left">
              <button
                type="button"
                className={`acvc-icon-btn ${showFilterPanel || statusFilter !== 'ALL' || subFilter !== 'ALL' ? 'is-active' : ''}`}
                title="Toggle filters"
                onClick={() => setShowFilterPanel((v) => !v)}
                aria-label="Filter"
              >
                <Filter size={15} />
              </button>

              <div className="directory-search-wrapper acvc-search-wrap">
                <div className="directory-search-box acvc-search-box">
                  <Search size={15} color="#9A8F83" />
                  <input
                    type="text"
                    className="directory-search-input search-input"
                    placeholder={activeTab === 'partners' ? 'Search Company / Name / City' : `Search ${activeTab} by name, phone, email, city...`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onFocus={() => { if (lookupResults.length > 0) setShowLookupDropdown(true); }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      outline: 'none',
                      boxShadow: 'none',
                      padding: 0,
                      height: '100%',
                      width: '100%'
                    }}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#7B6F62', padding: '0 2px' }}
                      onClick={() => { setSearchTerm(''); setLookupResults([]); setShowLookupDropdown(false); }}
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {showLookupDropdown && lookupResults.length > 0 && (
                  <div className="directory-typeahead-dropdown">
                    <div className="typeahead-header">
                      <span>Fast Directory Autocomplete ({lookupResults.length} matches)</span>
                      <button type="button" onClick={() => setShowLookupDropdown(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', color: '#7B6F62' }} aria-label="Close lookup">
                        <X size={14} />
                      </button>
                    </div>
                    {lookupResults.map((item) => {
                      const itemId = item._id || item.id;
                      const itemKind = (item.kind || 'contact').toLowerCase();
                      return (
                        <div
                          key={itemId}
                          className="typeahead-item"
                          onClick={() => {
                            setSearchTerm(item.name);
                            setShowLookupDropdown(false);
                            if (itemKind === 'client') setActiveTab('clients');
                            else if (itemKind === 'partner') setActiveTab('partners');
                            else if (itemKind === 'employee') setActiveTab('employees');
                          }}
                        >
                          <div className="typeahead-item-main">
                            <strong>{item.name}</strong>
                            <span className="typeahead-item-sub">
                              {item.code ? `${item.code} • ` : ''}
                              {item.phones?.[0]?.number || item.phone || item.emails?.[0]?.address || item.city || ''}
                            </span>
                          </div>
                          <span className={`typeahead-badge ${itemKind}`}>
                            {itemKind.toUpperCase()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="acvc-toolbar-right">
              {activeTab === 'partners' && (
                <button
                  type="button"
                  className="acvc-share-btn"
                  title="Share selected or top ACVC contact"
                  onClick={() => {
                    const target = (selectedPartnerIds.length > 0
                      ? partners.find((p) => selectedPartnerIds.includes(p._id || p.id))
                      : displayedPartners[0]) || partners[0];
                    if (target) {
                      handleOpenShare('partners', target);
                    } else {
                      showNotice('No ACVC partner available to share yet.', 'info');
                    }
                  }}
                >
                  <Share2 size={15} />
                </button>
              )}

              {activeTab === 'clients' && (
                <Button variant="primary" size="sm" icon={Plus} onClick={handleOpenCreateClient}>
                  Add Client
                </Button>
              )}
              {activeTab === 'partners' && (
                <Button variant="primary" size="sm" icon={Plus} onClick={handleOpenCreatePartner}>
                  Add Partner
                </Button>
              )}
              {activeTab === 'employees' && (
                <Button variant="primary" size="sm" icon={Plus} onClick={handleOpenCreateEmployee}>
                  Add Employee
                </Button>
              )}

              <div className="acvc-more-wrap">
                <button
                  type="button"
                  className={`acvc-icon-btn ${moreMenuOpen ? 'is-active' : ''}`}
                  title="More actions (Export, Import, Sync, View)"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-label="More actions"
                >
                  <MoreVertical size={15} />
                </button>

                {moreMenuOpen && (
                  <div className="acvc-dropdown-menu" onMouseLeave={() => setMoreMenuOpen(false)}>
                    <button type="button" onClick={() => { setMoreMenuOpen(false); handleRefreshAll(); }}>
                      <RotateCw size={14} /> Sync Directory
                    </button>
                    <button type="button" onClick={() => { setMoreMenuOpen(false); handleExportCsv(); }}>
                      <Download size={14} /> {activeTab === 'partners' ? 'Export Excel (.xlsx)' : 'Export CSV'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setImportFile(null);
                        setImportResult(null);
                        setImportModalOpen(true);
                      }}
                    >
                      <Upload size={14} /> Import CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setViewMode((m) => (m === 'table' ? 'grid' : 'table'));
                      }}
                    >
                      {viewMode === 'table' ? <LayoutGrid size={14} /> : <TableIcon size={14} />}
                      {viewMode === 'table' ? 'Grid Cards View' : 'Table View'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {showFilterPanel && (
            <div className="acvc-filter-drawer">
              <div className="directory-filter-group">
                <Select
                  size="sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'ACTIVE', label: 'Active' },
                    {
                      value: activeTab === 'employees' ? 'FORMER' : 'INACTIVE',
                      label: activeTab === 'employees' ? 'Former' : 'Inactive'
                    }
                  ]}
                />

                {activeTab === 'clients' && (
                  <Select
                    size="sm"
                    value={subFilter}
                    onChange={(e) => setSubFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Client Types' },
                      { value: 'INDIVIDUAL', label: 'Individual' },
                      { value: 'COMPANY', label: 'Company' }
                    ]}
                  />
                )}

                {activeTab === 'partners' && (
                  <Select
                    size="sm"
                    value={subFilter}
                    onChange={(e) => setSubFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Work Types' },
                      ...acvcCategories.map((c) => ({ value: c._id || c.id, label: c.name }))
                    ]}
                  />
                )}

                {activeTab === 'employees' && (
                  <Select
                    size="sm"
                    value={subFilter}
                    onChange={(e) => setSubFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Employment Types' },
                      { value: 'FULL_TIME', label: 'Full Time' },
                      { value: 'PART_TIME', label: 'Part Time' },
                      { value: 'INTERN', label: 'Intern' },
                      { value: 'CONTRACT', label: 'Contract' }
                    ]}
                  />
                )}

                {(statusFilter !== 'ALL' || subFilter !== 'ALL') && (
                  <button
                    type="button"
                    className="acvc-reset-btn"
                    onClick={() => {
                      setStatusFilter('ALL');
                      setSubFilter('ALL');
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 1: CLIENTS
          ========================================================================= */}
      {activeTab === 'clients' && (
        <>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '50px', color: '#7B6F62' }}>Loading clients from database...</div>
          ) : clients.length === 0 ? (
            <div className="directory-empty-card">
              <div className="directory-empty-icon">
                <Users size={26} strokeWidth={1.6} />
              </div>
              <h3 className="directory-empty-title">
                {searchTerm || statusFilter !== 'ALL' || subFilter !== 'ALL'
                  ? 'No Matching Clients Found'
                  : 'No Clients in Directory Yet'}
              </h3>
              <p className="directory-empty-desc">
                {searchTerm || statusFilter !== 'ALL' || subFilter !== 'ALL'
                  ? 'No clients match your current filters. Try resetting search or status filters.'
                  : 'Add residential, commercial, and interior clients to manage contact cards, vCards, and project assignments.'}
              </p>
              {searchTerm || statusFilter !== 'ALL' || subFilter !== 'ALL' ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RotateCw}
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('ALL');
                    setSubFilter('ALL');
                  }}
                >
                  Reset Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={handleOpenCreateClient}
                >
                  Add First Client
                </Button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="directory-grid">
              {displayedClients.map((c) => {
                const phone = getPrimaryPhone(c);
                const email = getPrimaryEmail(c);
                const isAnon = Boolean(c.isAnonymised);

                return (
                  <div key={c._id || c.id} className={`directory-entry-card ${isAnon ? 'anonymised' : ''}`}>
                    <div className="card-top-row">
                      <div className="card-title-group">
                        <div className="card-avatar gold">
                          {c.name ? c.name[0]?.toUpperCase() : 'C'}
                        </div>
                        <div className="card-name-wrap">
                          <span className="card-code">{c.code || 'CLT-0000'}</span>
                          <span className="card-name">{c.name}</span>
                        </div>
                      </div>

                      <div className="card-badges-row">
                        <span className={`status-pill ${isAnon ? 'anonymised' : c.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                          {isAnon ? 'Anonymised' : c.status || 'ACTIVE'}
                        </span>
                        <span className="status-pill inactive" style={{ fontSize: '11px' }}>
                          {c.type || 'INDIVIDUAL'}
                        </span>
                      </div>
                    </div>

                    <div className="card-meta-list">
                      {phone && (
                        <div className="meta-item">
                          <Phone size={13} />
                          {phone.isWhatsApp ? (
                            <a
                              href={`https://wa.me/${phone.number.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="meta-link"
                              title="Chat on WhatsApp"
                            >
                              {phone.number} (WhatsApp) <ExternalLink size={11} />
                            </a>
                          ) : (
                            <span>{phone.number}</span>
                          )}
                        </div>
                      )}

                      {email && (
                        <div className="meta-item">
                          <Mail size={13} />
                          <a href={`mailto:${email}`} className="meta-link">
                            {email}
                          </a>
                        </div>
                      )}

                      {(c.address?.city || c.address?.line1) && (
                        <div className="meta-item">
                          <MapPin size={13} />
                          <span>{[c.address?.city, c.address?.state].filter(Boolean).join(', ')}</span>
                          {c.mapLink && (
                            <a href={c.mapLink} target="_blank" rel="noreferrer" className="meta-link" style={{ marginLeft: '4px' }}>
                              Maps <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      )}

                      {c.gstNumber && (
                        <div className="meta-item">
                          <span style={{ fontSize: '11px', fontWeight: 600 }}>GST:</span>
                          <span>{c.gstNumber}</span>
                        </div>
                      )}
                    </div>

                    <div className="card-actions-row">
                      <div className="card-action-btn-group">
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Share Contact Details"
                          onClick={() => handleOpenShare('clients', c)}
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Edit Client"
                          disabled={isAnon}
                          onClick={() => handleOpenEditClient(c)}
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>

                      <Dropdown
                        align="right"
                        trigger={
                          <button
                            type="button"
                            className="action-btn-subtle"
                            title="More client actions"
                            aria-label="More client actions"
                          >
                            <MoreVertical size={14} />
                          </button>
                        }
                      >
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleDownloadVCard('clients', c)}
                        >
                          <Download size={14} className="dropdown-item-icon" />
                          <span>Download vCard (.vcf)</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          disabled={isAnon}
                          onClick={() => handleOpenClientPortalModal(c)}
                        >
                          <Link size={14} className="dropdown-item-icon" />
                          <span>Portal Connect Links</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          disabled={isAnon}
                          onClick={() => handleToggleClientStatus(c)}
                        >
                          <Check size={14} className="dropdown-item-icon" />
                          <span>{c.status === 'ACTIVE' ? 'Deactivate Client' : 'Activate Client'}</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          disabled={isAnon}
                          onClick={() => handleOpenAnonymise('clients', c)}
                        >
                          <ShieldAlert size={14} className="dropdown-item-icon" />
                          <span>Anonymise (GDPR)</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleDeleteClient(c)}
                        >
                          <Trash2 size={14} className="dropdown-item-icon" />
                          <span>Delete Client</span>
                        </button>
                      </Dropdown>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="directory-table-wrap">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name & Type</th>
                    <th>Contact</th>
                    <th>Location / Map</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedClients.map((c) => {
                    const phone = getPrimaryPhone(c);
                    const email = getPrimaryEmail(c);
                    const isAnon = Boolean(c.isAnonymised);

                    return (
                      <tr key={c._id || c.id}>
                        <td><span className="card-code">{c.code}</span></td>
                        <td>
                          <strong>{c.name}</strong>
                          <div style={{ fontSize: '11px', color: '#7B6F62' }}>{c.type}</div>
                        </td>
                        <td>
                          {phone && <div>{phone.number}</div>}
                          {email && <div style={{ fontSize: '12px', color: '#7B6F62' }}>{email}</div>}
                        </td>
                        <td>
                          <div>{[c.address?.city, c.address?.state].filter(Boolean).join(', ') || '-'}</div>
                          {c.mapLink && (
                            <a href={c.mapLink} target="_blank" rel="noreferrer" className="meta-link" style={{ fontSize: '11px' }}>
                              Maps <ExternalLink size={10} />
                            </a>
                          )}
                        </td>
                        <td>
                          <span className={`status-pill ${isAnon ? 'anonymised' : c.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                            {isAnon ? 'Anonymised' : c.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="card-action-btn-group" style={{ justifyContent: 'flex-end' }}>
                            <button type="button" className="action-btn-subtle" title="Share" onClick={() => handleOpenShare('clients', c)}>
                              <Share2 size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle" title="Download vCard" onClick={() => handleDownloadVCard('clients', c)}>
                              <Download size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle" title="Client Portal Links" disabled={isAnon} onClick={() => handleOpenClientPortalModal(c)}>
                              <Link size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle" title="Edit" disabled={isAnon} onClick={() => handleOpenEditClient(c)}>
                              <Edit2 size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle danger" title="Delete" onClick={() => handleDeleteClient(c)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalClientPages > 1 && (
            <div className="studio-pagination-bar" style={{ marginTop: '16px' }}>
              <div className="studio-pagination-info">
                Showing <strong>{(safeClientPage - 1) * CLIENTS_PER_PAGE + 1}</strong> –{' '}
                <strong>{Math.min(safeClientPage * CLIENTS_PER_PAGE, clients.length)}</strong> of{' '}
                <strong>{clients.length}</strong> clients
              </div>
              <div className="studio-pagination-controls">
                <button
                  type="button"
                  className="studio-page-btn"
                  disabled={safeClientPage <= 1}
                  onClick={() => setClientPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="studio-page-current">
                  Page {safeClientPage} of {totalClientPages}
                </span>
                <button
                  type="button"
                  className="studio-page-btn"
                  disabled={safeClientPage >= totalClientPages}
                  onClick={() => setClientPage((p) => Math.min(totalClientPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          TAB 2: ACVC PARTNERS
          ========================================================================= */}
      {activeTab === 'partners' && (
        <>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '50px', color: '#7B6F62' }}>Loading ACVC partners from database...</div>
          ) : partners.length === 0 ? (
            <div className="directory-empty-card">
              <div className="directory-empty-icon">
                <Building2 size={32} />
              </div>
              <h3 className="directory-empty-title">No ACVC Partners Registered</h3>
              <p className="directory-empty-desc">
                Register Agencies, Contractors, Vendors, and Consultants to associate them with project sites and procurement.
              </p>
              <Button
                variant="primary"
                size="md"
                icon={Plus}
                onClick={handleOpenCreatePartner}
              >
                Add First ACVC Partner
              </Button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="directory-grid">
              {displayedPartners.map((p) => {
                const phone = getPrimaryPhone(p);
                const email = getPrimaryEmail(p);
                const isAnon = Boolean(p.isAnonymised);
                const catName = p.acvcCategoryId?.name || 'Partner';

                return (
                  <div key={p._id || p.id} className={`directory-entry-card ${isAnon ? 'anonymised' : ''}`}>
                    <div className="card-top-row">
                      <div
                        className="card-title-group"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setSelectedPartnerDetail(p);
                          setPartnerDetailTab('basic');
                        }}
                        title="Open ACVC Partner Details (Basic Detail, Quotation, Transaction, MOM, GFC)"
                      >
                        <div className="card-avatar stone">
                          {p.name ? p.name[0]?.toUpperCase() : 'P'}
                        </div>
                        <div className="card-name-wrap">
                          <span className="card-code">{p.code || 'PTN-0000'}</span>
                          <span className="card-name">{p.name}</span>
                        </div>
                      </div>

                      <div className="card-badges-row">
                        <span className={`status-pill ${isAnon ? 'anonymised' : p.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                          {isAnon ? 'Anonymised' : p.status || 'ACTIVE'}
                        </span>
                        <span className="status-pill active" style={{ fontSize: '11px' }}>
                          {catName}
                        </span>
                      </div>
                    </div>

                    <div className="card-meta-list">
                      {phone && (
                        <div className="meta-item">
                          <Phone size={13} />
                          {phone.isWhatsApp ? (
                            <a
                              href={`https://wa.me/${phone.number.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="meta-link"
                            >
                              {phone.number} (WhatsApp) <ExternalLink size={11} />
                            </a>
                          ) : (
                            <span>{phone.number}</span>
                          )}
                        </div>
                      )}

                      {email && (
                        <div className="meta-item">
                          <Mail size={13} />
                          <a href={`mailto:${email}`} className="meta-link">{email}</a>
                        </div>
                      )}

                      {p.website && (
                        <div className="meta-item">
                          <Globe size={13} />
                          <a href={p.website.startsWith('http') ? p.website : `https://${p.website}`} target="_blank" rel="noreferrer" className="meta-link">
                            {p.website} <ExternalLink size={10} />
                          </a>
                        </div>
                      )}

                      {(p.address?.city || p.address?.line1) && (
                        <div className="meta-item">
                          <MapPin size={13} />
                          <span>{p.address?.city || p.address?.line1}</span>
                          {p.mapLink && (
                            <a href={p.mapLink} target="_blank" rel="noreferrer" className="meta-link" style={{ marginLeft: '4px' }}>
                              Maps <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="card-actions-row">
                      <div className="card-action-btn-group">
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Share Contact"
                          onClick={() => handleOpenShare('partners', p)}
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Download vCard (.vcf)"
                          onClick={() => handleDownloadVCard('partners', p)}
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Edit Partner"
                          disabled={isAnon}
                          onClick={() => handleOpenEditPartner(p)}
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>

                      <div className="card-action-btn-group">
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title={p.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                          disabled={isAnon}
                          onClick={() => handleTogglePartnerStatus(p)}
                        >
                          <Check size={14} color={p.status === 'ACTIVE' ? '#2E7D32' : '#7B6F62'} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle danger"
                          title="Anonymise (GDPR)"
                          disabled={isAnon}
                          onClick={() => handleOpenAnonymise('partners', p)}
                        >
                          <ShieldAlert size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle danger"
                          title="Delete Partner"
                          onClick={() => handleDeletePartner(p)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="acvc-table-section">
              <div className="acvc-meta-bar">
                <div className="acvc-meta-counts">
                  <span>
                    Total Record: <strong className="acvc-count-highlight">{partners.length}</strong>
                  </span>
                  <span className="acvc-meta-sep">|</span>
                  <span>
                    Current Records: <strong className="acvc-count-highlight">{displayedPartners.length}</strong>
                  </span>
                  {selectedPartnerIds.length > 0 && (
                    <>
                      <span className="acvc-meta-sep">|</span>
                      <span className="acvc-selected-tag">
                        {selectedPartnerIds.length} selected
                      </span>
                    </>
                  )}
                </div>

                <div className="acvc-pagination-top">
                  <span className="acvc-page-text">
                    {safePartnerPage} / {totalPartnerPages} Pages
                  </span>
                  <button
                    type="button"
                    className="acvc-page-arrow"
                    disabled={safePartnerPage <= 1}
                    onClick={() => setPartnerPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="acvc-page-arrow"
                    disabled={safePartnerPage >= totalPartnerPages}
                    onClick={() => setPartnerPage((p) => Math.min(totalPartnerPages, p + 1))}
                    aria-label="Next page"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              <div className="directory-table-wrap acvc-table-wrap">
                <table className="acvc-table">
                  <thead>
                    <tr>
                      <th className="acvc-th-check">
                        <input
                          type="checkbox"
                          className="acvc-checkbox"
                          checked={
                            displayedPartners.length > 0 &&
                            displayedPartners.every((p) => selectedPartnerIds.includes(p._id || p.id))
                          }
                          onChange={(e) => {
                            const pageIds = displayedPartners.map((p) => p._id || p.id);
                            if (e.target.checked) {
                              setSelectedPartnerIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                            } else {
                              setSelectedPartnerIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                            }
                          }}
                          aria-label="Select all on page"
                        />
                      </th>
                      <th>Profile</th>
                      <th>Work Type</th>
                      <th>Company</th>
                      <th>Contact</th>
                      <th>City</th>
                      <th>Mobile</th>
                      <th>Status</th>
                      <th className="acvc-th-action">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedPartners.map((p) => {
                      const pid = p._id || p.id;
                      const phone = getPrimaryPhone(p);
                      const isAnon = Boolean(p.isAnonymised);
                      const isActive = (p.status || 'ACTIVE') === 'ACTIVE';
                      const catName = p.acvcCategoryId?.name || p.workType || 'Partner';
                      const companyName = p.companyName || p.company || '--';
                      const cityName = p.address?.city || p.city || '--';
                      const mobileText = phone?.number || '--';

                      return (
                        <tr key={pid}>
                          <td className="acvc-td-check">
                            <input
                              type="checkbox"
                              className="acvc-checkbox"
                              checked={selectedPartnerIds.includes(pid)}
                              onChange={() => {
                                setSelectedPartnerIds((prev) =>
                                  prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
                                );
                              }}
                              aria-label={`Select ${p.name}`}
                            />
                          </td>
                          <td>
                            <div
                              className="acvc-profile-avatar"
                              title={p.name}
                              onClick={() => {
                                setSelectedPartnerDetail(p);
                                setPartnerDetailTab('basic');
                              }}
                            >
                              {(p.name?.[0] || 'P').toUpperCase()}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 500, color: '#1E1A17' }}>{catName}</span>
                          </td>
                          <td style={{ color: companyName === '--' ? '#8C8277' : '#1E1A17' }}>
                            {companyName === '--' ? (p.code || '—') : companyName}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="acvc-contact-link"
                              onClick={() => {
                                setSelectedPartnerDetail(p);
                                setPartnerDetailTab('basic');
                              }}
                            >
                              {p.name}
                            </button>
                          </td>
                          <td style={{ textTransform: cityName === '--' ? 'none' : 'capitalize', color: cityName === '--' ? '#8C8277' : '#1E1A17' }}>
                            {cityName === '--' ? '—' : cityName}
                          </td>
                          <td>
                            {phone?.number ? (
                              <a
                                href={`tel:${phone.number.replace(/\s+/g, '')}`}
                                className="acvc-mobile-link"
                              >
                                {mobileText}
                              </a>
                            ) : (
                              '--'
                            )}
                          </td>
                          <td>
                            <span
                              className={`acvc-status-badge ${isAnon ? 'is-anon' : isActive ? 'is-active' : 'is-inactive'}`}
                              onClick={() => !isAnon && handleTogglePartnerStatus(p)}
                              title={isAnon ? 'Anonymised' : 'Click to toggle Active / Inactive'}
                            >
                              {isAnon ? 'Anonymised' : isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="acvc-td-action">
                            <Dropdown
                              align="right"
                              usePortal={true}
                              menuClassName="acvc-portal-dropdown-menu"
                              trigger={
                                <button
                                  type="button"
                                  className="acvc-row-dots-btn"
                                  aria-label={`Actions for ${p.name}`}
                                >
                                  <MoreVertical size={14} />
                                </button>
                              }
                            >
                              <button
                                type="button"
                                className="dropdown-item"
                                onClick={() => {
                                  setSelectedPartnerDetail(p);
                                  setPartnerDetailTab('basic');
                                }}
                              >
                                <FileText size={14} />
                                <span>View Details</span>
                              </button>
                              <button
                                type="button"
                                className="dropdown-item"
                                disabled={isAnon}
                                onClick={() => handleOpenEditPartner(p)}
                              >
                                <Edit2 size={14} />
                                <span>Edit Partner</span>
                              </button>
                              <button
                                type="button"
                                className="dropdown-item"
                                onClick={() => handleOpenShare('partners', p)}
                              >
                                <Share2 size={14} />
                                <span>Share Contact</span>
                              </button>
                              <button
                                type="button"
                                className="dropdown-item"
                                onClick={() => handleDownloadVCard('partners', p)}
                              >
                                <Download size={14} />
                                <span>Download vCard</span>
                              </button>
                              <button
                                type="button"
                                className="dropdown-item"
                                disabled={isAnon}
                                onClick={() => handleTogglePartnerStatus(p)}
                              >
                                <Check size={14} />
                                <span>{isActive ? 'Mark Inactive' : 'Mark Active'}</span>
                              </button>
                              <button
                                type="button"
                                className="dropdown-item"
                                disabled={isAnon}
                                onClick={() => handleOpenAnonymise('partners', p)}
                              >
                                <ShieldAlert size={14} />
                                <span>Anonymise</span>
                              </button>
                              <div className="dropdown-divider" />
                              <button
                                type="button"
                                className="dropdown-item danger"
                                onClick={() => handleDeletePartner(p)}
                              >
                                <Trash2 size={14} />
                                <span>Delete Partner</span>
                              </button>
                            </Dropdown>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {viewMode === 'grid' && totalPartnerPages > 1 && (
            <div className="studio-pagination-bar" style={{ marginTop: '16px' }}>
              <div className="studio-pagination-info">
                Showing <strong>{(safePartnerPage - 1) * PARTNERS_PER_PAGE + 1}</strong> –{' '}
                <strong>{Math.min(safePartnerPage * PARTNERS_PER_PAGE, partners.length)}</strong> of{' '}
                <strong>{partners.length}</strong> partners
              </div>
              <div className="studio-pagination-controls">
                <button
                  type="button"
                  className="studio-page-btn"
                  disabled={safePartnerPage <= 1}
                  onClick={() => setPartnerPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="studio-page-current">
                  Page {safePartnerPage} of {totalPartnerPages}
                </span>
                <button
                  type="button"
                  className="studio-page-btn"
                  disabled={safePartnerPage >= totalPartnerPages}
                  onClick={() => setPartnerPage((p) => Math.min(totalPartnerPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          TAB 3: EMPLOYEES & STAFF
          ========================================================================= */}
      {activeTab === 'employees' && (
        <>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '50px', color: '#7B6F62' }}>Loading staff employees from database...</div>
          ) : employees.length === 0 ? (
            <div className="directory-empty-card">
              <div className="directory-empty-icon">
                <Briefcase size={32} />
              </div>
              <h3 className="directory-empty-title">No Employees Found</h3>
              <p className="directory-empty-desc">
                Manage internal architects, designers, draftsmen, and site engineers with employment history and user links.
              </p>
              <Button
                variant="primary"
                size="md"
                icon={Plus}
                onClick={handleOpenCreateEmployee}
              >
                Add First Employee
              </Button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="directory-grid">
              {employees.map((emp) => {
                const phone = getPrimaryPhone(emp);
                const isAnon = Boolean(emp.isAnonymised);
                const desigName = emp.designationId?.name || 'Staff';
                const isLinked = Boolean(emp.userId);

                return (
                  <div key={emp._id || emp.id} className={`directory-entry-card ${isAnon ? 'anonymised' : ''}`}>
                    <div className="card-top-row">
                      <div className="card-title-group">
                        <div className="card-avatar sage">
                          {emp.name ? emp.name[0]?.toUpperCase() : 'E'}
                        </div>
                        <div className="card-name-wrap">
                          <span className="card-code">{emp.code || 'EMP-0000'}</span>
                          <span className="card-name">{emp.name}</span>
                        </div>
                      </div>

                      <div className="card-badges-row">
                        <span className={`status-pill ${isAnon ? 'anonymised' : emp.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                          {isAnon ? 'Anonymised' : emp.status || 'ACTIVE'}
                        </span>
                        <span className="status-pill active" style={{ fontSize: '11px' }}>
                          {emp.employmentType || 'FULL_TIME'}
                        </span>
                      </div>
                    </div>

                    <div className="card-meta-list">
                      <div className="meta-item">
                        <Briefcase size={13} />
                        <span><strong>{desigName}</strong></span>
                      </div>

                      {emp.workEmail && (
                        <div className="meta-item">
                          <Mail size={13} />
                          <a href={`mailto:${emp.workEmail}`} className="meta-link">{emp.workEmail}</a>
                        </div>
                      )}

                      {phone && (
                        <div className="meta-item">
                          <Phone size={13} />
                          <span>{phone.number}</span>
                        </div>
                      )}

                      {emp.city && (
                        <div className="meta-item">
                          <MapPin size={13} />
                          <span>{emp.city}</span>
                        </div>
                      )}

                      <div className="meta-item" style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px solid #E8E3DB' }}>
                        <UserCheck size={13} color={isLinked ? '#2E7D32' : '#7B6F62'} />
                        {isLinked ? (
                          <span style={{ color: '#2E7D32', fontSize: '12px', fontWeight: 600 }}>Linked to App User</span>
                        ) : (
                          <span style={{ color: '#7B6F62', fontSize: '12px' }}>Unlinked Account</span>
                        )}
                      </div>
                    </div>

                    <div className="card-actions-row">
                      <div className="card-action-btn-group">
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Share Contact"
                          onClick={() => handleOpenShare('employees', emp)}
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-btn-subtle"
                          title="Edit Employee"
                          disabled={isAnon}
                          onClick={() => handleOpenEditEmployee(emp)}
                        >
                          <Edit2 size={14} />
                        </button>
                      </div>

                      <Dropdown
                        align="right"
                        trigger={
                          <button
                            type="button"
                            className="action-btn-subtle"
                            title="More employee actions"
                            aria-label="More employee actions"
                          >
                            <MoreVertical size={14} />
                          </button>
                        }
                      >
                        {isLinked ? (
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => handleUnlinkUser(emp)}
                          >
                            <Unlink size={14} className="dropdown-item-icon" />
                            <span>Unlink User Account</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="dropdown-item"
                              onClick={() => handleOpenUserLink(emp)}
                            >
                              <Link size={14} className="dropdown-item-icon" />
                              <span>Link App User</span>
                            </button>
                            {emp.workEmail && (
                              <button
                                type="button"
                                className="dropdown-item"
                                onClick={() => handleInviteEmployee(emp)}
                              >
                                <Send size={14} className="dropdown-item-icon" />
                                <span>Invite to Workspace</span>
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleDownloadVCard('employees', emp)}
                        >
                          <Download size={14} className="dropdown-item-icon" />
                          <span>Download vCard (.vcf)</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          disabled={isAnon}
                          onClick={() => handleToggleEmployeeStatus(emp)}
                        >
                          <Check size={14} className="dropdown-item-icon" />
                          <span>{emp.status === 'ACTIVE' ? 'Mark Former' : 'Mark Active'}</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          disabled={isAnon}
                          onClick={() => handleOpenAnonymise('employees', emp)}
                        >
                          <ShieldAlert size={14} className="dropdown-item-icon" />
                          <span>Anonymise (GDPR)</span>
                        </button>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleDeleteEmployee(emp)}
                        >
                          <Trash2 size={14} className="dropdown-item-icon" />
                          <span>Delete Employee</span>
                        </button>
                      </Dropdown>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="directory-table-wrap">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name & Designation</th>
                    <th>Type</th>
                    <th>Contact</th>
                    <th>App User Link</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => {
                    const phone = getPrimaryPhone(emp);
                    const isAnon = Boolean(emp.isAnonymised);
                    const desigName = emp.designationId?.name || 'Staff';
                    const isLinked = Boolean(emp.userId);

                    return (
                      <tr key={emp._id || emp.id}>
                        <td><span className="card-code">{emp.code}</span></td>
                        <td>
                          <strong>{emp.name}</strong>
                          <div style={{ fontSize: '11px', color: '#7B6F62' }}>{desigName}</div>
                        </td>
                        <td>
                          <span className="status-pill active" style={{ fontSize: '11px' }}>
                            {emp.employmentType}
                          </span>
                        </td>
                        <td>
                          {emp.workEmail && <div>{emp.workEmail}</div>}
                          {phone && <div style={{ fontSize: '12px', color: '#7B6F62' }}>{phone.number}</div>}
                        </td>
                        <td>
                          {isLinked ? (
                            <span style={{ color: '#2E7D32', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <UserCheck size={12} /> Linked
                            </span>
                          ) : (
                            <span style={{ color: '#7B6F62', fontSize: '12px' }}>Unlinked</span>
                          )}
                        </td>
                        <td>
                          <span className={`status-pill ${isAnon ? 'anonymised' : emp.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                            {isAnon ? 'Anonymised' : emp.status || 'ACTIVE'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="card-action-btn-group" style={{ justifyContent: 'flex-end' }}>
                            <button type="button" className="action-btn-subtle" title="Share" onClick={() => handleOpenShare('employees', emp)}>
                              <Share2 size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle" title="Download vCard" onClick={() => handleDownloadVCard('employees', emp)}>
                              <Download size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle" title="Edit" disabled={isAnon} onClick={() => handleOpenEditEmployee(emp)}>
                              <Edit2 size={13} />
                            </button>
                            <button type="button" className="action-btn-subtle danger" title="Delete" onClick={() => handleDeleteEmployee(emp)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          TAB 4: PROJECT DIRECTORY & ACVC PARTNERS
          ========================================================================= */}
      {activeTab === 'projects' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Project Selector Bar */}
          <div className="directory-project-selector-bar">
            <div className="project-select-label-wrap">
              <FolderKanban size={16} className="project-select-icon" />
              <span className="project-select-label">Select Project:</span>
            </div>
            <div className="project-select-dropdown-wrap">
              <Select
                value={selectedProjectId}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  fetchProjectDetailsAndPartners(e.target.value);
                }}
                options={projectsList.map((p) => ({
                  value: p._id || p.id,
                  label: p.name,
                  sublabel: p.code ? `[${p.code}]` : null
                }))}
                placeholder="Choose a project..."
              />
            </div>

            <Button
              variant="secondary"
              size="md"
              icon={Share2}
              onClick={() => handleShareProjectSite('whatsapp')}
              className="project-share-btn"
            >
              Share Site Details (WhatsApp)
            </Button>
          </div>

          {/* Project Overview Cards */}
          <div className="project-link-cards-grid">
            {/* Linked Client Card */}
            <div className="directory-entry-card project-linked-client-card">
              <div className="card-top-row">
                <div className="card-title-group">
                  <div className="card-avatar gold">
                    <Users size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#1E1A17' }}>Project Linked Client</h3>
                    <p style={{ margin: 0, fontSize: '12px', color: '#7B6F62' }}>Synced client snapshot & site coordinates</p>
                  </div>
                </div>

                {projectDetails?.clientRef && (
                  <button
                    type="button"
                    className="action-btn-subtle danger"
                    title="Unlink Client"
                    onClick={handleUnlinkClientFromProject}
                  >
                    <Unlink size={14} />
                  </button>
                )}
              </div>

              {projectDetails?.client?.name ? (
                <div className="linked-client-body">
                  <div className="card-meta-list" style={{ marginTop: '12px' }}>
                    <div className="meta-item" style={{ paddingBottom: '4px', borderBottom: '1px solid #EAE5DE' }}>
                      <span style={{ fontSize: '15px', fontWeight: 600, color: '#1E1A17' }}>{projectDetails.client.name}</span>
                      <span className="linked-client-tag">
                        {projectDetails?.clientRef ? 'Linked Client' : 'Snapshot Only'}
                      </span>
                    </div>
                    {projectDetails.client.phone && (
                      <div className="meta-item">
                        <Phone size={14} className="meta-icon" />
                        <span className="meta-val">{projectDetails.client.phone}</span>
                      </div>
                    )}
                    {projectDetails.client.email && (
                      <div className="meta-item">
                        <Mail size={14} className="meta-icon" />
                        <span className="meta-val">{projectDetails.client.email}</span>
                      </div>
                    )}
                    {projectDetails.site?.mapLink ? (
                      <div className="meta-item">
                        <MapPin size={14} className="meta-icon" />
                        <a href={projectDetails.site.mapLink} target="_blank" rel="noreferrer" className="meta-link">
                          View Site on Maps <ExternalLink size={11} />
                        </a>
                      </div>
                    ) : (
                      <div className="meta-item" style={{ color: '#8C7E70', fontSize: '12px' }}>
                        <MapPin size={14} className="meta-icon" />
                        <span>Coordinates synced with project</span>
                      </div>
                    )}
                  </div>
                  {!projectDetails?.clientRef && (
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #EAE5DE', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label htmlFor="linkClientSelectOverride" style={{ fontSize: '12px', fontWeight: 600, color: '#665B4F' }}>
                        Link Directory Client (required for Client Portal)
                      </label>
                      <Select
                        id="linkClientSelectOverride"
                        placeholder="Choose Client to Link..."
                        options={clients.map((cl) => ({
                          value: cl._id || cl.id,
                          label: cl.name,
                          sublabel: cl.code || null
                        }))}
                        onChange={(e) => {
                          if (e.target.value) handleLinkClientToProject(e.target.value, true);
                        }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="linked-client-empty">
                  <p style={{ color: '#7B6F62', fontSize: '13px', margin: '0 0 12px' }}>
                    No directory client linked to this project yet.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                    <Select
                      id="linkClientSelect"
                      placeholder="Choose Client to Link..."
                      options={clients.map((cl) => ({
                        value: cl._id || cl.id,
                        label: cl.name,
                        sublabel: cl.code || null
                      }))}
                      onChange={(e) => {
                        if (e.target.value) handleLinkClientToProject(e.target.value, true);
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Associate ACVC Partner Card */}
            <div className="directory-entry-card associate-partner-card">
              <div className="card-top-row">
                <div className="card-title-group">
                  <div className="card-avatar stone">
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#1E1A17' }}>Associate ACVC Partner</h3>
                    <p style={{ margin: 0, fontSize: '12px', color: '#7B6F62' }}>Assign contractor, vendor or consultant to project</p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleAddPartnerToProject} className="associate-partner-form">
                <div className="partner-select-wrap">
                  <Select
                    value={assocPartnerForm.partnerId}
                    onChange={(e) => setAssocPartnerForm({ ...assocPartnerForm, partnerId: e.target.value })}
                    options={partners.map((p) => ({
                      value: p._id || p.id,
                      label: p.name,
                      sublabel: `${p.code ? `[${p.code}] ` : ''}${p.acvcCategoryId?.name || p.kind || 'Partner'}`
                    }))}
                    placeholder="-- Select ACVC Partner --"
                    required
                  />
                </div>

                <input
                  type="text"
                  className="form-input"
                  placeholder="Enter role on project"
                  value={assocPartnerForm.role}
                  onChange={(e) => setAssocPartnerForm({ ...assocPartnerForm, role: e.target.value })}
                />

                <input
                  type="text"
                  className="form-input"
                  placeholder="Optional site note or scope"
                  value={assocPartnerForm.note}
                  onChange={(e) => setAssocPartnerForm({ ...assocPartnerForm, note: e.target.value })}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  icon={Plus}
                  style={{ width: '100%', marginTop: '4px' }}
                >
                  Add Partner to Project
                </Button>
              </form>
            </div>
          </div>

          {/* Project Partners Roster List */}
          <div className="directory-entry-card">
            <h3 style={{ margin: '0 0 12px', fontSize: '16px' }}>Project Partners Roster ({projectPartners.length})</h3>
            {projectPartners.length === 0 ? (
              <p style={{ color: '#7B6F62', fontSize: '13px', margin: 0 }}>No ACVC partners associated with this project yet.</p>
            ) : (
              <div className="directory-table-wrap">
                <table className="directory-table">
                  <thead>
                    <tr>
                      <th>Partner</th>
                      <th>Category</th>
                      <th>Project Role</th>
                      <th>Note</th>
                      <th>Contact</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectPartners.map((pp) => {
                      const pData = pp.partnerId || pp.partner || {};
                      const pId = pData._id || pData.id || pp.partnerId;

                      const isEditing = editingProjPartnerId === pId;

                      return (
                        <tr key={pp._id || pId}>
                          <td>
                            <strong>{pData.name || 'Partner'}</strong>
                            <div className="card-code" style={{ fontSize: '11px' }}>{pData.code}</div>
                          </td>
                          <td>
                            <span className="status-pill active" style={{ fontSize: '11px' }}>
                              {pData.acvcCategoryId?.name || 'Partner'}
                            </span>
                          </td>
                          <td>
                            {isEditing ? (
                              <input
                                type="text"
                                className="form-input"
                                style={{ padding: '4px 8px', fontSize: '12px' }}
                                value={projPartnerEditForm.role}
                                onChange={(e) => setProjPartnerEditForm({ ...projPartnerEditForm, role: e.target.value })}
                                placeholder="Project role"
                              />
                            ) : (
                              pp.role || 'Partner'
                            )}
                          </td>
                          <td style={{ fontSize: '12px', color: '#7B6F62' }}>
                            {isEditing ? (
                              <input
                                type="text"
                                className="form-input"
                                style={{ padding: '4px 8px', fontSize: '12px' }}
                                value={projPartnerEditForm.note}
                                onChange={(e) => setProjPartnerEditForm({ ...projPartnerEditForm, note: e.target.value })}
                                placeholder="Site note"
                              />
                            ) : (
                              pp.note || '-'
                            )}
                          </td>
                          <td>
                            {pData.phones?.[0]?.number && (
                              <div style={{ fontSize: '12px' }}>{pData.phones[0].number}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="card-action-btn-group" style={{ justifyContent: 'flex-end' }}>
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    className="action-btn-subtle"
                                    title="Save Role & Note"
                                    onClick={() => handleSaveProjectPartnerEdit(pId)}
                                  >
                                    <Check size={13} color="#18794E" />
                                  </button>
                                  <button
                                    type="button"
                                    className="action-btn-subtle"
                                    title="Cancel Edit"
                                    onClick={() => setEditingProjPartnerId(null)}
                                  >
                                    <X size={13} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="action-btn-subtle"
                                  title="Edit Partner Role & Note"
                                  onClick={() => {
                                    setEditingProjPartnerId(pId);
                                    setProjPartnerEditForm({ role: pp.role || '', note: pp.note || '' });
                                  }}
                                >
                                  <Edit2 size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="action-btn-subtle danger"
                                title="Remove Partner from Project"
                                onClick={() => handleRemoveProjectPartner(pId)}
                              >
                                <Trash2 size={13} />
                              </button>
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
        </div>
      )}

      {/* =========================================================================
          MODAL: CREATE / EDIT CLIENT
          ========================================================================= */}
      {clientModalOpen && (
        <div className="directory-modal-overlay" onClick={() => setClientModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">{editingItem ? 'Edit Client' : 'Add New Client'}</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setClientModalOpen(false)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitClient} noValidate>
              <div className="directory-modal-body">
                <div className="form-grid-2">
                  <Select
                    label="Client Type *"
                    id="client-type-select"
                    icon={Tag}
                    value={clientForm.type}
                    onChange={(e) => setClientForm({ ...clientForm, type: e.target.value })}
                    options={[
                      { value: 'INDIVIDUAL', label: 'Individual Client' },
                      { value: 'COMPANY', label: 'Company / Corporate' }
                    ]}
                    required
                  />

                  <div className={`form-field ${clientErrors.name ? 'has-error' : ''}`}>
                    <label className="form-label"><span>Full Name <span className="required-indicator">*</span></span></label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><User size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter client full name"
                        value={clientForm.name}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, name: e.target.value });
                          clearModalError(setClientErrors, 'name');
                        }}
                        required
                      />
                    </div>
                    {clientErrors.name && <span className="dir-field-error">{clientErrors.name}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className={`form-field ${clientErrors.phone ? 'has-error' : ''}`}>
                    <label className="form-label"><span>Primary Phone <span className="required-indicator">*</span></span></label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Phone size={15} /></span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        className="form-input"
                        placeholder="Enter 10-digit mobile number"
                        value={clientForm.phone}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, phone: sanitizePhoneInput(e.target.value, 10) });
                          clearModalError(setClientErrors, 'phone');
                        }}
                        required
                      />
                    </div>
                    {clientErrors.phone && <span className="dir-field-error">{clientErrors.phone}</span>}
                    <label className={`dir-whatsapp-toggle ${clientForm.isWhatsApp ? 'is-checked' : ''}`}>
                      <input
                        type="checkbox"
                        checked={clientForm.isWhatsApp}
                        onChange={(e) => setClientForm({ ...clientForm, isWhatsApp: e.target.checked })}
                      />
                      <MessageCircle size={13} />
                      <span>Available on WhatsApp</span>
                    </label>
                  </div>

                  <div className={`form-field ${clientErrors.email ? 'has-error' : ''}`}>
                    <label className="form-label">Primary Email</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Mail size={15} /></span>
                      <input
                        type="email"
                        className="form-input"
                        placeholder="Enter email address"
                        value={clientForm.email}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, email: e.target.value });
                          clearModalError(setClientErrors, 'email');
                        }}
                      />
                    </div>
                    {clientErrors.email && <span className="dir-field-error">{clientErrors.email}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">Address (Line 1)</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><MapPin size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Street, Building, Flat"
                        value={clientForm.addressLine1}
                        onChange={(e) => setClientForm({ ...clientForm, addressLine1: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className={`form-field ${clientErrors.pincode ? 'has-error' : ''}`}>
                    <label className="form-label">City, State &amp; Pincode</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 90px', gap: '8px' }}>
                      <div className="dir-input-wrap">
                        <span className="dir-input-icon"><MapPin size={15} /></span>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="City"
                          value={clientForm.city}
                          onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })}
                        />
                      </div>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="State"
                        value={clientForm.state}
                        onChange={(e) => setClientForm({ ...clientForm, state: e.target.value })}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        className="form-input"
                        placeholder="Pincode"
                        value={clientForm.pincode}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) });
                          clearModalError(setClientErrors, 'pincode');
                        }}
                      />
                    </div>
                    {clientErrors.pincode && <span className="dir-field-error">{clientErrors.pincode}</span>}
                  </div>
                </div>

                <div className={`form-field ${clientErrors.mapLink ? 'has-error' : ''}`}>
                  <label className="form-label">Google Maps URL</label>
                  <div className="dir-input-wrap">
                    <span className="dir-input-icon"><MapPin size={15} /></span>
                    <input
                      type="url"
                      className="form-input"
                      placeholder="Enter Google Maps URL"
                      value={clientForm.mapLink}
                      onChange={(e) => {
                        setClientForm({ ...clientForm, mapLink: e.target.value });
                        clearModalError(setClientErrors, 'mapLink');
                      }}
                    />
                  </div>
                  {clientErrors.mapLink && <span className="dir-field-error">{clientErrors.mapLink}</span>}
                </div>

                <div className="form-grid-2">
                  <Select
                    label="Relationship Manager"
                    id="client-rm-select"
                    icon={UserCheck}
                    value={clientForm.relationshipManagerId}
                    onChange={(e) => setClientForm({ ...clientForm, relationshipManagerId: e.target.value })}
                    placeholder="-- Unassigned --"
                    options={[
                      { value: '', label: '-- Unassigned --' },
                      ...teamMembers.map((tm) => ({
                        value: tm._id || tm.id,
                        label: tm.name,
                        sublabel: tm.email
                      }))
                    ]}
                  />

                  <div className={`form-field ${clientErrors.gstNumber ? 'has-error' : ''}`}>
                    <label className="form-label">GST Number (Private)</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><FileText size={15} /></span>
                      <input
                        type="text"
                        maxLength={15}
                        className="form-input"
                        placeholder="Enter 15-character GSTIN"
                        value={clientForm.gstNumber}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, gstNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) });
                          clearModalError(setClientErrors, 'gstNumber');
                        }}
                      />
                    </div>
                    {clientErrors.gstNumber && <span className="dir-field-error">{clientErrors.gstNumber}</span>}
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">Private Notes & Requirements</label>
                  <textarea
                    className="form-textarea"
                    placeholder="Design preferences, consultation notes..."
                    value={clientForm.notes}
                    onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="directory-modal-footer">
                <Button variant="secondary" size="md" onClick={() => setClientModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="md">
                  {editingItem ? 'Save Changes' : 'Create Client'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: CREATE / EDIT ACVC PARTNER
          ========================================================================= */}
      {partnerModalOpen && (
        <div className="directory-modal-overlay" onClick={() => setPartnerModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">{editingItem ? 'Edit ACVC Partner' : 'Add ACVC Partner'}</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setPartnerModalOpen(false)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitPartner} noValidate>
              <div className="directory-modal-body">
                <div className="form-grid-2">
                  <Select
                    label="ACVC Category *"
                    id="partner-category-select"
                    icon={Tag}
                    value={partnerForm.acvcCategoryId}
                    onChange={(e) => {
                      setPartnerForm({ ...partnerForm, acvcCategoryId: e.target.value });
                      clearModalError(setPartnerErrors, 'acvcCategoryId');
                    }}
                    placeholder="Select Category"
                    options={acvcCategories.map((cat) => ({
                      value: cat._id || cat.id,
                      label: cat.name
                    }))}
                    error={partnerErrors.acvcCategoryId}
                    required
                  />

                  <div className={`form-field ${partnerErrors.name ? 'has-error' : ''}`}>
                    <label className="form-label"><span>Company / Partner Name <span className="required-indicator">*</span></span></label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Building2 size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter partner or firm name"
                        value={partnerForm.name}
                        onChange={(e) => {
                          setPartnerForm({ ...partnerForm, name: e.target.value });
                          clearModalError(setPartnerErrors, 'name');
                        }}
                        required
                      />
                    </div>
                    {partnerErrors.name && <span className="dir-field-error">{partnerErrors.name}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className={`form-field ${partnerErrors.phone ? 'has-error' : ''}`}>
                    <div className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <label htmlFor="partner-phone-input"><span>Primary Phone <span className="required-indicator">*</span></span></label>
                      <label
                        className={`dir-whatsapp-toggle ${partnerForm.isWhatsApp ? 'is-checked' : ''}`}
                        style={{ padding: '2px 8px', fontSize: '11.5px', margin: 0 }}
                      >
                        <input
                          type="checkbox"
                          checked={partnerForm.isWhatsApp}
                          onChange={(e) => setPartnerForm({ ...partnerForm, isWhatsApp: e.target.checked })}
                        />
                        <MessageCircle size={12} />
                        <span>WhatsApp</span>
                      </label>
                    </div>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Phone size={15} /></span>
                      <input
                        id="partner-phone-input"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        className="form-input"
                        placeholder="Enter 10-digit mobile number"
                        value={partnerForm.phone}
                        onChange={(e) => {
                          setPartnerForm({ ...partnerForm, phone: sanitizePhoneInput(e.target.value, 10) });
                          clearModalError(setPartnerErrors, 'phone');
                        }}
                        required
                      />
                    </div>
                    {partnerErrors.phone && <span className="dir-field-error">{partnerErrors.phone}</span>}
                  </div>

                  <div className={`form-field ${partnerErrors.email ? 'has-error' : ''}`}>
                    <label className="form-label">Official Email</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Mail size={15} /></span>
                      <input
                        type="email"
                        className="form-input"
                        placeholder="Enter email address"
                        value={partnerForm.email}
                        onChange={(e) => {
                          setPartnerForm({ ...partnerForm, email: e.target.value });
                          clearModalError(setPartnerErrors, 'email');
                        }}
                      />
                    </div>
                    {partnerErrors.email && <span className="dir-field-error">{partnerErrors.email}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">City</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><MapPin size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter operating cities"
                        value={partnerForm.city}
                        onChange={(e) => setPartnerForm({ ...partnerForm, city: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className={`form-field ${partnerErrors.website ? 'has-error' : ''}`}>
                    <label className="form-label">Website</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Globe size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter website URL"
                        value={partnerForm.website}
                        onChange={(e) => {
                          setPartnerForm({ ...partnerForm, website: e.target.value });
                          clearModalError(setPartnerErrors, 'website');
                        }}
                      />
                    </div>
                    {partnerErrors.website && <span className="dir-field-error">{partnerErrors.website}</span>}
                  </div>
                </div>

                <div className={`form-field ${partnerErrors.mapLink ? 'has-error' : ''}`}>
                  <label className="form-label">Google Maps URL</label>
                  <div className="dir-input-wrap">
                    <span className="dir-input-icon"><MapPin size={15} /></span>
                    <input
                      type="url"
                      className="form-input"
                      placeholder="Enter Google Maps URL"
                      value={partnerForm.mapLink}
                      onChange={(e) => {
                        setPartnerForm({ ...partnerForm, mapLink: e.target.value });
                        clearModalError(setPartnerErrors, 'mapLink');
                      }}
                    />
                  </div>
                  {partnerErrors.mapLink && <span className="dir-field-error">{partnerErrors.mapLink}</span>}
                </div>

                <div className="form-field">
                  <label className="form-label">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Layers size={14} color="#8C7F70" /> Associated Trades (Optional)
                    </span>
                    {partnerForm.tradeIds.length > 0 && (
                      <span className="dir-trades-count">{partnerForm.tradeIds.length} selected</span>
                    )}
                  </label>
                  <div className="dir-trades-box">
                    {trades.length === 0 ? (
                      <span style={{ fontSize: '12.5px', color: '#8C7F70' }}>No trade categories configured yet.</span>
                    ) : (
                      <div className="dir-trades-grid">
                        {trades.map((tr) => {
                          const trId = tr._id || tr.id;
                          const isSelected = partnerForm.tradeIds.includes(trId);
                          return (
                            <button
                              key={trId}
                              type="button"
                              className={`dir-trade-chip ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => {
                                const next = isSelected
                                  ? partnerForm.tradeIds.filter((id) => id !== trId)
                                  : [...partnerForm.tradeIds, trId];
                                setPartnerForm({ ...partnerForm, tradeIds: next });
                              }}
                            >
                              {isSelected && <Check size={13} strokeWidth={2.5} />}
                              <span>{tr.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="directory-modal-footer">
                <Button variant="secondary" size="md" onClick={() => setPartnerModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="md">
                  {editingItem ? 'Save Changes' : 'Register Partner'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: CREATE / EDIT EMPLOYEE
          ========================================================================= */}
      {employeeModalOpen && (
        <div className="directory-modal-overlay" onClick={() => setEmployeeModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">{editingItem ? 'Edit Employee' : 'Add Staff Employee'}</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setEmployeeModalOpen(false)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitEmployee} noValidate>
              <div className="directory-modal-body">
                <div className="form-grid-2">
                  <div className={`form-field ${employeeErrors.name ? 'has-error' : ''}`}>
                    <label className="form-label"><span>Full Name <span className="required-indicator">*</span></span></label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><User size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter employee full name"
                        value={employeeForm.name}
                        onChange={(e) => {
                          setEmployeeForm({ ...employeeForm, name: e.target.value });
                          clearModalError(setEmployeeErrors, 'name');
                        }}
                        required
                      />
                    </div>
                    {employeeErrors.name && <span className="dir-field-error">{employeeErrors.name}</span>}
                  </div>

                  <Select
                    label="Employment Type *"
                    id="emp-type-select"
                    icon={Briefcase}
                    value={employeeForm.employmentType}
                    onChange={(e) => setEmployeeForm({ ...employeeForm, employmentType: e.target.value })}
                    options={[
                      { value: 'FULL_TIME', label: 'Full Time' },
                      { value: 'PART_TIME', label: 'Part Time' },
                      { value: 'INTERN', label: 'Intern' },
                      { value: 'CONTRACT', label: 'Contractor' }
                    ]}
                    required
                  />
                </div>

                <div className="form-grid-2">
                  <Select
                    label="Designation"
                    id="emp-designation-select"
                    icon={Tag}
                    value={employeeForm.designationId}
                    onChange={(e) => setEmployeeForm({ ...employeeForm, designationId: e.target.value })}
                    placeholder="-- Select Designation --"
                    options={[
                      { value: '', label: '-- Select Designation --' },
                      ...designations.map((d) => ({
                        value: d._id || d.id,
                        label: d.name
                      }))
                    ]}
                  />

                  <div className={`form-field ${employeeErrors.workEmail ? 'has-error' : ''}`}>
                    <label className="form-label">Work Email</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Mail size={15} /></span>
                      <input
                        type="email"
                        className="form-input"
                        placeholder="Enter work email address"
                        value={employeeForm.workEmail}
                        onChange={(e) => {
                          setEmployeeForm({ ...employeeForm, workEmail: e.target.value });
                          clearModalError(setEmployeeErrors, 'workEmail');
                        }}
                      />
                    </div>
                    {employeeErrors.workEmail && <span className="dir-field-error">{employeeErrors.workEmail}</span>}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className={`form-field ${employeeErrors.phone ? 'has-error' : ''}`}>
                    <label className="form-label">Phone Number</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Phone size={15} /></span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        className="form-input"
                        placeholder="Enter 10-digit mobile number"
                        value={employeeForm.phone}
                        onChange={(e) => {
                          setEmployeeForm({ ...employeeForm, phone: sanitizePhoneInput(e.target.value, 10) });
                          clearModalError(setEmployeeErrors, 'phone');
                        }}
                      />
                    </div>
                    {employeeErrors.phone && <span className="dir-field-error">{employeeErrors.phone}</span>}
                  </div>

                  <div className="form-field">
                    <label className="form-label">City</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><MapPin size={15} /></span>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter city"
                        value={employeeForm.city}
                        onChange={(e) => setEmployeeForm({ ...employeeForm, city: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">Date of Joining</label>
                    <div className="dir-input-wrap">
                      <span className="dir-input-icon"><Calendar size={15} /></span>
                      <input
                        type="date"
                        className="form-input"
                        value={employeeForm.dateOfJoining}
                        onChange={(e) => setEmployeeForm({ ...employeeForm, dateOfJoining: e.target.value })}
                      />
                    </div>
                  </div>

                  <Select
                    label="Reports To (Supervisor)"
                    id="emp-supervisor-select"
                    icon={UserCheck}
                    value={employeeForm.reportsToEmployeeId}
                    onChange={(e) => setEmployeeForm({ ...employeeForm, reportsToEmployeeId: e.target.value })}
                    placeholder="-- None (Reports to Principal) --"
                    options={[
                      { value: '', label: '-- None (Reports to Principal) --' },
                      ...employees
                        .filter((em) => (editingItem ? (em._id || em.id) !== (editingItem._id || editingItem.id) : true))
                        .map((em) => ({
                          value: em._id || em.id,
                          label: em.name,
                          sublabel: em.code
                        }))
                    ]}
                  />
                </div>

                <div className={`form-field ${(employeeErrors.emergencyName || employeeErrors.emergencyPhone) ? 'has-error' : ''}`}>
                  <label className="form-label">Emergency Contact</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Name"
                      value={employeeForm.emergencyName}
                      onChange={(e) => {
                        setEmployeeForm({ ...employeeForm, emergencyName: e.target.value });
                        clearModalError(setEmployeeErrors, 'emergencyName');
                      }}
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Relation"
                      value={employeeForm.emergencyRelation}
                      onChange={(e) => setEmployeeForm({ ...employeeForm, emergencyRelation: e.target.value })}
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      className="form-input"
                      placeholder="10-digit phone"
                      value={employeeForm.emergencyPhone}
                      onChange={(e) => {
                        setEmployeeForm({ ...employeeForm, emergencyPhone: sanitizePhoneInput(e.target.value, 10) });
                        clearModalError(setEmployeeErrors, 'emergencyPhone');
                      }}
                    />
                  </div>
                  {(employeeErrors.emergencyName || employeeErrors.emergencyPhone) && (
                    <span className="dir-field-error">
                      {employeeErrors.emergencyName || employeeErrors.emergencyPhone}
                    </span>
                  )}
                </div>
              </div>

              <div className="directory-modal-footer">
                <Button variant="secondary" size="md" onClick={() => setEmployeeModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="md">
                  {editingItem ? 'Save Changes' : 'Create Employee'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: USER ACCOUNT LINKING
          ========================================================================= */}
      {userLinkModalOpen && editingItem && (
        <div className="directory-modal-overlay" onClick={() => setUserLinkModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">Link App User Account</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setUserLinkModalOpen(false)} aria-label="Close modal"><X size={16} /></button>
            </div>

            <div className="directory-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: '#7B6F62' }}>
                Connecting employee <strong>{editingItem.name}</strong> to their active software user profile allows them to view assignments, time logs, and project chat directly.
              </p>

              {linkSuggestions.length > 0 && (
                <div>
                  <h4 style={{ margin: '12px 0 6px', fontSize: '13px' }}>Suggested Candidates</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {linkSuggestions.map((sug) => (
                      <div
                        key={sug._id || sug.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          background: '#FAF8F5',
                          borderRadius: '8px',
                          border: '1px solid #E8E3DB'
                        }}
                      >
                        <div>
                          <strong>{sug.name}</strong> ({sug.email})
                          <div style={{ fontSize: '11px', color: '#7B6F62' }}>Score: {sug.score || 100}% Match</div>
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleLinkUser(sug._id || sug.id)}
                        >
                          Link User
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '12px' }}>
                <Select
                  label="Or Select from All Active Users"
                  id="link-user-select"
                  value={selectedUserIdToLink}
                  onChange={(e) => setSelectedUserIdToLink(e.target.value)}
                  placeholder="-- Choose User Account --"
                  options={[
                    { value: '', label: '-- Choose User Account --' },
                    ...teamMembers.map((tm) => ({
                      value: tm._id || tm.id,
                      label: tm.name,
                      sublabel: tm.email
                    }))
                  ]}
                />
              </div>
            </div>

            <div className="directory-modal-footer">
              <Button variant="secondary" size="md" onClick={() => setUserLinkModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!selectedUserIdToLink}
                onClick={() => handleLinkUser(selectedUserIdToLink)}
              >
                Link Selected User
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: CONTACT SHARING & FORMATTED EXPORT
          ========================================================================= */}
      {shareModalOpen && activeShareTarget && (
        <div className="directory-modal-overlay" onClick={() => setShareModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">Share Contact Information</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setShareModalOpen(false)} aria-label="Close modal"><X size={16} /></button>
            </div>

            <div className="directory-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: '#7B6F62' }}>
                Share <strong>{activeShareTarget.item.name}</strong> ({activeShareTarget.item.code}) via instant messaging, email or vCard 3.0:
              </p>

              <div className="share-channels-grid">
                <button
                  type="button"
                  className="share-channel-btn whatsapp"
                  onClick={() => handleShareChannel('whatsapp')}
                >
                  <Share2 size={22} />
                  <span>WhatsApp</span>
                </button>

                <button
                  type="button"
                  className="share-channel-btn"
                  onClick={() => handleShareChannel('email')}
                >
                  <Mail size={22} />
                  <span>Email</span>
                </button>

                <button
                  type="button"
                  className="share-channel-btn"
                  onClick={() => handleShareChannel('sms')}
                >
                  <Phone size={22} />
                  <span>SMS</span>
                </button>

                <button
                  type="button"
                  className="share-channel-btn"
                  onClick={() => handleShareChannel('text')}
                >
                  <Copy size={22} />
                  <span>Format Text</span>
                </button>
              </div>

              {shareResult?.formattedText && (
                <div style={{ marginTop: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <label className="form-label">Formatted Contact Card</label>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={copiedText ? Check : Copy}
                      onClick={handleCopyShareText}
                    >
                      {copiedText ? 'Copied!' : 'Copy to Clipboard'}
                    </Button>
                  </div>
                  <pre
                    style={{
                      background: '#FAF8F5',
                      border: '1px solid #E8E3DB',
                      borderRadius: '10px',
                      padding: '14px',
                      fontSize: '12px',
                      whiteSpace: 'pre-wrap',
                      maxHeight: '160px',
                      overflowY: 'auto'
                    }}
                  >
                    {shareResult.formattedText}
                  </pre>
                </div>
              )}
            </div>

            <div className="directory-modal-footer">
              <Button
                variant="secondary"
                size="md"
                icon={Download}
                onClick={() => handleDownloadVCard(activeShareTarget.kind, activeShareTarget.item)}
              >
                Download vCard (.vcf)
              </Button>
              <Button variant="primary" size="md" onClick={() => setShareModalOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: CSV BULK IMPORT
          ========================================================================= */}
      {importModalOpen && (
        <div className="directory-modal-overlay" onClick={() => setImportModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <h2 className="directory-modal-title">Bulk Import {activeTab.toUpperCase()} via CSV</h2>
              <button type="button" className="action-btn-subtle" onClick={() => setImportModalOpen(false)} aria-label="Close modal"><X size={16} /></button>
            </div>

            <div className="directory-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: '#7B6F62' }}>
                Upload a structured CSV file. Sequence codes (e.g. CLT-0001) will be atomically generated gapless with formula injection defense.
              </p>

              <div
                className="import-dropzone"
                onClick={() => document.getElementById('csvFileInput').click()}
              >
                <Upload size={36} color="#B89A74" style={{ margin: '0 auto 10px' }} />
                <p style={{ margin: '0 0 4px', fontWeight: 600, fontSize: '14px', color: '#1E1A17' }}>
                  {importFile ? importFile.name : 'Click to select CSV file'}
                </p>
                <span style={{ fontSize: '12px', color: '#7B6F62' }}>Supports standard comma-separated format (max 1,000 rows)</span>
                <input
                  id="csvFileInput"
                  type="file"
                  accept=".csv"
                  style={{ display: 'none' }}
                  onChange={(e) => setImportFile(e.target.files[0])}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={importDryRun}
                    onChange={(e) => setImportDryRun(e.target.checked)}
                  />
                  Dry Run (Pre-validate data without writing to database)
                </label>

                <button
                  type="button"
                  className="meta-link"
                  style={{ fontSize: '12px', border: 'none', background: 'none', cursor: 'pointer' }}
                  onClick={handleDownloadTemplate}
                >
                  <Download size={12} /> Download Sample Template
                </button>
              </div>

              {importResult && (
                <div
                  style={{
                    background: importResult.success ? '#EBF7F0' : '#FDF2F0',
                    border: '1px solid #E8E3DB',
                    borderRadius: '10px',
                    padding: '14px',
                    fontSize: '12px'
                  }}
                >
                  <strong>{importResult.dryRun ? 'Dry Run Validation Results:' : 'Import Complete:'}</strong>
                  <div style={{ marginTop: '4px' }}>
                    Valid Rows: {importResult.validCount || 0} | Errors: {importResult.errorCount || 0}
                  </div>
                  {importResult.errors?.length > 0 && (
                    <ul style={{ margin: '6px 0 0', paddingLeft: '18px', color: '#C62828' }}>
                      {importResult.errors.slice(0, 5).map((err, idx) => (
                        <li key={idx}>Row {err.row}: {err.message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="directory-modal-footer">
              <Button variant="secondary" size="md" onClick={() => setImportModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!importFile || importing}
                loading={importing}
                onClick={handleExecuteImport}
              >
                {importDryRun ? 'Validate CSV' : 'Execute Import'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: GDPR ANONYMISATION
          ========================================================================= */}
      {anonymiseModalOpen && activeShareTarget && (
        <div className="directory-modal-overlay" onClick={() => setAnonymiseModalOpen(false)}>
          <div className="directory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header" style={{ background: '#FDF2F0' }}>
              <h2 className="directory-modal-title" style={{ color: '#C62828' }}>
                Irreversible GDPR Anonymisation
              </h2>
              <button type="button" className="action-btn-subtle" onClick={() => setAnonymiseModalOpen(false)} aria-label="Close modal"><X size={16} /></button>
            </div>

            <div className="directory-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: '#1E1A17' }}>
                Are you sure you want to anonymise record <strong>{activeShareTarget.item.name}</strong> ({activeShareTarget.item.code})?
              </p>
              <div
                style={{
                  background: '#FAF8F5',
                  border: '1px solid #E8E3DB',
                  borderRadius: '10px',
                  padding: '14px',
                  fontSize: '12px',
                  color: '#7B6F62'
                }}
              >
                <ul style={{ margin: 0, paddingLeft: '18px' }}>
                  <li>Name will be permanently overwritten to "Anonymised {activeShareTarget.kind}".</li>
                  <li>All phone numbers, emails, addresses, and private notes will be permanently erased.</li>
                  <li>Linked project client snapshots will be updated to anonymised placeholders.</li>
                  <li><strong>This action cannot be undone.</strong></li>
                </ul>
              </div>
            </div>

            <div className="directory-modal-footer">
              <Button variant="secondary" size="md" onClick={() => setAnonymiseModalOpen(false)}>
                Cancel
              </Button>
              <button
                type="button"
                className="btn btn-primary btn-md"
                style={{ background: '#C62828', borderColor: '#C62828' }}
                onClick={handleConfirmAnonymise}
              >
                Confirm Anonymise
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ACVC PARTNER DETAIL MODAL (Basic Detail, Quotation, Transaction, MOM, GFC)
          ========================================================================= */}
      {selectedPartnerDetail && (
        <div className="directory-modal-overlay" onClick={() => setSelectedPartnerDetail(null)}>
          <div className="directory-modal" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <div>
                <h2 className="directory-modal-title" style={{ margin: 0 }}>
                  {selectedPartnerDetail.name}
                </h2>
                <span style={{ fontSize: '12px', color: '#7B6F62' }}>
                  {selectedPartnerDetail.code || 'PTN'} • {selectedPartnerDetail.acvcCategoryId?.name || 'ACVC Partner'}
                </span>
              </div>
              <button type="button" className="action-btn-subtle" onClick={() => setSelectedPartnerDetail(null)} aria-label="Close modal"><X size={16} /></button>
            </div>

            <div style={{ display: 'flex', gap: '6px', padding: '10px 20px', borderBottom: '1px solid #E8E3DB', background: '#FAF8F5', flexWrap: 'wrap' }}>
              {[
                { id: 'basic', label: 'Basic Detail' },
                { id: 'vendor_portal', label: 'Vendor Portal' },
                { id: 'quotation', label: `Work Orders (${partnerWorkOrders.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`directory-tab-btn ${partnerDetailTab === t.id ? 'active' : ''}`}
                  style={{ padding: '6px 12px', fontSize: '12.5px' }}
                  onClick={() => setPartnerDetailTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="directory-modal-body" style={{ minHeight: '220px' }}>
              {partnerDetailTab === 'basic' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                  <div style={{ padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#7B6F62', fontWeight: 600 }}>PRIMARY PHONE</div>
                    <div style={{ fontSize: '13.5px', color: '#1E1A17', marginTop: '4px' }}>
                      {getPrimaryPhone(selectedPartnerDetail)?.number || '—'}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#7B6F62', fontWeight: 600 }}>EMAIL</div>
                    <div style={{ fontSize: '13.5px', color: '#1E1A17', marginTop: '4px' }}>
                      {getPrimaryEmail(selectedPartnerDetail) || '—'}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#7B6F62', fontWeight: 600 }}>ADDRESS</div>
                    <div style={{ fontSize: '13.5px', color: '#1E1A17', marginTop: '4px' }}>
                      {[selectedPartnerDetail.address?.line1, selectedPartnerDetail.address?.city, selectedPartnerDetail.address?.state].filter(Boolean).join(', ') || '—'}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#7B6F62', fontWeight: 600 }}>GST / TAX ID</div>
                    <div style={{ fontSize: '13.5px', color: '#1E1A17', marginTop: '4px' }}>
                      {selectedPartnerDetail.gstNumber || selectedPartnerDetail.taxId || '—'}
                    </div>
                  </div>
                  {selectedPartnerDetail.notes && (
                    <div style={{ gridColumn: '1 / -1', padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                      <div style={{ fontSize: '11px', color: '#7B6F62', fontWeight: 600 }}>NOTES</div>
                      <div style={{ fontSize: '13px', color: '#1E1A17', marginTop: '4px' }}>{selectedPartnerDetail.notes}</div>
                    </div>
                  )}
                </div>
              )}

              {partnerDetailTab === 'vendor_portal' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '12px', background: '#FAF8F5', border: '1px solid #E8E3DB', borderRadius: '10px' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1E1A17' }}>Vendor Portal Connect Codes</div>
                      <div style={{ fontSize: '12px', color: '#7B6F62' }}>
                        Generate an 8-character single-use code for {selectedPartnerDetail.name} to link their portal account.
                      </div>
                    </div>
                    <Button size="sm" variant="primary" icon={Plus} onClick={handleGenerateVendorCode} disabled={vendorPortalLoading}>
                      {vendorPortalLoading ? 'Generating...' : 'Generate 8-Char Code'}
                    </Button>
                  </div>

                  {latestVendorCode?.code && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '12px 14px', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '10px' }}>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#065F46', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          New Connect Code (Save / Share Now)
                        </div>
                        <code style={{ display: 'inline-block', marginTop: '4px', fontSize: '18px', fontWeight: 700, letterSpacing: '0.12em', color: '#064E3B' }}>
                          {latestVendorCode.code}
                        </code>
                        <div style={{ fontSize: '11.5px', color: '#047857', marginTop: '2px' }}>
                          For security, this code is hashed in the database and cannot be viewed again after closing this dialog.
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Copy}
                        onClick={() => {
                          if (navigator.clipboard?.writeText) navigator.clipboard.writeText(latestVendorCode.code);
                          showNotice(`Copied ${latestVendorCode.code}`, 'success');
                        }}
                      >
                        Copy Code
                      </Button>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#7B6F62', marginBottom: '6px', textTransform: 'uppercase' }}>
                      Issued Connect Codes ({vendorPortalCodes.length})
                    </div>
                    {vendorPortalLoading && vendorPortalCodes.length === 0 ? (
                      <div style={{ padding: '16px', textAlign: 'center', color: '#7B6F62', fontSize: '12.5px' }}>Loading connect codes...</div>
                    ) : vendorPortalCodes.length === 0 ? (
                      <div style={{ padding: '16px', textAlign: 'center', background: '#FAF8F5', border: '1px dashed #D9D1C5', borderRadius: '8px', color: '#7B6F62', fontSize: '12.5px' }}>
                        No connect codes issued yet. Click &ldquo;Generate 8-Char Code&rdquo; above.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {vendorPortalCodes.map((c, idx) => {
                          const cid = c._id || c.id;
                          const matchedLatest = latestVendorCode && cid && String(latestVendorCode.id) === String(cid) ? latestVendorCode.code : '';
                          const plainCode = c.code || c.rawCode || c.connectCode || matchedLatest || '';
                          const codeVal = plainCode || 'Hidden (shown once)';
                          const status = String(c.status || (c.usedAt ? 'USED' : 'ACTIVE')).toUpperCase();
                          const linkId = c.linkId || c.vendorLinkId || (c.link?._id || c.link?.id);
                          return (
                            <div key={cid || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '10px 12px', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '8px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <code style={{ fontWeight: 700, fontSize: plainCode ? '14px' : '11.5px', letterSpacing: plainCode ? '0.08em' : '0', background: '#F3EFE8', color: plainCode ? '#1E1A17' : '#7B6F62', padding: '3px 8px', borderRadius: '6px' }}>{codeVal}</code>
                                <span style={{ fontSize: '12px', color: status === 'ACTIVE' || status === 'UNUSED' ? '#18794E' : '#7B6F62', fontWeight: 600 }}>
                                  {status}
                                </span>
                                {c.expiresAt && (
                                  <span style={{ fontSize: '11.5px', color: '#8A7F73' }}>
                                    Exp: {new Date(c.expiresAt).toLocaleDateString('en-IN')}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                {plainCode && (
                                  <button
                                    type="button"
                                    className="action-btn-subtle"
                                    title="Copy code"
                                    onClick={() => {
                                      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(plainCode);
                                      showNotice(`Copied ${plainCode}`, 'success');
                                    }}
                                  >
                                    <Copy size={13} />
                                  </button>
                                )}
                                {status !== 'USED' && status !== 'REVOKED' && cid && (
                                  <Button size="sm" variant="secondary" onClick={() => handleRevokeVendorCode(cid)}>
                                    Revoke Code
                                  </Button>
                                )}
                                {linkId && (
                                  <Button size="sm" variant="secondary" onClick={() => handleRevokeVendorLink(linkId)}>
                                    Revoke Access
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {vendorPortalLinks.length > 0 && (
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#7B6F62', marginBottom: '6px', textTransform: 'uppercase' }}>
                        Active Portal Links ({vendorPortalLinks.length})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {vendorPortalLinks.map((lk, idx) => {
                          const lid = lk._id || lk.id;
                          return (
                            <div key={lid || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: '#FAF8F5', border: '1px solid #E5DFD5', borderRadius: '8px' }}>
                              <div style={{ fontSize: '12.5px' }}>
                                <strong>{lk.vendorEmail || lk.email || 'Connected Vendor'}</strong> · {lk.status || 'ACTIVE'}
                              </div>
                              <Button size="sm" variant="secondary" onClick={() => handleRevokeVendorLink(lid)}>
                                Revoke Access
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {partnerDetailTab === 'quotation' && (
                partnerWorkOrders.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', background: '#FAF8F5', border: '1px dashed #D9D1C5', borderRadius: '10px', color: '#7B6F62' }}>
                    <div style={{ fontWeight: 600, color: '#1E1A17', marginBottom: '6px' }}>
                      No Work Orders linked to {selectedPartnerDetail.name} yet
                    </div>
                    <div style={{ fontSize: '12.5px' }}>
                      Work Orders awarded via RFQs or created directly in a Project Quotations tab appear here.
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {partnerWorkOrders.map((wo, idx) => (
                      <div key={wo._id || wo.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: '#FAF8F5', border: '1px solid #E5DFD5', borderRadius: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px', color: '#1E1A17' }}>
                            {wo.workOrderNumber || wo.code || 'WO'} · {wo.title}
                          </div>
                          <div style={{ fontSize: '12px', color: '#7B6F62' }}>
                            Progress: {Number(wo.progressPercent ?? 0).toFixed(0)}% · Status: {wo.status || 'ISSUED'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {partnerDetailTab !== 'basic' && partnerDetailTab !== 'vendor_portal' && partnerDetailTab !== 'quotation' && (
                <div style={{ padding: '24px', textAlign: 'center', background: '#FAF8F5', border: '1px dashed #D9D1C5', borderRadius: '10px', color: '#7B6F62' }}>
                  <div style={{ fontWeight: 600, color: '#1E1A17', marginBottom: '6px' }}>
                    {partnerDetailTab.toUpperCase()} Records for {selectedPartnerDetail.name}
                  </div>
                  <div style={{ fontSize: '12.5px' }}>
                    Partner-linked {partnerDetailTab.toUpperCase()} documents and ledger entries are managed inside the linked Project Workspace tabs.
                  </div>
                </div>
              )}
            </div>

            <div className="directory-modal-footer">
              <Button variant="secondary" size="md" onClick={() => setSelectedPartnerDetail(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  const p = selectedPartnerDetail;
                  setSelectedPartnerDetail(null);
                  handleOpenEditPartner(p);
                }}
              >
                Edit Partner
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: CLIENT PORTAL CONNECT LINKS (Module M2.6)
          ========================================================================= */}
      {portalModalClient && (
        <div className="directory-modal-overlay" onClick={() => setPortalModalClient(null)}>
          <div className="directory-modal" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="directory-modal-header">
              <div>
                <h2 className="directory-modal-title">Client Portal Connect Links</h2>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#7B6F62' }}>
                  {portalModalClient.name} {portalModalClient.code ? `(${portalModalClient.code})` : ''}
                </p>
              </div>
              <button type="button" className="action-btn-subtle" onClick={() => setPortalModalClient(null)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>

            <div className="directory-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <form onSubmit={handlePreviewConnectCode} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}>
                  <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                    Link Client via 10-Char Connect Code
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter client connect code"
                    value={connectCodeInput}
                    onChange={(e) => setConnectCodeInput(e.target.value.toUpperCase())}
                  />
                </div>
                <Button type="submit" variant="primary" size="md" disabled={portalActionLoading || !connectCodeInput.trim()}>
                  Verify Code
                </Button>
              </form>

              {connectCodePreview && (
                <div style={{ padding: '12px', borderRadius: '8px', background: '#FAF8F5', border: '1px solid #D8CFC2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px', color: '#1E1A17' }}>
                      Verified Portal Account: {connectCodePreview.clientUser?.name || connectCodePreview.email || 'Client User'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#7B6F62' }}>
                      {connectCodePreview.clientUser?.email || connectCodePreview.message || 'Ready to bind active portal access.'}
                    </div>
                  </div>
                  <Button type="button" variant="primary" size="sm" disabled={portalActionLoading} onClick={handleClaimConnectCode}>
                    Activate Link
                  </Button>
                </div>
              )}

              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#1E1A17' }}>
                  Active &amp; Historical Links ({portalLinks.length})
                </h4>
                {portalLinksLoading ? (
                  <p style={{ fontSize: '12.5px', color: '#7B6F62', margin: 0 }}>Loading portal links...</p>
                ) : portalLinks.length === 0 ? (
                  <p style={{ fontSize: '12.5px', color: '#7B6F62', margin: 0 }}>
                    No client portal links bound yet. Ask the client for their Connect Code in Client Portal.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {portalLinks.map((lnk) => {
                      const lId = lnk._id || lnk.id;
                      const isRevoked = lnk.status === 'REVOKED';
                      return (
                        <div key={lId} style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #E8E3DB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: '#1E1A17' }}>
                              {lnk.clientUserId?.name || lnk.clientUser?.name || lnk.clientEmail || 'Linked Client Account'}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>
                              Status: <strong>{lnk.status || 'ACTIVE'}</strong>
                              {lnk.accessExpiresAt ? ` · Expires ${new Date(lnk.accessExpiresAt).toLocaleDateString()}` : ''}
                            </div>
                          </div>
                          {!isRevoked && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <input
                                type="date"
                                value={linkExpiryEdits[lId] || (lnk.expiresAt || lnk.accessExpiresAt ? new Date(lnk.expiresAt || lnk.accessExpiresAt).toISOString().slice(0, 10) : '')}
                                onChange={(e) => setLinkExpiryEdits((p) => ({ ...p, [lId]: e.target.value }))}
                                style={{
                                  border: '1px solid #D8CFC4',
                                  borderRadius: '6px',
                                  padding: '4px 6px',
                                  fontSize: '12px',
                                  color: '#1E1A17'
                                }}
                                title="Set portal link expiry date"
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={portalActionLoading || !linkExpiryEdits[lId]}
                                onClick={() => handleUpdatePortalLinkExpiry(lId)}
                              >
                                Save Expiry
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={portalActionLoading}
                                onClick={() => handleRevokePortalLink(lId)}
                              >
                                Revoke
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="directory-modal-footer">
              <Button variant="secondary" size="md" onClick={() => setPortalModalClient(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DirectoryPage;
