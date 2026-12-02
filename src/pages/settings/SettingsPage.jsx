import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/Button/Button';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { Modal } from '../../components/common/Modal/Modal';
import { MayurMehtaLogo } from '../../components/common/MayurMehtaLogo/MayurMehtaLogo';
import { companyService } from '../../services/companyService';
import { settingsService } from '../../services/settingsService';
import { masterService } from '../../services/masterService';
import { permissionService } from '../../services/permissionService';
import { teamService } from '../../services/teamService';
import { notificationService } from '../../services/notificationService';
import { projectService } from '../../services/projectService';
import { extractErrorMessage } from '../../utils/errorHandler';
import {
  extractPhoneDigits10,
  sanitizePhoneInput,
  formatPhoneE164India,
  validatePhone,
  validateGSTIN,
  validatePincode
} from '../../utils/validators';
import { useConfirm } from '../../context/ConfirmationContext';
import {
  Building2,
  Sliders,
  Layers,
  ShieldCheck,
  Upload,
  Trash2,
  Save,
  RotateCcw,
  Plus,
  AlertCircle,
  Lock,
  Unlock,
  Edit2,
  RefreshCw,
  Phone,
  MapPin,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  UserCheck,
  Bell,
  VolumeX,
  Mail,
  Search
} from 'lucide-react';
import './SettingsPage.css';

const COLOR_PRESETS = [
  '#7B6F62', '#B08D57', '#4A443E', '#2E2E2E',
  '#145E36', '#195280', '#C95F38', '#B5483A',
  '#8C3710', '#5A4C3D', '#9A8E7F', '#E8E3DB'
];

