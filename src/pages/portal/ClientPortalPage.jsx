import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  KeyRound,
  FileCheck2,
  FileText,
  Layers,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Download,
  Share2,
  Calendar,
  Building,
  UserCheck,
  Send,
  MessageSquare,
  Lock,
  Mail,
  Phone,
  User,
  Shield,
  LogOut,
  ExternalLink,
  ChevronRight,
  Briefcase,
  Copy,
  Clock,
  Sparkles,
  RefreshCw,
  FolderOpen,
  Plus,
  Trash2,
  Unlink,
  Check,
  RotateCcw,
  MessageCircle,
  Eye,
  EyeOff,
  Loader2
} from 'lucide-react';
import { MayurMehtaLogo } from '../../components/common/MayurMehtaLogo/MayurMehtaLogo';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { EmptyState } from '../../components/common/EmptyState/EmptyState';
import { ConfirmationModal } from '../../components/common/ConfirmationModal/ConfirmationModal';
import { Toast } from '../../components/common/Toast/Toast';
import { clientPortalService } from '../../services/clientPortalService';
import { extractErrorMessage } from '../../utils/errorHandler';
import {
  extractPhoneDigits10,
  formatPhoneE164India,
  validatePhone,
  validateEmail,
  validatePasswordRequirements
} from '../../utils/validators';
import './ClientPortalPage.css';