export function SettingsPage() {
  const confirm = useConfirm();
  const { company, user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profile';
  const initialUserId = searchParams.get('user');
  const [activeTab, setActiveTab] = useState(initialTab === 'branding' ? 'profile' : initialTab);
  const [notice, setNotice] = useState({ text: '', type: 'success' });

  // =========================================================================
  // 1. COMPANY PROFILE & BRANDING STATE
  // =========================================================================
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileErrors, setProfileErrors] = useState({});
  const [profileForm, setProfileForm] = useState({
    legalName: '',
    phone: '',
    gstNumber: '',
    timezone: 'Asia/Kolkata',
    address: {
      line1: '',
      line2: '',
      city: '',
      state: '',
      pincode: '',
      country: 'India'
    }
  });
  const [supportAccessEnabled, setSupportAccessEnabled] = useState(false);
  const [supportLoading, setSupportLoading] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoTimestamp, setLogoTimestamp] = useState(Date.now());
  const [logoBlobUrl, setLogoBlobUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    if (!profile?.branding?.hasLogo) {
      setLogoBlobUrl(null);
      return;
    }
    companyService.getLogoBlob()
      .then((blob) => {
        if (!active || !(blob instanceof Blob)) return;
        objectUrl = URL.createObjectURL(blob);
        setLogoBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setLogoBlobUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [profile?.branding?.hasLogo, logoTimestamp]);

  const showNotice = (text, type = 'success') => {
    setNotice({ text, type });
    setTimeout(() => setNotice({ text: '', type: 'success' }), 4500);
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const fetchProfile = async () => {
    setProfileLoading(true);
    try {
      const data = await companyService.getProfile();
      if (data) {
        setProfile(data);
        setSupportAccessEnabled(!!data.supportAccessEnabled);
        setProfileForm({
          legalName: data.legalName || '',
          phone: extractPhoneDigits10(data.phone || ''),
          gstNumber: data.gstNumber || '',
          timezone: data.timezone || 'Asia/Kolkata',
          address: {
            line1: data.address?.line1 || '',
            line2: data.address?.line2 || '',
            city: data.address?.city || '',
            state: data.address?.state || '',
            pincode: data.address?.pincode || '',
            country: data.address?.country || 'India'
          }
        });
        setProfileErrors({});
      }
    } catch (err) {
      console.warn('Company profile fetch notice:', err.message);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();

    const errs = {};
    const phoneErr = validatePhone(profileForm.phone, { label: 'Primary studio phone' });
    if (phoneErr) errs.phone = phoneErr;

    const pinErr = validatePincode(profileForm.address?.pincode);
    if (pinErr) errs.pincode = pinErr;

    const gstErr = validateGSTIN(profileForm.gstNumber);
    if (gstErr) errs.gstNumber = gstErr;

    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      showNotice(Object.values(errs)[0], 'error');
      return;
    }
    setProfileErrors({});

    setProfileSaving(true);
    try {
      const formattedPhone = formatPhoneE164India(profileForm.phone);
      const payload = {
        ...profileForm,
        legalName: profileForm.legalName?.trim() || undefined,
        phone: formattedPhone,
        gstNumber: profileForm.gstNumber?.trim() ? profileForm.gstNumber.trim().toUpperCase() : undefined,
        address: {
          ...profileForm.address,
          line1: profileForm.address?.line1?.trim() || undefined,
          city: profileForm.address?.city?.trim() || undefined,
          state: profileForm.address?.state?.trim() || undefined,
          pincode: profileForm.address?.pincode ? profileForm.address.pincode.replace(/\D/g, '').slice(0, 6) : undefined,
          country: profileForm.address?.country?.trim() || undefined
        }
      };

      const res = await companyService.updateProfile(payload);
      showNotice('Studio profile updated successfully.');
      if (res) setProfile((prev) => ({ ...prev, ...res }));
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to update studio profile'), 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleToggleSupportAccess = async () => {
    setSupportLoading(true);
    try {
      const nextState = !supportAccessEnabled;
      await companyService.toggleSupportAccess(nextState);
      setSupportAccessEnabled(nextState);
      showNotice(nextState ? 'Technical support access enabled.' : 'Technical support access revoked.');
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to update support access'), 'error');
    } finally {
      setSupportLoading(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      showNotice('Please upload a valid image (PNG, JPEG, or WEBP).', 'error');
      return;
    }
    if (file.size > 1 * 1024 * 1024) {
      showNotice('Logo file size exceeds 1MB limit.', 'error');
      return;
    }

    setLogoUploading(true);
    try {
      await companyService.uploadLogo(file);
      setLogoTimestamp(Date.now());
      showNotice('Studio logo uploaded successfully.');
      fetchProfile();
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to upload logo'), 'error');
    } finally {
      setLogoUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteLogo = async () => {
    const ok = await confirm({
      title: 'Remove Studio Logo?',
      message: 'Are you sure you want to remove the custom studio logo?',
      confirmText: 'Remove Logo',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await companyService.deleteLogo();
      setLogoTimestamp(Date.now());
      showNotice('Studio logo removed.');
      fetchProfile();
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to remove logo'), 'error');
    }
  };

  // =========================================================================
  // 2. COMPANY SETTINGS STATE (/api/v1/settings)
  // =========================================================================
  const [settingsGroups, setSettingsGroups] = useState([]);
  const [settingsValues, setSettingsValues] = useState({});
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const fetchSettings = async () => {
    setSettingsLoading(true);
    try {
      const [dataRes, flatRes] = await Promise.allSettled([
        settingsService.getSettings(),
        settingsService.getFlatValues()
      ]);

      if (dataRes.status === 'fulfilled' && dataRes.value?.groups) {
        setSettingsGroups(dataRes.value.groups);
        const initialVals = {};
        dataRes.value.groups.forEach((g) => {
          (g.settings || []).forEach((s) => {
            initialVals[s.key] = s.value !== undefined ? s.value : s.default;
          });
        });
        if (flatRes.status === 'fulfilled' && flatRes.value) {
          const flatMap = flatRes.value.values || flatRes.value;
          if (typeof flatMap === 'object') {
            Object.assign(initialVals, flatMap);
          }
        }
        setSettingsValues(initialVals);
      }
    } catch (err) {
      console.warn('Company settings fetch notice:', err.message);
    } finally {
      setSettingsLoading(false);
    }
  };

  const handleSettingChange = (key, val) => {
    setSettingsValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    try {
      await settingsService.updateSettings(settingsValues);
      showNotice('Studio preferences saved successfully.');
      fetchSettings();
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to save preferences'), 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  // =========================================================================
  // 3. MASTER CATEGORIES STATE (/api/v1/master/*)
  // =========================================================================
  const [masterTypes, setMasterTypes] = useState([]);
  const [selectedType, setSelectedType] = useState(null);
  const [masterItems, setMasterItems] = useState([]);
  const [masterLoading, setMasterLoading] = useState(false);
  const [masterSearch, setMasterSearch] = useState('');
  const [masterStatusFilter, setMasterStatusFilter] = useState('all');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState({ name: '', code: '', color: '#7B6F62' });
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [itemSaving, setItemSaving] = useState(false);

  const getMasterItemId = (item) => item?.id || item?._id;

  const suggestMasterCode = (label) => {
    const words = String(label || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.map((w) => w[0]).join('').slice(0, 4).toUpperCase();
  };

  const fetchMasterTypes = async () => {
    try {
      const types = await masterService.getMasterTypes();
      const list = Array.isArray(types) ? types : [];
      setMasterTypes(list);
      if (list.length > 0) {
        setSelectedType((prev) => list.find((t) => t.key === prev?.key) || list[0]);
      }
    } catch (err) {
      console.warn('Master types fetch notice:', err.message);
    }
  };

  const fetchMasterItems = async (typeKey) => {
    if (!typeKey) return;
    setMasterLoading(true);
    try {
      const items = await masterService.getItemsByType(typeKey, { includeInactive: true });
      setMasterItems(Array.isArray(items) ? items : []);
    } catch (err) {
      console.warn('Master items fetch notice:', err.message);
      setMasterItems([]);
    } finally {
      setMasterLoading(false);
    }
  };

  const handleOpenCreateItem = () => {
    setEditingItem(null);
    setCodeManuallyEdited(false);
    setItemForm({ name: '', code: '', color: '#7B6F62' });
    setItemModalOpen(true);
  };

  const handleOpenEditItem = (item) => {
    setEditingItem(item);
    setCodeManuallyEdited(true);
    setItemForm({
      name: item.name || '',
      code: item.code || '',
      color: item.color || '#7B6F62'
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!itemForm.name?.trim()) {
      showNotice('Item name is required', 'error');
      return;
    }
    setItemSaving(true);
    try {
      const editId = getMasterItemId(editingItem);
      if (editingItem && editId) {
        await masterService.updateItem(selectedType.key, editId, itemForm);
        showNotice(`Updated "${itemForm.name.trim()}" successfully.`);
      } else {
        await masterService.createItem(selectedType.key, itemForm);
        showNotice(`Created "${itemForm.name.trim()}" successfully.`);
      }
      setItemModalOpen(false);
      await Promise.all([fetchMasterItems(selectedType.key), fetchMasterTypes()]);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to save item'), 'error');
    } finally {
      setItemSaving(false);
    }
  };

  const handleDeleteItem = async (item) => {
    const itemId = getMasterItemId(item);
    if (!itemId) return;
    const ok = await confirm({
      title: 'Delete Item?',
      message: `Are you sure you want to delete "${item.name}"?`,
      confirmText: 'Delete Item',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await masterService.deleteItem(selectedType.key, itemId);
      showNotice(`Deleted "${item.name}".`);
      await Promise.all([fetchMasterItems(selectedType.key), fetchMasterTypes()]);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to delete item'), 'error');
    }
  };

  const handleToggleActiveItem = async (item) => {
    const itemId = getMasterItemId(item);
    if (!itemId) return;
    try {
      if (item.isActive) {
        await masterService.deactivateItem(selectedType.key, itemId);
        showNotice(`Deactivated "${item.name}".`);
      } else {
        await masterService.activateItem(selectedType.key, itemId);
        showNotice(`Activated "${item.name}".`);
      }
      await Promise.all([fetchMasterItems(selectedType.key), fetchMasterTypes()]);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to update item status'), 'error');
    }
  };

  const handleRestoreDefaults = async () => {
    const ok = await confirm({
      title: 'Restore Default Items?',
      message: `Restore default system items for ${selectedType.label}?`,
      confirmText: 'Restore Defaults',
      cancelText: 'Cancel',
      variant: 'primary'
    });
    if (!ok) return;

    try {
      await masterService.restoreDefaults(selectedType.key);
      showNotice(`Default items restored for ${selectedType.label}.`);
      await Promise.all([fetchMasterItems(selectedType.key), fetchMasterTypes()]);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to restore default items'), 'error');
    }
  };

  const handleReorderItem = async (index, direction) => {
    const newItems = [...masterItems];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setMasterItems(newItems);

    try {
      const orderedIds = newItems.map((item) => getMasterItemId(item)).filter(Boolean);
      await masterService.reorderItems(selectedType.key, orderedIds);
      showNotice('Order updated.');
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to reorder items'), 'error');
      fetchMasterItems(selectedType.key);
    }
  };

  // =========================================================================
  // 4. PERMISSIONS ENGINE STATE (/api/v1/permissions/*)
  // =========================================================================
  const [myPermissions, setMyPermissions] = useState(null);
  const [permModules, setPermModules] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userOverrides, setUserOverrides] = useState({});
  const [permLoading, setPermLoading] = useState(false);
  const [permSaving, setPermSaving] = useState(false);

  const fetchPermissionsData = async () => {
    setPermLoading(true);
    try {
      const [modulesRes, usersRes, myPermsRes] = await Promise.allSettled([
        permissionService.getModules(),
        teamService.getUsers(),
        permissionService.getMyPermissions()
      ]);

      if (modulesRes.status === 'fulfilled') {
        setPermModules(modulesRes.value || []);
      }
      if (myPermsRes.status === 'fulfilled') {
        setMyPermissions(myPermsRes.value || null);
      }
      if (usersRes.status === 'fulfilled') {
        const uList = usersRes.value?.users || [];
        setTeamUsers(uList);
        if (uList.length > 0 && !selectedUser) {
          const match = initialUserId ? uList.find((u) => u.id === initialUserId || u._id === initialUserId) : null;
          setSelectedUser(match || uList[0]);
        }
      }
    } catch (err) {
      console.warn('Permissions data fetch notice:', err.message);
    } finally {
      setPermLoading(false);
    }
  };

  const fetchUserPermissions = async (userId) => {
    if (!userId) return;
    try {
      const data = await permissionService.getUserPermissions(userId);
      const sourceList = (Array.isArray(data?.overrides) && data.overrides.length > 0)
        ? data.overrides
        : (Array.isArray(data?.effective) ? data.effective : (Array.isArray(data?.permissions) ? data.permissions : []));
      const overridesMap = {};
      sourceList.forEach((ov) => {
        if (!ov?.moduleKey) return;
        overridesMap[ov.moduleKey] = {
          actions: Array.isArray(ov.actions) ? ov.actions : [],
          dataScope: ov.dataScope || 'ALL'
        };
      });
      setUserOverrides(overridesMap);
    } catch (err) {
      console.warn('User permissions fetch notice:', err.message);
    }
  };

  const handleActionToggle = (moduleKey, action) => {
    const current = userOverrides[moduleKey] || { actions: [], dataScope: 'ALL' };
    const hasAction = current.actions.includes(action);
    const nextActions = hasAction
      ? current.actions.filter((a) => a !== action)
      : [...current.actions, action];

    setUserOverrides((prev) => ({
      ...prev,
      [moduleKey]: {
        ...current,
        actions: nextActions
      }
    }));
  };

  const handleScopeChange = (moduleKey, scope) => {
    const current = userOverrides[moduleKey] || { actions: [], dataScope: 'ALL' };
    setUserOverrides((prev) => ({
      ...prev,
      [moduleKey]: {
        ...current,
        dataScope: scope
      }
    }));
  };

  const handleSaveOverrides = async () => {
    const uid = selectedUser?.id || selectedUser?._id;
    if (!uid) return;
    setPermSaving(true);
    try {
      const overridesArray = Object.entries(userOverrides).map(([moduleKey, val]) => ({
        moduleKey,
        actions: val.actions || [],
        dataScope: val.dataScope || 'ALL'
      }));
      await permissionService.setUserPermissions(uid, overridesArray);
      showNotice(`Permissions updated for ${selectedUser.name}.`);
      fetchUserPermissions(uid);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to update permissions'), 'error');
    } finally {
      setPermSaving(false);
    }
  };

  const handleResetUserPerms = async () => {
    const uid = selectedUser?.id || selectedUser?._id;
    if (!uid) return;
    const ok = await confirm({
      title: 'Reset Permissions?',
      message: `Reset custom permissions for ${selectedUser.name} to role defaults?`,
      confirmText: 'Reset Defaults',
      cancelText: 'Cancel',
      variant: 'warning'
    });
    if (!ok) return;

    setPermSaving(true);
    try {
      await permissionService.resetUserPermissions(uid);
      showNotice(`Reset permissions for ${selectedUser.name} to role defaults.`);
      fetchUserPermissions(uid);
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to reset permissions'), 'error');
    } finally {
      setPermSaving(false);
    }
  };

  // =========================================================================
  // 5. NOTIFICATION PREFERENCES (Module M2.1: /settings/notifications/preferences)
  // =========================================================================
  const [notifPrefs, setNotifPrefs] = useState({
    emailEnabled: true,
    channels: { inApp: true, email: true },
    groups: {
      TASKS: { inApp: true, email: true },
      PROJECTS: { inApp: true, email: true },
      FILES: { inApp: true, email: false },
      BILLING: { inApp: true, email: true },
      TEAM: { inApp: true, email: true },
      SECURITY: { inApp: true, email: true },
      SYSTEM: { inApp: true, email: false }
    },
    mutedProjectIds: []
  });
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);
  const [liveProjects, setLiveProjects] = useState([]);

  const fetchNotifPrefs = async () => {
    setNotifLoading(true);
    try {
      const [prefs, projs] = await Promise.allSettled([
        notificationService.getPreferences(),
        projectService.getProjects({ limit: 100 })
      ]);
      if (prefs.status === 'fulfilled' && prefs.value) {
        setNotifPrefs((prev) => ({
          ...prev,
          ...prefs.value,
          groups: { ...prev.groups, ...(prefs.value.groups || {}) },
          mutedProjectIds: Array.isArray(prefs.value.mutedProjectIds) ? prefs.value.mutedProjectIds : []
        }));
      }
      if (projs.status === 'fulfilled' && projs.value) {
        const list = Array.isArray(projs.value) ? projs.value : (projs.value?.data || []);
        setLiveProjects(list);
      }
    } catch (err) {
      console.warn('Notification preferences fetch notice:', err);
    } finally {
      setNotifLoading(false);
    }
  };

  const handleSaveNotifPrefs = async () => {
    setNotifSaving(true);
    try {
      await notificationService.updatePreferences(notifPrefs);
      showNotice('Notification preferences saved successfully.');
    } catch (err) {
      showNotice(extractErrorMessage(err, 'Failed to update notification preferences'), 'error');
    } finally {
      setNotifSaving(false);
    }
  };

  // Sync tab with URL search parameter
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam === 'branding' ? 'profile' : tabParam);
    }
  }, [searchParams]);

  // Tab data fetching
  useEffect(() => {
    if (activeTab === 'profile') fetchProfile();
    else if (activeTab === 'settings') fetchSettings();
    else if (activeTab === 'master') fetchMasterTypes();
    else if (activeTab === 'permissions') fetchPermissionsData();
    else if (activeTab === 'notifications') fetchNotifPrefs();
  }, [activeTab]);

  useEffect(() => {
    if (selectedType?.key) {
      setMasterSearch('');
      setMasterStatusFilter('all');
      fetchMasterItems(selectedType.key);
    }
  }, [selectedType?.key]);

  useEffect(() => {
    const uid = selectedUser?.id || selectedUser?._id;
    if (uid) {
      fetchUserPermissions(uid);
    }
  }, [selectedUser]);

  // Filter out internal metadata or technical IDs from user-facing workspace preferences
  const isExtraOrInternalSetting = (s) => {
    if (!s || !s.key) return true;
    const k = String(s.key).toLowerCase();
    if (s.hidden || s.isInternal || s.readOnly) return true;
    if (k === '_id' || k === 'id' || k === 'companyid' || k === '__v') return true;
    if (k.endsWith('._id') || k.endsWith('.companyid') || k.endsWith('.createdat') || k.endsWith('.updatedat')) return true;
    if (k.startsWith('system.') || k.startsWith('_')) return true;
    return false;
  };

  const renderWorkingDaysSelector = (setting) => {
    const rawVal = settingsValues[setting.key] ?? setting.default;
    const currentDays = Array.isArray(rawVal)
      ? rawVal
      : typeof rawVal === 'string'
      ? rawVal.split(',').map((d) => d.trim().toUpperCase())
      : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    const DAYS = [
      { id: 'MON', label: 'Mon' },
      { id: 'TUE', label: 'Tue' },
      { id: 'WED', label: 'Wed' },
      { id: 'THU', label: 'Thu' },
      { id: 'FRI', label: 'Fri' },
      { id: 'SAT', label: 'Sat' },
      { id: 'SUN', label: 'Sun' }
    ];

    const toggleDay = (dayId) => {
      const next = currentDays.includes(dayId)
        ? currentDays.filter((d) => d !== dayId)
        : [...currentDays, dayId];

      const isString = typeof (setting.value ?? setting.default) === 'string';
      handleSettingChange(setting.key, isString ? next.join(',') : next);
    };

    return (
      <div className="working-days-pill-group">
        {DAYS.map((d) => {
          const isSelected = currentDays.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              className={`working-day-btn ${isSelected ? 'is-active' : ''}`}
              onClick={() => toggleDay(d.id)}
            >
              {d.label}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="settings-page-container">
      {/* Top Header */}
      <div className="settings-page-header">
        <div>
          <h1 className="settings-page-title">Studio Settings</h1>
          <p className="settings-page-subtitle">
            Manage your firm's identity, workspace preferences, lookups, and access controls.
          </p>
        </div>
        {profile?.companyCode && (
          <div className="settings-header-badges">
            <span className="settings-badge-code">
              Workspace: <strong>{profile.companyCode}</strong>
            </span>
            <span className="settings-badge-plan">
              {profile.plan || 'PAID'}
            </span>
          </div>
        )}
      </div>

      {/* Notice Banner */}
      {notice.text && (
        <div className={`settings-notice-banner ${notice.type}`}>
          {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Simplified Modern Tab Navigation (4 essential tabs) */}
      <div className="settings-tabs-wrapper">
        <div className="settings-tabs-nav">
          <button
            className={`settings-tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => handleTabChange('profile')}
          >
            <Building2 size={15} />
            <span>Studio Profile</span>
          </button>
          <button
            className={`settings-tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => handleTabChange('settings')}
          >
            <Sliders size={15} />
            <span>Preferences</span>
          </button>
          <button
            className={`settings-tab-btn ${activeTab === 'master' ? 'active' : ''}`}
            onClick={() => handleTabChange('master')}
          >
            <Layers size={15} />
            <span>Master Categories</span>
          </button>
          <button
            className={`settings-tab-btn ${activeTab === 'permissions' ? 'active' : ''}`}
            onClick={() => handleTabChange('permissions')}
          >
            <ShieldCheck size={15} />
            <span>Permissions</span>
          </button>
          <button
            className={`settings-tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => handleTabChange('notifications')}
          >
            <Bell size={15} />
            <span>Notifications</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: STUDIO PROFILE (Streamlined, professional, un-cluttered)
          ===================================================================== */}
      {activeTab === 'profile' && (
        <div className="settings-tab-panel">
          <div className="settings-card">
            {profileLoading && !profile ? (
              <div className="settings-loading-state">
                <RefreshCw size={22} className="spin" />
                <span>Loading studio profile...</span>
              </div>
            ) : (
              <>
            {/* Header: Studio Identity & Logo */}
            <div className="studio-identity-section">
              <div className="studio-logo-avatar">
                {profile?.branding?.hasLogo && logoBlobUrl ? (
                  <img
                    src={logoBlobUrl}
                    alt={profile?.name || 'Studio Logo'}
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                ) : (
                  <MayurMehtaLogo variant="symbol" size={40} color="taupe" />
                )}
              </div>

              <div className="studio-identity-meta">
                <div className="studio-identity-title-row">
                  <div>
                    <h3 className="studio-identity-name">{profile?.name || 'Architectural Studio'}</h3>
                    <p className="studio-identity-hint">Official brand logo for drawing title blocks, reports, and headers.</p>
                  </div>

                  <div className="studio-logo-actions">
                    <label className="settings-btn-upload">
                      <Upload size={14} />
                      <span>{logoUploading ? 'Uploading...' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        style={{ display: 'none' }}
                        disabled={logoUploading}
                        onChange={handleLogoUpload}
                      />
                    </label>

                    {profile?.branding?.hasLogo && (
                      <button
                        type="button"
                        className="settings-btn-remove"
                        onClick={handleDeleteLogo}
                        title="Remove custom logo"
                      >
                        <Trash2 size={14} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="settings-divider" />

            {/* Profile Form */}
            <form onSubmit={handleSaveProfile} noValidate className="studio-profile-form">
              <div className="settings-section-title">Studio Credentials & Tax Details</div>
              
              <div className="settings-form-grid">
                <div className="settings-form-group">
                  <label className="settings-form-label">Brand Name (Display)</label>
                  <input
                    type="text"
                    className="settings-input settings-input-readonly"
                    value={profile?.name || ''}
                    disabled
                  />
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Legal Entity Name</label>
                  <input
                    type="text"
                    className="settings-input"
                    placeholder="Enter legal company name"
                    value={profileForm.legalName}
                    onChange={(e) => setProfileForm({ ...profileForm, legalName: e.target.value })}
                  />
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Primary Studio Phone</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    className={`settings-input ${profileErrors.phone ? 'has-error' : ''}`}
                    placeholder="Enter 10-digit phone number"
                    value={profileForm.phone}
                    onKeyDown={(e) => {
                      const allowed = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight'];
                      if (allowed.includes(e.key) || e.ctrlKey || e.metaKey) return;
                      if (!/^\d$/.test(e.key)) e.preventDefault();
                    }}
                    onChange={(e) => {
                      setProfileForm({ ...profileForm, phone: sanitizePhoneInput(e.target.value, 10) });
                      if (profileErrors.phone) setProfileErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                  />
                  {profileErrors.phone && <span className="settings-field-error">{profileErrors.phone}</span>}
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">GSTIN / Tax ID</label>
                  <input
                    type="text"
                    maxLength={15}
                    className={`settings-input ${profileErrors.gstNumber ? 'has-error' : ''}`}
                    placeholder="Enter 15-character GSTIN"
                    value={profileForm.gstNumber}
                    onChange={(e) => {
                      setProfileForm({ ...profileForm, gstNumber: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 15) });
                      if (profileErrors.gstNumber) setProfileErrors((prev) => ({ ...prev, gstNumber: '' }));
                    }}
                  />
                  {profileErrors.gstNumber && <span className="settings-field-error">{profileErrors.gstNumber}</span>}
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Studio Timezone</label>
                  <Select
                    value={profileForm.timezone}
                    onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                    options={[
                      { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST +5:30)' },
                      { value: 'Asia/Dubai', label: 'Asia/Dubai (GST +4:00)' },
                      { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT +8:00)' },
                      { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
                      { value: 'America/New_York', label: 'America/New York (EST/EDT)' },
                      { value: 'UTC', label: 'UTC (Universal Coordinated)' }
                    ]}
                  />
                </div>
              </div>

              <div className="settings-divider" />

              {/* Address Form Section */}
              <div className="settings-section-title">
                <MapPin size={15} /> Registered Studio Address
              </div>

              <div className="settings-address-grid">
                <div className="settings-form-group span-full">
                  <label className="settings-form-label">Address Line</label>
                  <input
                    type="text"
                    className="settings-input"
                    placeholder="Studio street address, suite or building name"
                    value={profileForm.address.line1}
                    onChange={(e) => setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, line1: e.target.value }
                    })}
                  />
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">City</label>
                  <input
                    type="text"
                    className="settings-input"
                    placeholder="City"
                    value={profileForm.address.city}
                    onChange={(e) => setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, city: e.target.value }
                    })}
                  />
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">State</label>
                  <input
                    type="text"
                    className="settings-input"
                    placeholder="State"
                    value={profileForm.address.state}
                    onChange={(e) => setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, state: e.target.value }
                    })}
                  />
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Pincode</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className={`settings-input ${profileErrors.pincode ? 'has-error' : ''}`}
                    placeholder="Enter 6-digit pincode"
                    value={profileForm.address.pincode}
                    onKeyDown={(e) => {
                      const allowed = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight'];
                      if (allowed.includes(e.key) || e.ctrlKey || e.metaKey) return;
                      if (!/^\d$/.test(e.key)) e.preventDefault();
                    }}
                    onChange={(e) => {
                      setProfileForm({
                        ...profileForm,
                        address: { ...profileForm.address, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }
                      });
                      if (profileErrors.pincode) setProfileErrors((prev) => ({ ...prev, pincode: '' }));
                    }}
                  />
                  {profileErrors.pincode && <span className="settings-field-error">{profileErrors.pincode}</span>}
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label">Country</label>
                  <input
                    type="text"
                    className="settings-input"
                    value={profileForm.address.country}
                    onChange={(e) => setProfileForm({
                      ...profileForm,
                      address: { ...profileForm.address, country: e.target.value }
                    })}
                  />
                </div>
              </div>

              <div className="settings-divider" />

              {/* Footer Row: Support Access & Save Button */}
              <div className="settings-card-footer">
                <div className="settings-support-toggle">
                  <button
                    type="button"
                    className={`settings-toggle-btn ${supportAccessEnabled ? 'active' : ''}`}
                    onClick={handleToggleSupportAccess}
                    disabled={supportLoading}
                  >
                    {supportAccessEnabled ? <Unlock size={14} /> : <Lock size={14} />}
                    <span>Support Impersonation: {supportAccessEnabled ? 'Allowed' : 'Disabled'}</span>
                  </button>
                  <span className="settings-support-hint">Permit platform admin access for workspace diagnosis.</span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  disabled={profileSaving}
                  loading={profileSaving}
                >
                  <Save size={16} />
                  Save Studio Profile
                </Button>
              </div>
            </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: WORKSPACE PREFERENCES (/api/v1/settings)
          ===================================================================== */}
      {activeTab === 'settings' && (
        <div className="settings-tab-panel">
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3 className="settings-card-title">
                  <Sliders size={18} color="var(--color-primary)" />
                  Workspace Preferences
                </h3>
                <p className="settings-card-desc">
                  Set default conventions for project identifiers, date formats, and workflow notifications.
                </p>
              </div>
              <Button
                variant="primary"
                onClick={handleSaveSettings}
                disabled={settingsSaving || settingsLoading}
                loading={settingsSaving}
              >
                <Save size={16} />
                Save Preferences
              </Button>
            </div>

            {settingsLoading ? (
              <div className="settings-loading-state">
                <RefreshCw size={22} className="spin" />
                <span>Loading preferences...</span>
              </div>
            ) : settingsGroups.length === 0 ? (
              <div className="settings-empty-state">
                No configurable settings groups returned by backend.
              </div>
            ) : (
              <div className="settings-groups-container">
                {settingsGroups.map((group) => {
                  const visibleSettings = (group.settings || []).filter((s) => !isExtraOrInternalSetting(s));
                  if (visibleSettings.length === 0) return null;

                  return (
                    <div key={group.key} className="settings-group-block">
                      <div className="settings-group-heading">
                        {group.label}
                      </div>

                      <div className="settings-form-grid">
                        {visibleSettings.map((setting) => {
                          const isWorkingDays =
                            setting.key === 'general.workingDays' ||
                            setting.key?.toLowerCase().endsWith('workingdays');

                          const isTimeField =
                            !setting.options &&
                            (setting.key?.toLowerCase().endsWith('starttime') ||
                              setting.key?.toLowerCase().endsWith('endtime') ||
                              setting.type === 'time');

                          return (
                            <div key={setting.key} className="settings-form-group">
                              <label className="settings-form-label">{setting.label}</label>

                              {setting.type === 'enum' && setting.options ? (
                                <Select
                                  value={settingsValues[setting.key] ?? setting.default ?? ''}
                                  onChange={(e) => handleSettingChange(setting.key, e.target.value)}
                                  options={(setting.options || []).map((opt) => ({
                                    value: typeof opt === 'object' ? opt.value : opt,
                                    label: typeof opt === 'object' ? opt.label : String(opt)
                                  }))}
                                />
                              ) : isWorkingDays ? (
                                renderWorkingDaysSelector(setting)
                              ) : isTimeField ? (
                                <input
                                  type="time"
                                  className="settings-input settings-time-input"
                                  value={settingsValues[setting.key] ?? setting.default ?? ''}
                                  onChange={(e) => handleSettingChange(setting.key, e.target.value)}
                                />
                              ) : setting.type === 'boolean' ? (
                                <label className="settings-toggle-switch">
                                  <input
                                    type="checkbox"
                                    id={`setting-${setting.key}`}
                                    checked={!!settingsValues[setting.key]}
                                    onChange={(e) => handleSettingChange(setting.key, e.target.checked)}
                                  />
                                  <span className="toggle-slider" />
                                  <span className="toggle-label">{setting.description || 'Enable setting'}</span>
                                </label>
                              ) : (
                                <input
                                  type={setting.type === 'number' ? 'number' : 'text'}
                                  className="settings-input"
                                  value={settingsValues[setting.key] ?? setting.default ?? ''}
                                  onChange={(e) =>
                                    handleSettingChange(
                                      setting.key,
                                      setting.type === 'number' ? Number(e.target.value) : e.target.value
                                    )
                                  }
                                />
                              )}

                              {setting.description && !isTimeField && setting.type !== 'boolean' && (
                                <span className="settings-form-hint">{setting.description}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: MASTER CATEGORIES (/api/v1/master/*)
          ===================================================================== */}
      {activeTab === 'master' && (
        <div className="settings-tab-panel">
          <div className="master-categories-layout">
            {/* Sidebar of Master Types */}
            <div className="master-types-sidebar">
              <div className="master-types-sidebar-header">
                Lookups ({masterTypes.length})
              </div>
              {masterTypes.map((type) => (
                <button
                  key={type.key}
                  className={`master-type-nav-item ${selectedType?.key === type.key ? 'active' : ''}`}
                  onClick={() => setSelectedType(type)}
                >
                  <span className="master-type-label">{type.label}</span>
                  <span className="master-type-badge">
                    {type.activeCount ?? 0}
                  </span>
                </button>
              ))}
            </div>

            {/* Main Items Listing */}
            <div className="settings-card flex-1">
              {selectedType ? (() => {
                const mq = masterSearch.trim().toLowerCase();
                const isFiltered = Boolean(mq || masterStatusFilter !== 'all');
                const activeCount = masterItems.filter((i) => i.isActive).length;
                const inactiveCount = masterItems.length - activeCount;
                const visibleMasterItems = masterItems.filter((item) => {
                  const matchesText =
                    !mq ||
                    String(item.name || '').toLowerCase().includes(mq) ||
                    String(item.code || '').toLowerCase().includes(mq);
                  if (!matchesText) return false;
                  if (masterStatusFilter === 'active') return Boolean(item.isActive);
                  if (masterStatusFilter === 'inactive') return !item.isActive;
                  return true;
                });

                return (
                  <>
                    <div className="settings-card-header">
                      <div>
                        <h3 className="settings-card-title">
                          <Layers size={18} color="var(--color-primary)" />
                          {selectedType.label}
                          <span className="master-summary-pill">
                            {activeCount} Active{inactiveCount > 0 ? ` • ${inactiveCount} Inactive` : ''}
                          </span>
                        </h3>
                        <p className="settings-card-desc">
                          Configure live {selectedType.label?.toLowerCase()} options synced across projects and directory.
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleRestoreDefaults}
                          title="Restore system default entries"
                        >
                          <RotateCcw size={14} />
                          Restore Defaults
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleOpenCreateItem}
                        >
                          <Plus size={14} />
                          Add Item
                        </Button>
                      </div>
                    </div>

                    {masterItems.length > 0 && (
                      <div className="master-filter-toolbar">
                        <div className="master-search-box">
                          <Search size={14} color="#7B6F62" />
                          <input
                            type="text"
                            placeholder={`Search ${selectedType.label}...`}
                            value={masterSearch}
                            onChange={(e) => setMasterSearch(e.target.value)}
                            className="master-search-input"
                          />
                        </div>

                        <div className="master-status-segmented">
                          {[
                            { id: 'all', label: `All (${masterItems.length})` },
                            { id: 'active', label: `Active (${activeCount})` },
                            { id: 'inactive', label: `Inactive (${inactiveCount})` }
                          ].map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              className={`master-seg-btn ${masterStatusFilter === st.id ? 'is-active' : ''}`}
                              onClick={() => setMasterStatusFilter(st.id)}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {masterLoading ? (
                      <div className="settings-loading-state">
                        <RefreshCw size={22} className="spin" />
                        <span>Loading items...</span>
                      </div>
                    ) : visibleMasterItems.length === 0 ? (
                      <div className="settings-empty-state">
                        <p>
                          {masterItems.length === 0
                            ? 'No items found for this category.'
                            : 'No items match your current search or status filter.'}
                        </p>
                        {masterItems.length === 0 && (
                          <Button variant="outline" size="sm" onClick={handleRestoreDefaults} style={{ marginTop: '8px' }}>
                            Load Defaults
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="settings-table-wrapper">
                        <table className="settings-table">
                          <thead>
                            <tr>
                              <th style={{ width: '48px' }}>#</th>
                              {selectedType.allowColor && <th style={{ width: '56px' }}>Color</th>}
                              {selectedType.allowCode && <th style={{ width: '96px' }}>Code</th>}
                              <th>Item Name</th>
                              <th style={{ width: '90px' }}>Origin</th>
                              <th style={{ width: '95px' }}>Status</th>
                              <th style={{ width: '132px', textAlign: 'right' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleMasterItems.map((item, index) => {
                              const itemId = getMasterItemId(item);
                              return (
                                <tr key={itemId || index} className={!item.isActive ? 'master-row-inactive' : ''}>
                                  <td style={{ color: '#9A8F83', fontSize: '12px', fontWeight: 600 }}>
                                    {index + 1}
                                  </td>
                                  {selectedType.allowColor && (
                                    <td>
                                      <span
                                        className="master-color-dot"
                                        style={{ backgroundColor: item.color || '#7B6F62' }}
                                      />
                                    </td>
                                  )}
                                  {selectedType.allowCode && (
                                    <td>
                                      <span className="master-code-tag">
                                        {item.code || '—'}
                                      </span>
                                    </td>
                                  )}
                                  <td>
                                    <span className="master-item-name">{item.name}</span>
                                  </td>
                                  <td>
                                    {item.isDefault ? (
                                      <span className="badge-system">System</span>
                                    ) : (
                                      <span className="badge-custom">Custom</span>
                                    )}
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleActiveItem(item)}
                                      className={`btn-status-pill ${item.isActive ? 'active' : 'inactive'}`}
                                      title={item.isActive ? 'Click to deactivate' : 'Click to activate'}
                                    >
                                      {item.isActive ? 'Active' : 'Inactive'}
                                    </button>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <div className="master-item-actions">
                                      <button
                                        type="button"
                                        onClick={() => handleReorderItem(index, 'up')}
                                        disabled={isFiltered || index === 0}
                                        title={isFiltered ? 'Clear search/filter to reorder' : 'Move Up'}
                                        className="btn-icon-action"
                                      >
                                        <ChevronUp size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleReorderItem(index, 'down')}
                                        disabled={isFiltered || index === visibleMasterItems.length - 1}
                                        title={isFiltered ? 'Clear search/filter to reorder' : 'Move Down'}
                                        className="btn-icon-action"
                                      >
                                        <ChevronDown size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditItem(item)}
                                        title="Edit item"
                                        className="btn-icon-action"
                                      >
                                        <Edit2 size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteItem(item)}
                                        title="Delete item"
                                        className="btn-icon-action btn-danger"
                                      >
                                        <Trash2 size={14} />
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
                );
              })() : (
                <div className="settings-empty-state">
                  Select a category from the left sidebar.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Master Item */}
      {itemModalOpen && (
        <Modal
          isOpen={itemModalOpen}
          onClose={() => setItemModalOpen(false)}
          title={editingItem ? `Edit ${selectedType?.label}` : `Add to ${selectedType?.label}`}
          size="sm"
        >
          <form onSubmit={handleSaveItem} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Input
              label="Item Name *"
              id="master-item-name"
              placeholder="Enter item name"
              value={itemForm.name}
              required
              onChange={(e) => {
                const nextName = e.target.value;
                setItemForm((prev) => ({
                  ...prev,
                  name: nextName,
                  ...(selectedType?.allowCode && !codeManuallyEdited ? { code: suggestMasterCode(nextName) } : {})
                }));
              }}
            />

            {selectedType?.allowCode && (
              <Input
                label="Identifier Code (Optional)"
                id="master-item-code"
                placeholder="Enter short code"
                value={itemForm.code}
                onChange={(e) => {
                  setCodeManuallyEdited(true);
                  setItemForm({ ...itemForm, code: e.target.value.toUpperCase() });
                }}
              />
            )}

            {selectedType?.allowColor && (
              <div className="settings-form-group">
                <label className="settings-form-label">Color Accent</label>
                <div className="color-picker-row">
                  {COLOR_PRESETS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      className={`color-swatch-btn ${itemForm.color === col ? 'selected' : ''}`}
                      style={{ backgroundColor: col }}
                      onClick={() => setItemForm({ ...itemForm, color: col })}
                    />
                  ))}
                  <input
                    type="color"
                    value={itemForm.color}
                    onChange={(e) => setItemForm({ ...itemForm, color: e.target.value })}
                    style={{ width: '28px', height: '28px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </div>
              </div>
            )}

            <div className="form-actions-row">
              <Button type="button" variant="secondary" onClick={() => setItemModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={itemSaving} disabled={itemSaving}>
                <Save size={15} />
                Save Item
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* =====================================================================
          TAB 4: PERMISSIONS (/api/v1/permissions/*)
          ===================================================================== */}
      {activeTab === 'permissions' && (
        <div className="settings-tab-panel">
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3 className="settings-card-title">
                  <ShieldCheck size={18} color="var(--color-primary)" />
                  Role Capabilities & User Overrides
                </h3>
                <p className="settings-card-desc">
                  Granular permission control (view, edit, delete, export) and data scopes per module.
                </p>
              </div>

              {selectedUser && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetUserPerms}
                    disabled={permSaving}
                  >
                    <RotateCcw size={14} />
                    Reset to Role Defaults
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveOverrides}
                    disabled={permSaving}
                    loading={permSaving}
                  >
                    <Save size={14} />
                    Save Overrides
                  </Button>
                </div>
              )}
            </div>

            {/* Caller Role Strip */}
            {myPermissions && (
              <div className="settings-role-strip">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <UserCheck size={17} color="var(--color-primary)" />
                  <span style={{ fontSize: '13px', color: 'var(--color-text)' }}>
                    Your Role: <strong>{myPermissions.role || 'OWNER'}</strong>
                  </span>
                </div>
                <span className="badge-system">
                  {myPermissions.isOwner ? 'Full Studio Owner Privileges' : 'Role Scoped Access'}
                </span>
              </div>
            )}

            {/* User Selector Dropdown */}
            <div className="settings-user-select-bar">
              <span className="settings-form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                Select Team Member:
              </span>
              <div style={{ flex: '1', minWidth: '280px', maxWidth: '440px' }}>
                <Select
                  value={selectedUser?.id || selectedUser?._id || ''}
                  onChange={(e) => {
                    const u = teamUsers.find((x) => (x.id || x._id) === e.target.value);
                    setSelectedUser(u);
                  }}
                  options={teamUsers.map((u) => ({
                    value: u.id || u._id,
                    label: `${u.name || u.email?.split('@')[0]} (${u.role})`,
                    sublabel: u.email
                  }))}
                />
              </div>
              {selectedUser && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: '#7B6F62' }}>Active Role:</span>
                  <span className="card-code-pill">{selectedUser.role}</span>
                </div>
              )}
            </div>

            {/* Module Matrix Table */}
            {permLoading ? (
              <div className="settings-loading-state">
                <RefreshCw size={22} className="spin" />
                <span>Loading permissions...</span>
              </div>
            ) : permModules.length === 0 ? (
              <div className="settings-empty-state">
                No permission modules registered on backend.
              </div>
            ) : (
              <div className="settings-table-wrapper">
                <table className="settings-table">
                  <thead>
                    <tr>
                      <th style={{ width: '220px' }}>Module</th>
                      <th>Allowed Action Privileges</th>
                      <th style={{ width: '190px' }}>Data Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    {permModules.map((mod) => {
                      const userOverride = userOverrides[mod.key] || { actions: [], dataScope: 'ALL' };

                      return (
                        <tr key={mod.key}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <span style={{ fontWeight: 600, color: 'var(--color-text)', fontSize: '13.5px' }}>
                                {mod.label}
                              </span>
                              {mod.group &&
                                mod.group !== 'PROJECT_DASHBOARD' &&
                                mod.group !== 'GENERAL' && (
                                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                    {mod.group.replace(/_/g, ' ')}
                                  </span>
                                )}
                            </div>
                          </td>
                          <td>
                            <div className="action-checkbox-group">
                              {(mod.actions || []).map((act) => {
                                const isChecked = userOverride.actions.includes(act);
                                return (
                                  <label
                                    key={act}
                                    className={`action-checkbox-chip ${isChecked ? 'is-active' : ''}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleActionToggle(mod.key, act)}
                                    />
                                    <span>{act}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </td>
                          <td style={{ minWidth: '190px' }}>
                            {mod.supportsScope ? (
                              <Select
                                value={userOverride.dataScope || 'ALL'}
                                onChange={(e) => handleScopeChange(mod.key, e.target.value)}
                                options={[
                                  { value: 'ALL', label: 'Company Wide (ALL)' },
                                  { value: 'OWN', label: 'Assigned Only (OWN)' }
                                ]}
                              />
                            ) : (
                              <span className="scope-fixed-pill">
                                Company Wide
                              </span>
                            )}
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

      {/* =====================================================================
          TAB 5: NOTIFICATIONS & EMAIL PREFERENCES (Module M2.1)
          ===================================================================== */}
      {activeTab === 'notifications' && (
        <div className="settings-tab-panel">
          <div className="settings-card">
            <div className="settings-card-header">
              <div>
                <h3 className="settings-card-title">
                  <Bell size={18} color="var(--color-primary)" />
                  Notification Preferences & Email Rules
                </h3>
                <p className="settings-card-desc">
                  Configure real-time in-app alerts, transactional emails, and project-specific muting.
                </p>
              </div>
              <Button
                variant="primary"
                onClick={handleSaveNotifPrefs}
                disabled={notifSaving || notifLoading}
                loading={notifSaving}
              >
                <Save size={16} />
                Save Preferences
              </Button>
            </div>

            {notifLoading ? (
              <div className="settings-loading-state">
                <RefreshCw size={22} className="spin" />
                <span>Loading notification preferences...</span>
              </div>
            ) : (
              <div className="notif-prefs-matrix-container">
                {/* Master Email Switch */}
                <div style={{ padding: '14px', background: '#FAFAFB', border: '1px solid #ECECEC', borderRadius: '10px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Mail size={18} color="var(--color-primary)" />
                      <div>
                        <strong style={{ fontSize: '13.5px' }}>Company Master Email Notifications</strong>
                        <div style={{ fontSize: '12px', color: '#6B7280' }}>
                          When enabled, transactional updates (tasks, projects, invoices) are dispatched to verified email addresses.
                        </div>
                      </div>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(notifPrefs.emailEnabled ?? true)}
                        onChange={(e) => setNotifPrefs((prev) => ({ ...prev, emailEnabled: e.target.checked }))}
                        style={{ width: '16px', height: '16px', accentColor: '#3D312A' }}
                      />
                      <span>{notifPrefs.emailEnabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                  </div>
                </div>

                {/* Preference Groups Matrix */}
                <h4 style={{ margin: '20px 0 10px', fontSize: '14px', fontWeight: 600 }}>
                  Event Notification Channels
                </h4>
                <div className="settings-table-wrapper" style={{ border: '1px solid #ECECEC', borderRadius: '10px' }}>
                  <table className="settings-table">
                    <thead>
                      <tr>
                        <th>Notification Category</th>
                        <th style={{ width: '120px', textAlign: 'center' }}>In-App Bell</th>
                        <th style={{ width: '120px', textAlign: 'center' }}>Email Outbox</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { key: 'TASKS', label: 'Tasks & Milestones', desc: 'Assignments, due dates, checklists, completions' },
                        { key: 'PROJECTS', label: 'Architectural Projects', desc: 'Stage approvals, new projects, team changes' },
                        { key: 'FILES', label: 'Drawings & Documents', desc: 'CAD uploads, drawing revisions, folder updates' },
                        { key: 'BILLING', label: 'Billing & Invoices', desc: 'Payment receipts, invoice requests, seat notices' },
                        { key: 'TEAM', label: 'Team & Directory', desc: 'Invitations, role promotions, access changes' },
                        { key: 'SECURITY', label: 'Security & Access', desc: 'Password resets, new logins (Mandatory override)' },
                        { key: 'SYSTEM', label: 'System & Storage', desc: 'Drive quota warnings, scheduled maintenance' }
                      ].map((grp) => {
                        const inAppVal = notifPrefs.groups?.[grp.key]?.inApp ?? true;
                        const emailVal = notifPrefs.groups?.[grp.key]?.email ?? true;
                        const isMandatory = grp.key === 'SECURITY';

                        return (
                          <tr key={grp.key}>
                            <td>
                              <strong>{grp.label}</strong>
                              <div style={{ fontSize: '12px', color: '#6B7280' }}>{grp.desc}</div>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={inAppVal}
                                disabled={isMandatory}
                                onChange={(e) => {
                                  const val = e.target.checked;
                                  setNotifPrefs((prev) => ({
                                    ...prev,
                                    groups: {
                                      ...prev.groups,
                                      [grp.key]: { ...(prev.groups?.[grp.key] || {}), inApp: val }
                                    }
                                  }));
                                }}
                                style={{ width: '16px', height: '16px', accentColor: '#3D312A' }}
                              />
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={emailVal}
                                disabled={isMandatory || !notifPrefs.emailEnabled}
                                onChange={(e) => {
                                  const val = e.target.checked;
                                  setNotifPrefs((prev) => ({
                                    ...prev,
                                    groups: {
                                      ...prev.groups,
                                      [grp.key]: { ...(prev.groups?.[grp.key] || {}), email: val }
                                    }
                                  }));
                                }}
                                style={{ width: '16px', height: '16px', accentColor: '#3D312A' }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Project-Level Muting */}
                <div style={{ marginTop: '24px' }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <VolumeX size={16} color="#DC2626" />
                    <span>Project-Specific Notification Muting</span>
                  </h4>
                  <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#6B7280' }}>
                    Select specific projects where non-critical activity notifications should be suppressed for your account.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {liveProjects.map((p) => {
                      const pId = p.id || p._id;
                      const isMuted = (notifPrefs.mutedProjectIds || []).includes(pId);
                      return (
                        <button
                          key={pId}
                          type="button"
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: `1px solid ${isMuted ? '#FCA5A5' : '#E5E7EB'}`,
                            background: isMuted ? '#FEE2E2' : '#FFFFFF',
                            color: isMuted ? '#991B1B' : '#374151',
                            fontSize: '12.5px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s ease'
                          }}
                          onClick={async () => {
                            const nextMuted = !isMuted;
                            setNotifPrefs((prev) => {
                              const current = prev.mutedProjectIds || [];
                              const updated = nextMuted ? [...new Set([...current, pId])] : current.filter((id) => id !== pId);
                              return { ...prev, mutedProjectIds: updated };
                            });
                            try {
                              if (nextMuted) await notificationService.muteProjectNotifications(pId);
                              else await notificationService.unmuteProjectNotifications(pId);
                            } catch {}
                          }}
                        >
                          <span>{p.name || p.title || p.code}</span>
                          <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 4px', borderRadius: '4px', background: isMuted ? '#EF4444' : '#E5E7EB', color: isMuted ? '#FFF' : '#374151' }}>
                            {isMuted ? 'MUTED' : '+ MUTE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SettingsPage;