export function ClientPortalPage() {
  const { code: urlCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const requestedView = (searchParams.get('view') || '').toUpperCase();
  const allowedInitialViews = ['CODE_ENTRY', 'LOGIN', 'REGISTER', 'FORGOT_PW', 'RESET_PW'];
  const initialUnauthView = allowedInitialViews.includes(requestedView) ? requestedView : 'CODE_ENTRY';

  // Navigation / View state: 'CODE_ENTRY' | 'LOGIN' | 'REGISTER' | 'VERIFY_OTP' | 'FORGOT_PW' | 'PORTAL'
  const [viewMode, setViewMode] = useState(clientPortalService.isLoggedIn() ? 'PORTAL' : (urlCode ? 'CODE_ENTRY' : initialUnauthView));
  const [loading, setLoading] = useState(false);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [filesLoading, setFilesLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [alertMessage, setAlertMessage] = useState(null);
  const [disconnectModalLink, setDisconnectModalLink] = useState(null);
  const [showPw, setShowPw] = useState({
    login: false,
    register: false,
    reset: false,
    current: false,
    next: false,
    confirm: false
  });
  const togglePw = (key) => setShowPw((prev) => ({ ...prev, [key]: !prev[key] }));

  // Direct Connect Code Access
  const [inputCode, setInputCode] = useState(urlCode || '');
  const [directProject, setDirectProject] = useState(null);

  // Client Auth State
  const [clientProfile, setClientProfile] = useState(null);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [registerForm, setRegisterForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [otpCode, setOtpCode] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ email: '', otp: '', newPassword: '' });
  const [portalFormErrors, setPortalFormErrors] = useState({});

  // Portal Hub Data (When logged in as Client)
  const [firmLinks, setFirmLinks] = useState([]);
  const [selectedLink, setSelectedLink] = useState(null);
  const [firmScope, setFirmScope] = useState('LINK'); // 'LINK' | 'ALL'
  const [linkSummary, setLinkSummary] = useState(null);
  const [firmProjects, setFirmProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [projectDetail, setProjectDetail] = useState(null);
  const [projectFiles, setProjectFiles] = useState([]);
  const [firmPortfolio, setFirmPortfolio] = useState([]);
  const [activePortalTab, setActivePortalTab] = useState('projects'); // 'projects' | 'approvals' | 'chat' | 'files' | 'portfolio' | 'connect_code' | 'profile'

  // Approvals State (Client Portal - Approvals)
  const [portalApprovals, setPortalApprovals] = useState([]);
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [approvalDetail, setApprovalDetail] = useState(null);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalActionLoading, setApprovalActionLoading] = useState(false);
  const [approvalDecisionRemarks, setApprovalDecisionRemarks] = useState({});
  const [approvalCommentInputs, setApprovalCommentInputs] = useState({});

  // Chat State (Client Portal - Chat)
  const [chatThreads, setChatThreads] = useState([]);
  const [selectedChatProjectId, setSelectedChatProjectId] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);

  // Profile & Security State (Client Portal - Profile)
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Connect Code State for Client
  const [activeConnectCode, setActiveConnectCode] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const showAlert = (message, type = 'success') => {
    setAlertMessage({ message, type });
    setTimeout(() => setAlertMessage(null), 5000);
  };

  // 1. Initial Profile & Links Load if logged in
  const loadClientPortalData = useCallback(async () => {
    if (!clientPortalService.isLoggedIn()) return;
    setLoading(true);
    try {
      const [profileRes, linksRes, codeRes] = await Promise.all([
        clientPortalService.getProfile().catch(() => null),
        clientPortalService.getLinks().catch(() => []),
        clientPortalService.getActiveConnectCode().catch(() => null)
      ]);

      if (profileRes) {
        setClientProfile(profileRes);
        setProfileForm({
          fullName: profileRes.fullName || profileRes.name || '',
          phone: extractPhoneDigits10(profileRes.phone || '')
        });
      }
      const links = Array.isArray(linksRes) ? linksRes : [];
      setFirmLinks(links);
      if (links.length > 0 && !selectedLink) {
        setSelectedLink(links[0]);
      } else if (links.length === 0) {
        setSelectedLink(null);
      }
      if (codeRes) setActiveConnectCode(codeRes);
    } catch (err) {
      console.warn('Portal initialization error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedLink]);

  useEffect(() => {
    if (viewMode === 'PORTAL') {
      loadClientPortalData();
    }
  }, [viewMode, loadClientPortalData]);

  // 2. Load Projects, Portfolio, Approvals, Chat Threads & Firm Summary when Link or Scope changes
  const fetchPortalLinkResources = useCallback(async () => {
    if (viewMode !== 'PORTAL') return;
    setResourcesLoading(true);
    try {
      if (firmScope === 'ALL' || !selectedLink) {
        const [allProjs, allApprs] = await Promise.all([
          clientPortalService.getAllProjects().catch(() => []),
          clientPortalService.getAllApprovals().catch(() => [])
        ]);
        const pList = Array.isArray(allProjs) ? allProjs : [];
        setFirmProjects(pList);
        setPortalApprovals(Array.isArray(allApprs) ? allApprs : []);
        setLinkSummary(null);
        setFirmPortfolio([]);
        setChatThreads([]);
        if (pList.length > 0 && !selectedProject) setSelectedProject(pList[0]);
        return;
      }

      const linkId = selectedLink._id || selectedLink.id;
      const [projects, portfolio, summary, approvals, threads] = await Promise.all([
        clientPortalService.getLinkProjects(linkId).catch(() => []),
        clientPortalService.getLinkPortfolio(linkId).catch(() => []),
        clientPortalService.getLinkSummary(linkId).catch(() => null),
        clientPortalService.getLinkApprovals(linkId).catch(() => []),
        clientPortalService.getLinkChatThreads(linkId).catch(() => [])
      ]);

      const projList = Array.isArray(projects) ? projects : [];
      setFirmProjects(projList);
      if (projList.length > 0) {
        setSelectedProject((prev) => {
          const stillExists = projList.find((p) => (p._id || p.id) === (prev?._id || prev?.id));
          return stillExists || projList[0];
        });
      } else {
        setSelectedProject(null);
      }

      setFirmPortfolio(Array.isArray(portfolio) ? portfolio : []);
      setLinkSummary(summary);
      const apprList = Array.isArray(approvals) ? approvals : [];
      setPortalApprovals(apprList);
      if (apprList.length > 0 && !selectedApproval) {
        setSelectedApproval(apprList[0]);
      }

      const tList = Array.isArray(threads) ? threads : [];
      setChatThreads(tList);
      if (tList.length > 0) {
        setSelectedChatProjectId((prev) => prev || (tList[0].projectId?._id || tList[0].projectId || tList[0].project?._id || ''));
      } else if (projList.length > 0) {
        setSelectedChatProjectId((prev) => prev || (projList[0]._id || projList[0].id || ''));
      }
    } finally {
      setResourcesLoading(false);
    }
  }, [viewMode, firmScope, selectedLink, selectedProject, selectedApproval]);

  useEffect(() => {
    fetchPortalLinkResources();
  }, [selectedLink, firmScope, viewMode]);

  // 3. Load Curated Project Detail (stages, progress) + Shared Files when Selected Project changes
  useEffect(() => {
    if (!selectedProject) {
      setProjectDetail(null);
      setProjectFiles([]);
      return;
    }
    const resolvedLinkId = selectedProject.linkId || selectedLink?._id || selectedLink?.id;
    const projectId = selectedProject._id || selectedProject.id;
    if (!resolvedLinkId || !projectId) return;

    setFilesLoading(true);
    clientPortalService.getProjectDetail(resolvedLinkId, projectId).then((detail) => {
      setProjectDetail(detail?.project || detail || null);
    }).catch(() => setProjectDetail(null));

    clientPortalService.getProjectFiles(resolvedLinkId, projectId).then((files) => {
      setProjectFiles(Array.isArray(files) ? files : []);
    }).catch(() => setProjectFiles([]))
      .finally(() => setFilesLoading(false));
  }, [selectedLink, selectedProject]);

  // 4. Load Approval Detail when selectedApproval changes
  const fetchSelectedApprovalDetail = useCallback(async (appr) => {
    if (!appr) {
      setApprovalDetail(null);
      return;
    }
    const linkId = appr.linkId || selectedLink?._id || selectedLink?.id;
    const requestId = appr._id || appr.id;
    if (!linkId || !requestId) return;
    setApprovalLoading(true);
    try {
      const detail = await clientPortalService.getApprovalDetail(linkId, requestId);
      setApprovalDetail(detail?.request || detail?.approval || detail || appr);
    } catch {
      setApprovalDetail(appr);
    } finally {
      setApprovalLoading(false);
    }
  }, [selectedLink]);

  useEffect(() => {
    if (activePortalTab === 'approvals' && selectedApproval) {
      fetchSelectedApprovalDetail(selectedApproval);
    }
  }, [activePortalTab, selectedApproval, fetchSelectedApprovalDetail]);

  // 5. Load Chat Messages & mark read when activePortalTab === 'chat' and selectedChatProjectId changes
  const fetchChatMessages = useCallback(async (projId) => {
    if (!selectedLink || !projId) {
      setChatMessages([]);
      return;
    }
    const linkId = selectedLink._id || selectedLink.id;
    setChatLoading(true);
    try {
      const msgs = await clientPortalService.getProjectChatMessages(linkId, projId);
      setChatMessages(Array.isArray(msgs) ? msgs : []);
      await clientPortalService.markProjectChatRead(linkId, projId);
      clientPortalService.getLinkSummary(linkId).then((s) => s && setLinkSummary(s)).catch(() => {});
    } catch {
      setChatMessages([]);
    } finally {
      setChatLoading(false);
    }
  }, [selectedLink]);

  useEffect(() => {
    if (activePortalTab === 'chat' && selectedChatProjectId && selectedLink) {
      fetchChatMessages(selectedChatProjectId);
    }
  }, [activePortalTab, selectedChatProjectId, selectedLink, fetchChatMessages]);

  // ==========================================
  // Direct Code Access Flow
  // ==========================================
  const handleDirectCodeSubmit = async (e) => {
    e.preventDefault();
    const cleanCode = inputCode.trim().toUpperCase();
    if (!cleanCode) return;

    setLoading(true);
    try {
      const data = await clientPortalService.getPortalByCode(cleanCode);
      if (data && (data.code || data.projectTitle || data.name || data.title)) {
        setDirectProject(data);
        showAlert(`Access granted to ${data.projectTitle || data.title || 'Project'}.`);
      } else {
        showAlert('Invalid access code or portal link expired. Please contact your architect.', 'error');
      }
    } catch {
      showAlert('Portal access code not found or expired. Please contact your design studio.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Client Authentication Handlers
  // ==========================================
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const emailErr = validateEmail(loginForm.email, { required: true, label: 'Email address' });
    if (emailErr) {
      setPortalFormErrors({ loginEmail: emailErr });
      showAlert(emailErr, 'error');
      return;
    }
    if (!loginForm.password) {
      setPortalFormErrors({ loginPassword: 'Password is required' });
      showAlert('Password is required', 'error');
      return;
    }
    setPortalFormErrors({});
    setActionLoading(true);
    try {
      await clientPortalService.login({
        ...loginForm,
        email: loginForm.email.trim().toLowerCase()
      });
      showAlert('Signed in successfully to Client Portal.');
      setViewMode('PORTAL');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to sign in'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!registerForm.fullName?.trim() || registerForm.fullName.trim().length < 2) {
      errs.fullName = 'Full name must be at least 2 characters';
    }
    const emailErr = validateEmail(registerForm.email, { required: true, label: 'Email address' });
    if (emailErr) errs.email = emailErr;

    const phoneErr = validatePhone(registerForm.phone, { required: false, label: 'Phone number' });
    if (phoneErr) errs.phone = phoneErr;

    const pwCheck = validatePasswordRequirements(registerForm.password);
    if (!pwCheck.isValid) {
      errs.password = 'Password must be at least 8 characters and include both letters and numbers';
    }

    if (Object.keys(errs).length > 0) {
      setPortalFormErrors(errs);
      showAlert(Object.values(errs)[0], 'error');
      return;
    }
    setPortalFormErrors({});
    setActionLoading(true);
    try {
      const payload = {
        fullName: registerForm.fullName.trim(),
        email: registerForm.email.trim().toLowerCase(),
        phone: formatPhoneE164India(registerForm.phone),
        password: registerForm.password
      };
      await clientPortalService.register(payload);
      setPendingEmail(payload.email);
      showAlert('Account registered. Please enter the 6-digit OTP sent to your email.');
      setViewMode('VERIFY_OTP');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Registration failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    const cleanOtp = otpCode.trim().replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setPortalFormErrors({ otp: 'Please enter the exact 6-digit OTP code' });
      showAlert('Please enter the exact 6-digit OTP code', 'error');
      return;
    }
    setPortalFormErrors({});
    setActionLoading(true);
    try {
      await clientPortalService.verifyEmail({
        email: pendingEmail || registerForm.email,
        otp: cleanOtp
      });
      showAlert('Email verified successfully! Welcome to your Client Portal.');
      setViewMode('PORTAL');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'OTP verification failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendOtp = async () => {
    const targetEmail = pendingEmail || registerForm.email;
    if (!targetEmail) return;
    try {
      await clientPortalService.resendOtp(targetEmail);
      showAlert('New verification OTP sent to your email.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to resend OTP'), 'error');
    }
  };

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    const emailErr = validateEmail(forgotEmail, { required: true, label: 'Email address' });
    if (emailErr) {
      setPortalFormErrors({ forgotEmail: emailErr });
      showAlert(emailErr, 'error');
      return;
    }
    setPortalFormErrors({});
    setActionLoading(true);
    try {
      const cleanEmail = forgotEmail.trim().toLowerCase();
      await clientPortalService.forgotPassword(cleanEmail);
      setResetForm({ email: cleanEmail, otp: '', newPassword: '' });
      showAlert('6-digit password reset OTP sent to your email.');
      setViewMode('RESET_PW');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Reset request failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    const emailErr = validateEmail(resetForm.email, { required: true, label: 'Email address' });
    if (emailErr) errs.resetEmail = emailErr;
    const cleanOtp = resetForm.otp.trim().replace(/\D/g, '');
    if (cleanOtp.length !== 6) errs.resetOtp = 'Enter the 6-digit OTP code';
    const pwCheck = validatePasswordRequirements(resetForm.newPassword);
    if (!pwCheck.isValid) errs.resetPassword = 'New password must be at least 8 characters with letters and numbers';
    if (Object.keys(errs).length > 0) {
      setPortalFormErrors(errs);
      showAlert(Object.values(errs)[0], 'error');
      return;
    }
    setPortalFormErrors({});
    setActionLoading(true);
    try {
      await clientPortalService.resetPassword({
        email: resetForm.email.trim().toLowerCase(),
        otp: cleanOtp,
        newPassword: resetForm.newPassword
      });
      showAlert('Password reset successfully! Please sign in with your new password.');
      setResetForm({ email: '', otp: '', newPassword: '' });
      setViewMode('LOGIN');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Password reset failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Approvals handlers
  const handleApprovalDecision = async (itemId, decision) => {
    const req = approvalDetail || selectedApproval;
    const linkId = req?.linkId || selectedLink?._id || selectedLink?.id;
    const requestId = req?._id || req?.id;
    if (!linkId || !requestId || !itemId) return;
    setApprovalActionLoading(true);
    try {
      const remark = approvalDecisionRemarks[itemId] || '';
      await clientPortalService.submitApprovalDecision(linkId, requestId, itemId, {
        decision,
        comment: remark,
        notes: remark
      });
      showAlert(`Decision "${decision.replace('_', ' ')}" recorded.`);
      setApprovalDecisionRemarks((prev) => ({ ...prev, [itemId]: '' }));
      await Promise.all([fetchSelectedApprovalDetail(req), fetchPortalLinkResources()]);
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to record decision'), 'error');
    } finally {
      setApprovalActionLoading(false);
    }
  };

  const handleAddApprovalItemComment = async (itemId) => {
    const req = approvalDetail || selectedApproval;
    const linkId = req?.linkId || selectedLink?._id || selectedLink?.id;
    const requestId = req?._id || req?.id;
    const text = (approvalCommentInputs[itemId] || '').trim();
    if (!linkId || !requestId || !itemId || !text) return;
    setApprovalActionLoading(true);
    try {
      await clientPortalService.addApprovalComment(linkId, requestId, itemId, text);
      setApprovalCommentInputs((prev) => ({ ...prev, [itemId]: '' }));
      showAlert('Comment posted.');
      await fetchSelectedApprovalDetail(req);
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to post comment'), 'error');
    } finally {
      setApprovalActionLoading(false);
    }
  };

  const handleDownloadApprovalAsset = async (item) => {
    const req = approvalDetail || selectedApproval;
    const linkId = req?.linkId || selectedLink?._id || selectedLink?.id;
    const requestId = req?._id || req?.id;
    const itemId = item?._id || item?.id;
    if (!linkId || !requestId || !itemId) return;
    try {
      await clientPortalService.downloadApprovalAsset(
        linkId,
        requestId,
        itemId,
        item.fileName || item.title || 'approval-drawing.pdf'
      );
      showAlert('Attachment downloaded.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to download approval attachment'), 'error');
    }
  };

  // Chat handlers
  const handleSendPortalChat = async (e) => {
    e.preventDefault();
    const linkId = selectedLink?._id || selectedLink?.id;
    if (!linkId || !selectedChatProjectId || !chatInput.trim()) return;
    setChatSending(true);
    try {
      await clientPortalService.sendProjectChatMessage(linkId, selectedChatProjectId, chatInput.trim());
      setChatInput('');
      await fetchChatMessages(selectedChatProjectId);
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to send message'), 'error');
    } finally {
      setChatSending(false);
    }
  };

  const handleDeletePortalMessage = async (msgId) => {
    const linkId = selectedLink?._id || selectedLink?.id;
    if (!linkId || !selectedChatProjectId || !msgId) return;
    try {
      await clientPortalService.deleteProjectChatMessage(linkId, selectedChatProjectId, msgId);
      showAlert('Message deleted.');
      await fetchChatMessages(selectedChatProjectId);
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Could not delete message (edit window may have expired)'), 'error');
    }
  };

  // Profile, Password & Firm Link Disconnect handlers
  const handleUpdateClientProfile = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!profileForm.fullName?.trim() || profileForm.fullName.trim().length < 2) {
      errs.profName = 'Full name must be at least 2 characters';
    }
    const phoneErr = validatePhone(profileForm.phone, { label: 'Phone number' });
    if (phoneErr) errs.profPhone = phoneErr;
    if (Object.keys(errs).length > 0) {
      setPortalFormErrors(errs);
      showAlert(Object.values(errs)[0], 'error');
      return;
    }
    setPortalFormErrors({});
    setProfileSaving(true);
    try {
      const updated = await clientPortalService.updateProfile({
        fullName: profileForm.fullName.trim(),
        phone: formatPhoneE164India(profileForm.phone)
      });
      if (updated) setClientProfile((prev) => ({ ...prev, ...updated }));
      showAlert('Client profile updated successfully.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangeClientPassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!pwForm.currentPassword) errs.curPw = 'Current password is required';
    const pwCheck = validatePasswordRequirements(pwForm.newPassword);
    if (!pwCheck.isValid) errs.newPw = 'New password must be at least 8 characters with letters and numbers';
    if (pwForm.newPassword !== pwForm.confirmPassword) errs.confPw = 'New passwords do not match';
    if (Object.keys(errs).length > 0) {
      setPortalFormErrors(errs);
      showAlert(Object.values(errs)[0], 'error');
      return;
    }
    setPortalFormErrors({});
    setProfileSaving(true);
    try {
      await clientPortalService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showAlert('Password changed successfully.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to change password'), 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleDisconnectFirm = (link) => {
    setDisconnectModalLink(link);
  };

  const confirmDisconnectFirm = async () => {
    const link = disconnectModalLink;
    const lId = link?._id || link?.id;
    const firmName = link?.companyName || link?.company?.name || 'this design firm';
    if (!lId) {
      setDisconnectModalLink(null);
      return;
    }
    setActionLoading(true);
    try {
      await clientPortalService.disconnectLink(lId);
      showAlert(`Disconnected from ${firmName}.`);
      setSelectedLink(null);
      setDisconnectModalLink(null);
      await loadClientPortalData();
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to disconnect firm'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeactivateClientAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      showAlert('Type DELETE in uppercase to confirm account deactivation.', 'error');
      return;
    }
    setProfileSaving(true);
    try {
      await clientPortalService.deleteAccount();
      setClientProfile(null);
      setFirmLinks([]);
      setSelectedLink(null);
      setDeleteConfirmText('');
      setViewMode('LOGIN');
      showAlert('Your client portal account has been deactivated.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to deactivate account'), 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogout = async () => {
    await clientPortalService.logout();
    setClientProfile(null);
    setFirmLinks([]);
    setSelectedLink(null);
    setSelectedProject(null);
    setViewMode('LOGIN');
    showAlert('Signed out of Client Portal.');
  };

  // ==========================================
  // Connect Code Generation for Client
  // ==========================================
  const handleGenerateCode = async () => {
    setActionLoading(true);
    try {
      const codeData = await clientPortalService.generateConnectCode();
      setActiveConnectCode(codeData);
      showAlert('New 10-character Connect Code generated. Share this with your architect.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to generate code'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevokeCode = async () => {
    setActionLoading(true);
    try {
      await clientPortalService.revokeActiveConnectCode();
      setActiveConnectCode(null);
      showAlert('Connect Code revoked.');
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to revoke code'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyCode = (codeStr) => {
    if (!codeStr) return;
    navigator.clipboard.writeText(codeStr);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Handle File Download
  const handleDownloadFile = async (file) => {
    if (!selectedLink || !selectedProject) return;
    try {
      await clientPortalService.downloadProjectFile(
        selectedLink._id || selectedLink.id,
        selectedProject._id || selectedProject.id,
        file._id || file.id,
        file.name || 'Project-File'
      );
      showAlert(`Downloaded "${file.name}".`);
    } catch (err) {
      showAlert(extractErrorMessage(err, 'Failed to download file'), 'error');
    }
  };

  return (
    <div className="client-portal-wrapper">
      {alertMessage && (
        <div className="toast-container">
          <Toast
            type={alertMessage.type === 'error' ? 'error' : 'success'}
            message={alertMessage.message}
            onClose={() => setAlertMessage(null)}
          />
        </div>
      )}

      {/* Top Header */}
      <header className="portal-header">
        <div className="portal-brand">
          <MayurMehtaLogo size="sm" color="charcoal" showTagline={false} />
          <span className="portal-brand-divider" />
          <span className="portal-access-badge">
            <KeyRound size={12} />
            <span>Client Portal</span>
          </span>
        </div>

        <div className="portal-header-meta">
          {clientPortalService.isLoggedIn() ? (
            <div className="portal-header-actions">
              <span className="client-user-pill">
                <User size={13} />
                <span>{clientProfile?.fullName || 'Client'}</span>
              </span>
              <Button size="sm" variant="secondary" icon={LogOut} onClick={handleLogout}>
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="portal-header-actions">
              {viewMode !== 'CODE_ENTRY' && (
                <Button size="sm" variant="secondary" onClick={() => setViewMode('CODE_ENTRY')}>
                  Connect Code
                </Button>
              )}
              <Button size="sm" variant="primary" onClick={() => navigate('/login?role=client')}>
                Sign In
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="portal-container">
        {/* ---------------------------------------------------- */}
        {/* VIEW 1: Connect Code Quick Access                     */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'CODE_ENTRY' && !directProject && (
          <div className="portal-auth-card">
            <div className="portal-auth-icon-wrap">
              <KeyRound size={22} />
            </div>
            <h1 className="portal-auth-title">Architectural Project Portal</h1>
            <p className="portal-auth-desc">
              Enter the 10-character Connect Code provided by your design studio.
            </p>

            <form onSubmit={handleDirectCodeSubmit} className="portal-code-form">
              <div className="code-input-group">
                <input
                  type="text"
                  placeholder="Enter connect code"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                  maxLength={14}
                  className="portal-code-input"
                  required
                />
                <Button type="submit" variant="primary" size="md" disabled={loading}>
                  {loading ? 'Verifying...' : 'Access Project'}
                </Button>
              </div>

              <div className="portal-switch-row">
                <span>Already have a client account?</span>
                <button type="button" className="link-text-btn" onClick={() => setViewMode('LOGIN')}>
                  Sign In
                </button>
                <span>or</span>
                <button type="button" className="link-text-btn" onClick={() => setViewMode('REGISTER')}>
                  Create Account
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Direct Project Preview (if accessed via code) */}
        {viewMode === 'CODE_ENTRY' && directProject && (
          <div className="portal-project-dashboard">
            <div className="portal-hero-banner">
              <div className="hero-left">
                <div className="hero-code-pill">
                  <span>ACCESS CODE: {inputCode}</span>
                  <span className="code-badge-verified">Verified Access</span>
                </div>
                <h1 className="hero-project-title">{directProject.projectTitle || directProject.title || 'Project Showcase'}</h1>
                <p className="hero-client-sub">
                  Curated for <strong>{directProject.clientName || 'Client'}</strong> • {directProject.city || 'Gujarat'}
                </p>
              </div>
              <div className="hero-right-metrics">
                <div className="hero-metric-box">
                  <span className="metric-label">STATUS</span>
                  <span className="metric-val">{directProject.status || 'ACTIVE'}</span>
                </div>
              </div>
            </div>

            <div className="portal-auth-card is-preview-cta">
              <div className="portal-auth-icon-wrap">
                <Sparkles size={24} />
              </div>
              <h3 className="portal-auth-title">Project Access Verified</h3>
              <p className="portal-auth-desc">
                Sign in or create a free client account to save this studio connection and unlock project drawings, approvals, and site milestones.
              </p>
              <div className="portal-switch-row" style={{ marginTop: 0 }}>
                <Button variant="secondary" onClick={() => setDirectProject(null)}>
                  Back
                </Button>
                <Button variant="primary" onClick={() => setViewMode('LOGIN')}>
                  Sign in to View Full Portal
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 2: Client Login                                 */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'LOGIN' && (
          <div className="portal-auth-card">
            <div className="portal-auth-icon-wrap">
              <Lock size={22} />
            </div>
            <h1 className="portal-auth-title">Client Sign In</h1>
            <p className="portal-auth-desc">
              Review your projects, drawing approvals, and studio messages.
            </p>

            <form onSubmit={handleLoginSubmit} noValidate className="portal-modal-form">
              <Input
                label="Email Address"
                type="email"
                placeholder="Enter email address"
                value={loginForm.email}
                onChange={(e) => {
                  setLoginForm({ ...loginForm, email: e.target.value });
                  if (portalFormErrors.loginEmail) setPortalFormErrors((p) => ({ ...p, loginEmail: '' }));
                }}
                error={portalFormErrors.loginEmail}
                required
              />

              <Input
                label="Password"
                type={showPw.login ? 'text' : 'password'}
                placeholder="Enter password"
                value={loginForm.password}
                onChange={(e) => {
                  setLoginForm({ ...loginForm, password: e.target.value });
                  if (portalFormErrors.loginPassword) setPortalFormErrors((p) => ({ ...p, loginPassword: '' }));
                }}
                error={portalFormErrors.loginPassword}
                required
                rightElement={
                  <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('login')} aria-label="Toggle password">
                    {showPw.login ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />

              <div className="portal-form-row-between">
                <button
                  type="button"
                  className="link-text-btn"
                  onClick={() => setViewMode('FORGOT_PW')}
                >
                  Forgot password?
                </button>
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={actionLoading}>
                {actionLoading ? 'Signing In...' : 'Sign In'}
              </Button>

              <div className="portal-switch-row">
                <span>Don&apos;t have an account?</span>
                <button type="button" className="link-text-btn" onClick={() => setViewMode('REGISTER')}>
                  Sign Up
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 3: Client Self-Service Registration             */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'REGISTER' && (
          <div className="portal-auth-card is-register">
            <div className="portal-auth-icon-wrap">
              <UserCheck size={22} />
            </div>
            <h1 className="portal-auth-title">Create Client Account</h1>
            <p className="portal-auth-desc">
              Register for project access to collaborate directly with your design studio.
            </p>

            <form onSubmit={handleRegisterSubmit} noValidate className="portal-modal-form">
              <div className="portal-auth-row-split">
                <Input
                  label="Full Name *"
                  placeholder="Enter full name"
                  value={registerForm.fullName}
                  onChange={(e) => {
                    setRegisterForm({ ...registerForm, fullName: e.target.value });
                    if (portalFormErrors.fullName) setPortalFormErrors((p) => ({ ...p, fullName: '' }));
                  }}
                  error={portalFormErrors.fullName}
                  required
                />

                <Input
                  label="Phone Number"
                  type="tel"
                  isPhone={true}
                  placeholder="Enter phone number"
                  value={registerForm.phone}
                  onChange={(e) => {
                    setRegisterForm({ ...registerForm, phone: e.target.value });
                    if (portalFormErrors.phone) setPortalFormErrors((p) => ({ ...p, phone: '' }));
                  }}
                  error={portalFormErrors.phone}
                />
              </div>

              <Input
                label="Email Address *"
                type="email"
                placeholder="Enter email address"
                value={registerForm.email}
                onChange={(e) => {
                  setRegisterForm({ ...registerForm, email: e.target.value });
                  if (portalFormErrors.email) setPortalFormErrors((p) => ({ ...p, email: '' }));
                }}
                error={portalFormErrors.email}
                required
              />

              <Input
                label="Password *"
                type={showPw.register ? 'text' : 'password'}
                placeholder="Create password"
                value={registerForm.password}
                onChange={(e) => {
                  setRegisterForm({ ...registerForm, password: e.target.value });
                  if (portalFormErrors.password) setPortalFormErrors((p) => ({ ...p, password: '' }));
                }}
                error={portalFormErrors.password}
                required
                minLength={8}
                rightElement={
                  <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('register')} aria-label="Toggle password">
                    {showPw.register ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />

              <Button type="submit" variant="primary" size="lg" disabled={actionLoading}>
                {actionLoading ? 'Creating Account...' : 'Create Account'}
              </Button>

              <div className="portal-switch-row">
                <span>Already have an account?</span>
                <button type="button" className="link-text-btn" onClick={() => setViewMode('LOGIN')}>
                  Sign In
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 4: Verify 6-digit Email OTP                     */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'VERIFY_OTP' && (
          <div className="portal-auth-card">
            <div className="portal-auth-icon-wrap">
              <Mail size={24} />
            </div>
            <h1 className="portal-auth-title">Verify Email OTP</h1>
            <p className="portal-auth-desc">
              Enter the 6-digit verification code sent to <strong>{pendingEmail || registerForm.email}</strong>.
            </p>

            <form onSubmit={handleVerifyOtpSubmit} noValidate className="portal-modal-form">
              <div className="portal-otp-input-wrap">
                <Input
                  label="6-Digit Verification Code *"
                  placeholder="Enter 6-digit code"
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (portalFormErrors.otp) setPortalFormErrors((p) => ({ ...p, otp: '' }));
                  }}
                  error={portalFormErrors.otp}
                  maxLength={6}
                  required
                />
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={actionLoading}>
                {actionLoading ? 'Verifying OTP...' : 'Verify & Continue'}
              </Button>

              <div className="portal-switch-row">
                <button type="button" className="link-text-btn" onClick={handleResendOtp}>
                  Didn't receive code? Resend OTP
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 5: Forgot Password                              */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'FORGOT_PW' && (
          <div className="portal-auth-card">
            <div className="portal-auth-icon-wrap">
              <KeyRound size={24} />
            </div>
            <h1 className="portal-auth-title">Reset Password</h1>
            <p className="portal-auth-desc">
              Enter your registered email address and we'll send you a 6-digit password reset code.
            </p>

            <form onSubmit={handleForgotPasswordSubmit} noValidate className="portal-modal-form">
              <Input
                label="Email Address *"
                type="email"
                placeholder="Enter email address"
                value={forgotEmail}
                onChange={(e) => {
                  setForgotEmail(e.target.value);
                  if (portalFormErrors.forgotEmail) setPortalFormErrors((p) => ({ ...p, forgotEmail: '' }));
                }}
                error={portalFormErrors.forgotEmail}
                required
              />

              <Button type="submit" variant="primary" size="lg" disabled={actionLoading}>
                {actionLoading ? 'Sending OTP...' : 'Send Reset OTP'}
              </Button>

              <div className="portal-switch-row">
                <button type="button" className="link-text-btn" onClick={() => setViewMode('RESET_PW')}>
                  Already have an OTP?
                </button>
                <span>•</span>
                <button type="button" className="link-text-btn" onClick={() => setViewMode('LOGIN')}>
                  Back to Sign In
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 5B: Complete Reset Password via OTP             */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'RESET_PW' && (
          <div className="portal-auth-card">
            <div className="portal-auth-icon-wrap">
              <KeyRound size={24} />
            </div>
            <h1 className="portal-auth-title">Set New Password</h1>
            <p className="portal-auth-desc">
              Enter the 6-digit reset OTP sent to your email along with your new password.
            </p>

            <form onSubmit={handleResetPasswordSubmit} noValidate className="portal-modal-form">
              <Input
                label="Registered Email *"
                type="email"
                placeholder="Enter email address"
                value={resetForm.email}
                onChange={(e) => {
                  setResetForm((prev) => ({ ...prev, email: e.target.value }));
                  if (portalFormErrors.resetEmail) setPortalFormErrors((p) => ({ ...p, resetEmail: '' }));
                }}
                error={portalFormErrors.resetEmail}
                required
              />

              <div className="portal-otp-input-wrap">
                <Input
                  label="6-Digit Reset OTP *"
                  placeholder="Enter 6-digit code"
                  value={resetForm.otp}
                  onChange={(e) => {
                    setResetForm((prev) => ({ ...prev, otp: e.target.value.replace(/\D/g, '').slice(0, 6) }));
                    if (portalFormErrors.resetOtp) setPortalFormErrors((p) => ({ ...p, resetOtp: '' }));
                  }}
                  error={portalFormErrors.resetOtp}
                  maxLength={6}
                  required
                />
              </div>

              <Input
                label="New Password *"
                type={showPw.reset ? 'text' : 'password'}
                placeholder="Create new password"
                value={resetForm.newPassword}
                onChange={(e) => {
                  setResetForm((prev) => ({ ...prev, newPassword: e.target.value }));
                  if (portalFormErrors.resetPassword) setPortalFormErrors((p) => ({ ...p, resetPassword: '' }));
                }}
                error={portalFormErrors.resetPassword}
                required
                rightElement={
                  <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('reset')} aria-label="Toggle password">
                    {showPw.reset ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />

              <Button type="submit" variant="primary" size="lg" disabled={actionLoading}>
                {actionLoading ? 'Updating Password...' : 'Reset Password'}
              </Button>

              <div className="portal-switch-row">
                <button type="button" className="link-text-btn" onClick={() => setViewMode('LOGIN')}>
                  Back to Sign In
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* VIEW 6: Authenticated Client Portal Hub */}
        {/* ---------------------------------------------------- */}
        {viewMode === 'PORTAL' && (
          <div className="portal-hub-container">
            {/* Firm Selector & Welcome Row */}
            <div className="portal-welcome-row">
              <div>
                <h1 className="portal-heading">Welcome, {clientProfile?.fullName || 'Client'}</h1>
                <p className="portal-subheading">
                  Review your active projects, approve drawings, chat with your studio team, and access project documents.
                </p>
                {linkSummary && firmScope === 'LINK' && (
                  <div className="portal-summary-pills">
                    <span className={`summary-pill-badge ${(linkSummary.pendingApprovals || linkSummary.pendingApprovalsCount || 0) > 0 ? 'has-pending' : ''}`}>
                      <FileCheck2 size={12} />
                      <span>{linkSummary.pendingApprovals ?? linkSummary.pendingApprovalsCount ?? 0} Pending Approvals</span>
                    </span>
                    <span className={`summary-pill-badge ${(linkSummary.unreadMessages || linkSummary.unreadChatCount || 0) > 0 ? 'has-unread' : ''}`}>
                      <MessageCircle size={12} />
                      <span>{linkSummary.unreadMessages ?? linkSummary.unreadChatCount ?? 0} Unread Messages</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Connected Firm Switcher */}
              <div className="portal-firm-switcher">
                <span className="firm-switcher-label">Connected Firm:</span>
                {firmLinks.length === 0 ? (
                  <Badge variant="neutral">No Firms Linked Yet</Badge>
                ) : (
                  <div className="portal-firm-select-wrap">
                    <Select
                      size="sm"
                      id="portal-firm-switcher"
                      value={firmScope === 'ALL' ? 'ALL' : (selectedLink?._id || selectedLink?.id || '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'ALL') {
                          setFirmScope('ALL');
                        } else {
                          setFirmScope('LINK');
                          const match = firmLinks.find((l) => (l._id || l.id) === val);
                          if (match) setSelectedLink(match);
                        }
                      }}
                      options={[
                        { value: 'ALL', label: `All Connected Firms (${firmLinks.length})` },
                        ...firmLinks.map((link) => ({
                          value: link._id || link.id,
                          label: link.companyName || link.company?.name || 'Architectural Studio'
                        }))
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Portal Hub Navigation Tabs */}
            <div className="portal-tabs-nav">
              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'projects' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('projects')}
              >
                <Briefcase size={15} />
                <span>Curated Projects ({firmProjects.length})</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'approvals' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('approvals')}
              >
                <FileCheck2 size={15} />
                <span>Approvals ({portalApprovals.length})</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'chat' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('chat')}
              >
                <MessageSquare size={15} />
                <span>Studio Chat ({chatThreads.length || firmProjects.length})</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'files' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('files')}
              >
                <FileText size={15} />
                <span>Drawings &amp; Files ({projectFiles.length})</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'portfolio' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('portfolio')}
              >
                <Sparkles size={15} />
                <span>Firm Portfolio ({firmPortfolio.length})</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'connect_code' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('connect_code')}
              >
                <KeyRound size={15} />
                <span>Connect Code &amp; Firms</span>
              </button>

              <button
                type="button"
                className={`portal-tab-btn ${activePortalTab === 'profile' ? 'active' : ''}`}
                onClick={() => setActivePortalTab('profile')}
              >
                <User size={15} />
                <span>Profile &amp; Security</span>
              </button>
            </div>

            {/* Tab 1: Curated Projects View */}
            {activePortalTab === 'projects' && (
              <div className="portal-tab-content">
                {(loading || resourcesLoading) ? (
                  <div className="portal-loading-box">
                    <Loader2 size={24} className="portal-spin" />
                    <span>Loading your curated projects...</span>
                  </div>
                ) : firmProjects.length === 0 ? (
                  <div className="portal-empty-card">
                    <EmptyState
                      icon={Building}
                      title="No Active Projects"
                      message="There are currently no active projects linked to this studio connection. Generate a Connect Code to link with an architectural firm."
                      actionButton={
                        <Button size="sm" variant="primary" icon={KeyRound} onClick={() => setActivePortalTab('connect_code')}>
                          Manage Connect Code
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div className="portal-projects-grid">
                    {firmProjects.map((p) => {
                      const isSelected = (selectedProject?._id || selectedProject?.id) === (p._id || p.id);
                      return (
                        <div
                          key={p._id || p.id}
                          className={`portal-project-card ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => setSelectedProject(p)}
                        >
                          <div className="project-card-header">
                            <span className="project-code-badge">{p.code || 'PRJ'}</span>
                            <Badge variant={p.status === 'ACTIVE' ? 'success' : 'neutral'}>
                              {p.status || 'ACTIVE'}
                            </Badge>
                          </div>
                          <h3 className="project-title">{p.title || p.name}</h3>
                          <p className="project-loc">{p.siteAddress || p.city || 'Gujarat, India'}</p>

                          <div className="project-specs-list">
                            {p.projectManager && (
                              <div className="spec-row">
                                <span className="spec-label">Project Manager</span>
                                <span className="spec-val">{p.projectManager.name || p.projectManager}</span>
                              </div>
                            )}
                            {p.currentStage && (
                              <div className="spec-row">
                                <span className="spec-label">Current Stage</span>
                                <span className="spec-val">{p.currentStage}</span>
                              </div>
                            )}
                          </div>

                          <div className="project-card-footer">
                            <span className="view-detail-link">
                              {isSelected ? 'Viewing Project →' : 'Select Project'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Selected Project Full Curated View */}
                {selectedProject && (
                  <div className="selected-project-detail-box">
                    <div className="detail-header-row">
                      <div>
                        <h2 className="detail-heading">{projectDetail?.title || projectDetail?.name || selectedProject.title || selectedProject.name}</h2>
                        <p className="detail-sub">
                          {projectDetail?.companyName || selectedLink?.companyName || 'Architectural Studio'} • {projectDetail?.code || selectedProject.code || 'PRJ'}
                        </p>
                      </div>
                      {typeof projectDetail?.progressPercent === 'number' && (
                        <Badge variant="success">{projectDetail.progressPercent}% Complete</Badge>
                      )}
                    </div>

                    {typeof projectDetail?.progressPercent === 'number' && (
                      <div className="portal-progress-bar-wrap">
                        <div className="portal-progress-track">
                          <div
                            className="portal-progress-fill"
                            style={{ width: `${Math.min(100, Math.max(0, projectDetail.progressPercent))}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="detail-grid-3">
                      <div className="detail-kpi-card">
                        <span className="kpi-label">LOCATION</span>
                        <span className="kpi-val">{projectDetail?.site?.city || projectDetail?.siteAddress || selectedProject.siteAddress || selectedProject.city || '—'}</span>
                      </div>
                      <div className="detail-kpi-card">
                        <span className="kpi-label">PROJECT MANAGER</span>
                        <span className="kpi-val">{projectDetail?.manager?.name || projectDetail?.projectManager?.name || selectedProject.projectManager?.name || 'Lead Architect'}</span>
                      </div>
                      <div className="detail-kpi-card">
                        <span className="kpi-label">STATUS</span>
                        <span className="kpi-val">{projectDetail?.status || selectedProject.status || 'ACTIVE'}</span>
                      </div>
                    </div>

                    {Array.isArray(projectDetail?.stages) && projectDetail.stages.length > 0 && (
                      <div>
                        <h3 className="portal-stages-heading">Architectural &amp; Execution Stages ({projectDetail.stages.length})</h3>
                        <div className="portal-stages-list">
                          {projectDetail.stages.map((stg, idx) => {
                            const st = String(stg.status || 'NOT_STARTED').toUpperCase();
                            return (
                              <div
                                key={stg._id || stg.id || idx}
                                className={`portal-stage-item ${st === 'DONE' || st === 'COMPLETED' ? 'is-done' : st === 'IN_PROGRESS' ? 'is-active' : ''}`}
                              >
                                <div className="portal-stage-head">
                                  <strong className="portal-stage-name">{stg.name || stg.title}</strong>
                                  <Badge variant={st === 'DONE' || st === 'COMPLETED' ? 'success' : st === 'IN_PROGRESS' ? 'warning' : 'neutral'}>
                                    {st.replace('_', ' ')}
                                  </Badge>
                                </div>
                                {stg.code && <span className="portal-stage-code">{stg.code}</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Client Portal Approvals */}
            {activePortalTab === 'approvals' && (
              <div className="portal-tab-content">
                {resourcesLoading ? (
                  <div className="portal-loading-box">
                    <Loader2 size={24} className="portal-spin" />
                    <span>Loading approval requests...</span>
                  </div>
                ) : portalApprovals.length === 0 ? (
                  <div className="portal-empty-card">
                    <EmptyState
                      icon={FileCheck2}
                      title="No Approval Requests"
                      message="When your architectural studio submits drawings, finishes, or BOQs for client sign-off, they will appear here."
                    />
                  </div>
                ) : (
                  <div className="portal-approvals-grid">
                    <div className="portal-approvals-list">
                      {portalApprovals.map((appr) => {
                        const aId = appr._id || appr.id;
                        const isSel = (selectedApproval?._id || selectedApproval?.id) === aId;
                        const st = String(appr.status || 'PENDING').toUpperCase();
                        return (
                          <div
                            key={aId}
                            className={`portal-approval-card ${isSel ? 'is-selected' : ''}`}
                            onClick={() => setSelectedApproval(appr)}
                          >
                            <div className="portal-approval-card-head">
                              <span className="project-code-badge">{appr.code || appr.drawingNo || 'SIGN-OFF'}</span>
                              <Badge variant={st === 'APPROVED' ? 'success' : st === 'REJECTED' ? 'danger' : 'warning'}>
                                {st.replace('_', ' ')}
                              </Badge>
                            </div>
                            <h4 className="portal-approval-card-title">{appr.title || appr.subject || 'Approval Request'}</h4>
                            <p className="portal-approval-card-meta">
                              {appr.project?.name || appr.projectName || 'Project'} • {appr.createdAt ? new Date(appr.createdAt).toLocaleDateString() : 'Recent'}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="portal-approval-detail-panel">
                      {approvalLoading ? (
                        <div className="portal-loading-box" style={{ border: 'none' }}>
                          <Loader2 size={22} className="portal-spin" />
                          <span>Loading approval items &amp; attachments...</span>
                        </div>
                      ) : !selectedApproval ? (
                        <EmptyState
                          icon={FileCheck2}
                          title="Select an Approval Request"
                          message="Choose an item from the left list to inspect drawings and record your decision."
                        />
                      ) : (
                        <>
                          <div className="portal-approval-detail-header">
                            <div>
                              <h3 className="detail-heading">
                                {(approvalDetail || selectedApproval).title || (approvalDetail || selectedApproval).subject || 'Approval Request'}
                              </h3>
                              <p className="detail-sub">
                                {(approvalDetail || selectedApproval).description || 'Review submitted drawings/items and record your sign-off.'}
                              </p>
                            </div>
                            <Badge variant={String((approvalDetail || selectedApproval).status).toUpperCase() === 'APPROVED' ? 'success' : 'warning'}>
                              {String((approvalDetail || selectedApproval).status || 'PENDING').replace('_', ' ')}
                            </Badge>
                          </div>

                          {(Array.isArray((approvalDetail || selectedApproval).items) && (approvalDetail || selectedApproval).items.length > 0
                            ? (approvalDetail || selectedApproval).items
                            : [approvalDetail || selectedApproval]
                          ).map((item, idx) => {
                            const itemId = item._id || item.id;
                            const itemStatus = String(item.decision || item.status || 'PENDING').toUpperCase();
                            const hasDownloadableAsset = Boolean(item.fileId || item.assetUrl || item.hasAsset);
                            return (
                              <div key={itemId || idx} className="portal-approval-item-box">
                                <div className="portal-approval-item-head">
                                  <div>
                                    <strong style={{ fontSize: '14px', color: '#1E1A17' }}>{item.title || item.name || `Drawing Item ${idx + 1}`}</strong>
                                    {item.version && <span style={{ marginLeft: '8px', fontSize: '11.5px', color: '#7B6F62' }}>({item.version})</span>}
                                  </div>
                                  <div className="portal-header-actions">
                                    <Badge variant={itemStatus === 'APPROVED' ? 'success' : itemStatus === 'REJECTED' ? 'danger' : 'warning'}>
                                      {itemStatus.replace('_', ' ')}
                                    </Badge>
                                    {hasDownloadableAsset && itemId && (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={Download}
                                        onClick={() => handleDownloadApprovalAsset(item)}
                                      >
                                        Asset
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                {itemId && (
                                  <>
                                    <input
                                      type="text"
                                      className="portal-inline-input"
                                      placeholder="Optional decision note or change instructions..."
                                      value={approvalDecisionRemarks[itemId] || ''}
                                      onChange={(e) => setApprovalDecisionRemarks((prev) => ({ ...prev, [itemId]: e.target.value }))}
                                    />
                                    <div className="portal-decision-bar">
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        icon={Check}
                                        disabled={approvalActionLoading}
                                        onClick={() => handleApprovalDecision(itemId, 'APPROVED')}
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={RotateCcw}
                                        disabled={approvalActionLoading}
                                        onClick={() => handleApprovalDecision(itemId, 'CHANGES_REQUESTED')}
                                      >
                                        Request Changes
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="danger"
                                        icon={Trash2}
                                        disabled={approvalActionLoading}
                                        onClick={() => handleApprovalDecision(itemId, 'REJECTED')}
                                      >
                                        Reject
                                      </Button>
                                    </div>

                                    {Array.isArray(item.comments) && item.comments.length > 0 && (
                                      <div className="portal-comments-list">
                                        {item.comments.map((cm, cIdx) => (
                                          <div key={cm._id || cIdx} className="portal-comment-item">
                                            <strong>{cm.authorName || cm.author?.name || 'Reviewer'}: </strong>
                                            <span>{cm.comment || cm.text || cm.body}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    <div className="portal-inline-input-row">
                                      <input
                                        type="text"
                                        className="portal-inline-input"
                                        placeholder="Add a comment or question on this item..."
                                        value={approvalCommentInputs[itemId] || ''}
                                        onChange={(e) => setApprovalCommentInputs((prev) => ({ ...prev, [itemId]: e.target.value }))}
                                      />
                                      <Button
                                        size="md"
                                        variant="secondary"
                                        icon={Send}
                                        disabled={approvalActionLoading || !(approvalCommentInputs[itemId] || '').trim()}
                                        onClick={() => handleAddApprovalItemComment(itemId)}
                                      >
                                        Comment
                                      </Button>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Client-Firm Project Chat */}
            {activePortalTab === 'chat' && (
              <div className="portal-tab-content">
                {!selectedLink || firmScope === 'ALL' ? (
                  <div className="portal-empty-card">
                    <EmptyState
                      icon={MessageSquare}
                      title="Select a Design Firm"
                      message="Choose a specific connected architectural firm in the top switcher to open project chat threads."
                    />
                  </div>
                ) : (
                  <div className="portal-chat-grid">
                    <div className="portal-chat-threads">
                      <div className="portal-chat-threads-header">
                        Project Threads ({chatThreads.length || firmProjects.length})
                      </div>
                      {(chatThreads.length > 0 ? chatThreads : firmProjects.map((p) => ({
                        projectId: p._id || p.id,
                        projectName: p.title || p.name,
                        projectCode: p.code,
                        unreadCount: 0
                      }))).map((th, idx) => {
                        const pId = th.projectId?._id || th.projectId || th.project?._id || th._id || th.id;
                        const pTitle = th.projectName || th.project?.name || th.title || th.name || `Project ${idx + 1}`;
                        const active = String(selectedChatProjectId) === String(pId);
                        return (
                          <button
                            key={pId || idx}
                            type="button"
                            className={`portal-chat-thread-btn ${active ? 'is-active' : ''}`}
                            onClick={() => setSelectedChatProjectId(pId)}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div className="portal-chat-thread-title">{pTitle}</div>
                              {th.lastMessage?.text && (
                                <div className="portal-chat-thread-preview">{th.lastMessage.text}</div>
                              )}
                            </div>
                            {th.unreadCount > 0 && <Badge variant="success">{th.unreadCount}</Badge>}
                          </button>
                        );
                      })}
                    </div>

                    <div className="portal-chat-main">
                      {chatLoading ? (
                        <div className="portal-loading-box" style={{ flex: 1, border: 'none' }}>
                          <Loader2 size={22} className="portal-spin" />
                          <span>Loading conversation...</span>
                        </div>
                      ) : (
                        <div className="portal-chat-messages">
                          {chatMessages.length === 0 ? (
                            <div style={{ margin: 'auto', textAlign: 'center', color: '#7B6F62', fontSize: '13px' }}>
                              No messages yet for this project. Send a message to your architectural team below.
                            </div>
                          ) : (
                            chatMessages.map((msg, mIdx) => {
                              const mId = msg._id || msg.id;
                              const isMine = msg.senderType === 'CLIENT' || msg.isOwn || msg.senderRole === 'CLIENT';
                              const body = msg.text || msg.body || msg.message || msg.content || '';
                              return (
                                <div key={mId || mIdx} className={`portal-chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}>
                                  <div className="portal-chat-bubble">
                                    <div>{body}</div>
                                    <div className="portal-chat-meta-row">
                                      <span>
                                        {msg.senderName || (isMine ? 'You' : 'Studio Team')} • {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                      </span>
                                      {isMine && mId && (
                                        <button
                                          type="button"
                                          className="portal-chat-delete-btn"
                                          onClick={() => handleDeletePortalMessage(mId)}
                                          title="Delete message"
                                        >
                                          <Trash2 size={11} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}

                      <form onSubmit={handleSendPortalChat} className="portal-chat-composer">
                        <input
                          type="text"
                          className="portal-inline-input"
                          placeholder="Write a message to your architect..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={!selectedChatProjectId || chatSending}
                        />
                        <Button type="submit" variant="primary" size="md" icon={Send} disabled={!selectedChatProjectId || !chatInput.trim() || chatSending}>
                          {chatSending ? 'Sending...' : 'Send'}
                        </Button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Shared Drawings & Files */}
            {activePortalTab === 'files' && (
              <div className="portal-tab-content">
                <div className="portal-table-card">
                  <div className="table-header-row">
                    <div>
                      <h3 className="table-header-title">
                        Shared Drawings &amp; Documents {selectedProject ? `• ${selectedProject.title || selectedProject.name}` : ''}
                      </h3>
                      <p className="table-header-sub">
                        Documents and drawing sheets shared by your design firm
                      </p>
                    </div>
                    {firmProjects.length > 0 && (
                      <div className="portal-firm-select-wrap">
                        <Select
                          size="sm"
                          value={selectedProject?._id || selectedProject?.id || ''}
                          onChange={(e) => {
                            const match = firmProjects.find((p) => (p._id || p.id) === e.target.value);
                            if (match) setSelectedProject(match);
                          }}
                          options={firmProjects.map((p) => ({
                            value: p._id || p.id,
                            label: `${p.code ? `${p.code} · ` : ''}${p.title || p.name}`
                          }))}
                        />
                      </div>
                    )}
                  </div>

                  {filesLoading ? (
                    <div className="portal-loading-box" style={{ border: 'none' }}>
                      <Loader2 size={22} className="portal-spin" />
                      <span>Loading shared files...</span>
                    </div>
                  ) : projectFiles.length === 0 ? (
                    <div className="portal-empty-card" style={{ border: 'none' }}>
                      <EmptyState
                        icon={FolderOpen}
                        title="No Shared Documents Yet"
                        message="No documents or drawings have been published for the selected project yet."
                      />
                    </div>
                  ) : (
                    <div className="portal-table-scroll">
                      <table className="portal-data-table">
                        <thead>
                          <tr>
                            <th>Document Title</th>
                            <th>Shared Date</th>
                            <th>Size</th>
                            <th style={{ textAlign: 'right' }}>Download</th>
                          </tr>
                        </thead>
                        <tbody>
                          {projectFiles.map((f) => (
                            <tr key={f._id || f.id}>
                              <td>
                                <div className="drawing-title-cell">
                                  <span className="sheet-title">{f.name || f.title}</span>
                                  <span className="sheet-size">{f.mimeType || 'Document'}</span>
                                </div>
                              </td>
                              <td>{f.sharedAt ? new Date(f.sharedAt).toLocaleDateString() : 'Recent'}</td>
                              <td>{f.sizeBytes ? `${(f.sizeBytes / 1024).toFixed(0)} KB` : '—'}</td>
                              <td style={{ textAlign: 'right' }}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon={Download}
                                  onClick={() => handleDownloadFile(f)}
                                >
                                  Download
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 5: Firm Portfolio Showcase */}
            {activePortalTab === 'portfolio' && (
              <div className="portal-tab-content">
                {firmScope === 'ALL' || !selectedLink ? (
                  <div className="portal-empty-card">
                    <EmptyState
                      icon={Sparkles}
                      title="Select a Specific Design Firm"
                      message="Choose a single studio in the top Connected Firm switcher to browse that studio's public portfolio showcase."
                    />
                  </div>
                ) : firmPortfolio.length === 0 ? (
                  <div className="portal-empty-card">
                    <EmptyState
                      icon={Sparkles}
                      title="No Portfolio Items Published"
                      message="This studio has not published any public portfolio showcase projects yet."
                    />
                  </div>
                ) : (
                  <div className="portal-projects-grid">
                    {firmPortfolio.map((item) => (
                      <div key={item._id || item.id} className="portal-project-card">
                        <span className="project-code-badge">{item.code || 'PRT'}</span>
                        <h3 className="project-title">{item.title}</h3>
                        <p className="project-loc">{item.portfolio?.city || item.category || 'Architecture'}</p>
                        {item.description && <p className="portal-subheading" style={{ marginTop: '4px' }}>{item.description}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 6: My Connect Code */}
            {activePortalTab === 'connect_code' && (
              <div className="portal-tab-content">
                <div className="portal-auth-card is-wide-left">
                  <div className="portal-connect-header">
                    <div className="portal-auth-icon-wrap">
                      <KeyRound size={24} />
                    </div>
                    <div>
                      <h2 className="detail-heading">Unique Connect Code</h2>
                      <p className="detail-sub">
                        Single-use 10-character studio invitation code
                      </p>
                    </div>
                  </div>

                  <p className="portal-auth-desc" style={{ marginBottom: '12px' }}>
                    Provide this code to your architectural or interior design studio. They can link your client profile directly to share projects, drawings, and approvals.
                  </p>

                  {activeConnectCode?.code ? (
                    <div className="active-code-display-card">
                      <div className="code-string-row">
                        <span className="code-large-text">{activeConnectCode.code}</span>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Copy}
                          onClick={() => handleCopyCode(activeConnectCode.code)}
                        >
                          {copiedCode ? 'Copied!' : 'Copy Code'}
                        </Button>
                      </div>

                      <div className="code-expiry-row">
                        <Clock size={13} />
                        <span>
                          Expires: {activeConnectCode.expiresAt ? new Date(activeConnectCode.expiresAt).toLocaleString() : '72 Hours'}
                        </span>
                      </div>

                      <div style={{ marginTop: '16px' }}>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={handleRevokeCode}
                          disabled={actionLoading}
                        >
                          Revoke Code
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '18px 0' }}>
                      <p className="portal-subheading" style={{ marginBottom: '16px' }}>
                        No active connect code found. Generate a fresh code to link with a new design firm.
                      </p>
                      <Button
                        variant="primary"
                        icon={Plus}
                        onClick={handleGenerateCode}
                        disabled={actionLoading}
                      >
                        {actionLoading ? 'Generating...' : 'Generate New Connect Code'}
                      </Button>
                    </div>
                  )}

                  <div className="portal-security-notice">
                    <Shield size={16} style={{ flexShrink: 0 }} />
                    <span>
                      Connect Codes expire automatically once redeemed or after 72 hours so your client links remain private and secure.
                    </span>
                  </div>

                  {/* Connected Design Firms Management */}
                  <div className="portal-linked-firms-section">
                    <h3 className="portal-stages-heading">
                      Connected Design Firms ({firmLinks.length})
                    </h3>
                    {firmLinks.length === 0 ? (
                      <p className="portal-subheading">No firms connected yet.</p>
                    ) : (
                      <div className="portal-comments-list" style={{ gap: '8px' }}>
                        {firmLinks.map((lnk) => {
                          const lId = lnk._id || lnk.id;
                          return (
                            <div key={lId} className="portal-linked-firm-row">
                              <div>
                                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#1E1A17' }}>
                                  {lnk.companyName || lnk.company?.name || 'Architectural Studio'}
                                </div>
                                <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>
                                  Status: {lnk.status || 'ACTIVE'} {lnk.accessExpiresAt ? `• Expires ${new Date(lnk.accessExpiresAt).toLocaleDateString()}` : ''}
                                </div>
                              </div>
                              <Button variant="danger" size="sm" icon={Unlink} disabled={actionLoading} onClick={() => handleDisconnectFirm(lnk)}>
                                Disconnect
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 7: Profile & Security */}
            {activePortalTab === 'profile' && (
              <div className="portal-tab-content">
                <div className="portal-profile-grid">
                  <div className="portal-section-card">
                    <h3 className="portal-section-title">Account Profile</h3>
                    <form onSubmit={handleUpdateClientProfile} noValidate className="portal-modal-form">
                      <Input
                        label="Full Name *"
                        value={profileForm.fullName}
                        onChange={(e) => {
                          setProfileForm((p) => ({ ...p, fullName: e.target.value }));
                          if (portalFormErrors.profName) setPortalFormErrors((p) => ({ ...p, profName: '' }));
                        }}
                        error={portalFormErrors.profName}
                        required
                      />
                      <Input
                        label="Email Address"
                        type="email"
                        value={clientProfile?.email || ''}
                        disabled
                      />
                      <Input
                        label="Phone Number"
                        type="tel"
                        isPhone={true}
                        placeholder="Enter phone number"
                        value={profileForm.phone}
                        onChange={(e) => {
                          setProfileForm((p) => ({ ...p, phone: e.target.value }));
                          if (portalFormErrors.profPhone) setPortalFormErrors((p) => ({ ...p, profPhone: '' }));
                        }}
                        error={portalFormErrors.profPhone}
                      />
                      <Button type="submit" variant="primary" size="md" disabled={profileSaving}>
                        {profileSaving ? 'Saving...' : 'Save Profile'}
                      </Button>
                    </form>
                  </div>

                  <div className="portal-section-card">
                    <h3 className="portal-section-title">Change Password</h3>
                    <form onSubmit={handleChangeClientPassword} noValidate className="portal-modal-form">
                      <Input
                        label="Current Password *"
                        type={showPw.current ? 'text' : 'password'}
                        value={pwForm.currentPassword}
                        onChange={(e) => {
                          setPwForm((p) => ({ ...p, currentPassword: e.target.value }));
                          if (portalFormErrors.curPw) setPortalFormErrors((p) => ({ ...p, curPw: '' }));
                        }}
                        error={portalFormErrors.curPw}
                        required
                        rightElement={
                          <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('current')} aria-label="Toggle password">
                            {showPw.current ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        }
                      />
                      <Input
                        label="New Password *"
                        type={showPw.next ? 'text' : 'password'}
                        placeholder="Enter new password"
                        value={pwForm.newPassword}
                        onChange={(e) => {
                          setPwForm((p) => ({ ...p, newPassword: e.target.value }));
                          if (portalFormErrors.newPw) setPortalFormErrors((p) => ({ ...p, newPw: '' }));
                        }}
                        error={portalFormErrors.newPw}
                        required
                        rightElement={
                          <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('next')} aria-label="Toggle password">
                            {showPw.next ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        }
                      />
                      <Input
                        label="Confirm New Password *"
                        type={showPw.confirm ? 'text' : 'password'}
                        value={pwForm.confirmPassword}
                        onChange={(e) => {
                          setPwForm((p) => ({ ...p, confirmPassword: e.target.value }));
                          if (portalFormErrors.confPw) setPortalFormErrors((p) => ({ ...p, confPw: '' }));
                        }}
                        error={portalFormErrors.confPw}
                        required
                        rightElement={
                          <button type="button" className="portal-pw-toggle-btn" onClick={() => togglePw('confirm')} aria-label="Toggle password">
                            {showPw.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        }
                      />
                      <Button type="submit" variant="secondary" size="md" disabled={profileSaving}>
                        Update Password
                      </Button>
                    </form>

                    <div className="portal-danger-zone">
                      <h4 className="portal-danger-title">Deactivate Client Account</h4>
                      <p className="portal-subheading" style={{ marginBottom: '10px' }}>
                        Deactivating revokes all active studio portal links. Type <strong>DELETE</strong> to confirm.
                      </p>
                      <div className="portal-inline-input-row">
                        <input
                          type="text"
                          className="portal-inline-input"
                          placeholder="Type DELETE"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                        />
                        <Button
                          variant="danger"
                          size="md"
                          disabled={profileSaving || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                          onClick={handleDeactivateClientAccount}
                        >
                          Deactivate
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <ConfirmationModal
        isOpen={Boolean(disconnectModalLink)}
        onClose={() => setDisconnectModalLink(null)}
        onConfirm={confirmDisconnectFirm}
        title="Disconnect Design Firm"
        message={`Are you sure you want to disconnect from ${disconnectModalLink?.companyName || disconnectModalLink?.company?.name || 'this design firm'}? You will lose access to shared projects until re-linked.`}
        confirmText="Disconnect Firm"
        variant="danger"
        isLoading={actionLoading}
      />
    </div>
  );
}

export default ClientPortalPage;
