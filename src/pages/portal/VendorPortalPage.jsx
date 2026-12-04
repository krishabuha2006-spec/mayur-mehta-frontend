import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileSpreadsheet,
  ClipboardCheck,
  KeyRound,
  Building2,
  LogOut,
  RefreshCw,
  Send,
  Save,
  RotateCcw,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  Upload,
  Lock,
  Search,
  Image as ImageIcon,
  X,
  Loader2
} from 'lucide-react';
import { vendorPortalService } from '../../services/vendorPortalService';
import { MayurMehtaLogo } from '../../components/common/MayurMehtaLogo/MayurMehtaLogo';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { EmptyState } from '../../components/common/EmptyState/EmptyState';
import { Modal } from '../../components/common/Modal/Modal';
import { Toast } from '../../components/common/Toast/Toast';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatCurrency } from '../../utils/formatCurrency';
import './VendorPortalPage.css';

const getId = (obj) => obj?._id || obj?.id || '';

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatPaise(val) {
  if (val === undefined || val === null) return '₹0';
  return formatCurrency(Math.round(Number(val) / 100));
}

export function VendorPortalPage() {
  const { code: urlCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const photoInputRef = useRef(null);

  const requestedView = (searchParams.get('view') || '').toUpperCase();
  const urlResetToken = searchParams.get('token') || '';
  const allowedVendorViews = ['LOGIN', 'REGISTER', 'FORGOT', 'RESET'];
  const initialVendorView = allowedVendorViews.includes(requestedView)
    ? requestedView
    : (urlResetToken ? 'RESET' : 'LOGIN');

  // 'LOGIN' | 'REGISTER' | 'FORGOT' | 'RESET' | 'PORTAL'
  const [viewMode, setViewMode] = useState(vendorPortalService.isLoggedIn() ? 'PORTAL' : initialVendorView);
  const [authLoading, setAuthLoading] = useState(false);

  // Auth forms & password visibility toggles
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [registerForm, setRegisterForm] = useState({ fullName: '', companyName: '', email: '', phone: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ token: urlResetToken, newPassword: '' });
  const [showPasswordMap, setShowPasswordMap] = useState({
    login: false,
    register: false,
    reset: false,
    currentPw: false,
    newPw: false
  });

  // Portal Authenticated State
  const [vendorMe, setVendorMe] = useState(null);
  const [links, setLinks] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [portalTab, setPortalTab] = useState('rfqs'); // 'rfqs' | 'work-orders' | 'account'
  const [connectCode, setConnectCode] = useState(urlCode || '');
  const [redeeming, setRedeeming] = useState(false);

  // Password Change
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changingPw, setChangingPw] = useState(false);

  // RFQs & Quotes
  const [rfqs, setRfqs] = useState([]);
  const [rfqsLoading, setRfqsLoading] = useState(false);
  const [rfqSearch, setRfqSearch] = useState('');
  const [rfqStatusFilter, setRfqStatusFilter] = useState('ALL');
  const [rfqModalOpen, setRfqModalOpen] = useState(false);
  const [rfqModalLoading, setRfqModalLoading] = useState(false);
  const [rfqDetail, setRfqDetail] = useState(null);
  const [myQuote, setMyQuote] = useState(null);
  const [quoteRates, setQuoteRates] = useState({});
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteActionLoading, setQuoteActionLoading] = useState(false);
  const [rfqConfirmAction, setRfqConfirmAction] = useState(null); // null | 'withdraw' | 'decline'
  const [rfqConfirmReason, setRfqConfirmReason] = useState('');

  // Work Orders & Updates
  const [workOrders, setWorkOrders] = useState([]);
  const [woLoading, setWoLoading] = useState(false);
  const [woModalOpen, setWoModalOpen] = useState(false);
  const [woModalLoading, setWoModalLoading] = useState(false);
  const [woDetail, setWoDetail] = useState(null);
  const [woUpdates, setWoUpdates] = useState([]);
  const [updForm, setUpdForm] = useState({ progressPercent: '', milestone: '', notes: '', photoUrls: '' });
  const [updPhotos, setUpdPhotos] = useState([]);
  const [submittingUpd, setSubmittingUpd] = useState(false);

  const [toast, setToast] = useState(null);
  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const onLogout = () => {
      setVendorMe(null);
      setLinks([]);
      setViewMode('LOGIN');
    };
    window.addEventListener('vendor:logout', onLogout);
    return () => window.removeEventListener('vendor:logout', onLogout);
  }, []);

  const loadProfileAndLinks = useCallback(async () => {
    if (!vendorPortalService.isLoggedIn()) return;
    try {
      const [meRes, linksRes] = await Promise.allSettled([
        vendorPortalService.getMe(),
        vendorPortalService.getLinks()
      ]);
      if (meRes.status === 'fulfilled' && meRes.value) setVendorMe(meRes.value);
      if (linksRes.status === 'fulfilled') {
        const list = Array.isArray(linksRes.value) ? linksRes.value : [];
        setLinks(list);
        if (list.length > 0) {
          const firstCid = list[0]?.companyId?._id || list[0]?.companyId || list[0]?.company?._id || getId(list[0]);
          setSelectedCompanyId((prev) => prev || String(firstCid || ''));
        }
      }
    } catch (err) {
      if (err?.response?.status === 401) {
        setViewMode('LOGIN');
      }
    }
  }, []);

  const loadRfqsAndWorkOrders = useCallback(async () => {
    if (!vendorPortalService.isLoggedIn()) return;
    setRfqsLoading(true);
    setWoLoading(true);
    try {
      const [rRes, wRes] = await Promise.allSettled([
        vendorPortalService.getRfqs(selectedCompanyId),
        vendorPortalService.getWorkOrders(selectedCompanyId)
      ]);
      if (rRes.status === 'fulfilled') setRfqs(Array.isArray(rRes.value) ? rRes.value : []);
      if (wRes.status === 'fulfilled') setWorkOrders(Array.isArray(wRes.value) ? wRes.value : []);
    } finally {
      setRfqsLoading(false);
      setWoLoading(false);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    if (viewMode === 'PORTAL') {
      loadProfileAndLinks();
    }
  }, [viewMode, loadProfileAndLinks]);

  useEffect(() => {
    if (viewMode === 'PORTAL') {
      loadRfqsAndWorkOrders();
    }
  }, [viewMode, selectedCompanyId, loadRfqsAndWorkOrders]);

  // Auth Handlers
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      await vendorPortalService.login(loginForm);
      showToast('Signed in to Vendor Portal.');
      setViewMode('PORTAL');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid vendor credentials'), 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      const res = await vendorPortalService.register(registerForm);
      if (res?.accessToken) {
        showToast('Vendor account created and signed in.');
        setViewMode('PORTAL');
      } else {
        showToast('Registration successful. Please sign in.');
        setLoginForm((p) => ({ ...p, email: registerForm.email }));
        setViewMode('LOGIN');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Registration failed'), 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      await vendorPortalService.forgotPassword(forgotEmail);
      showToast('Password reset link / token sent to your email.');
      setViewMode('RESET');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to request password reset'), 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      await vendorPortalService.resetPassword(resetForm);
      showToast('Password reset successful. Please sign in.');
      setViewMode('LOGIN');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reset password'), 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await vendorPortalService.logout();
    setVendorMe(null);
    setLinks([]);
    setRfqs([]);
    setWorkOrders([]);
    setViewMode('LOGIN');
  };

  // Profile & Connect Code handlers
  const handleRedeemCode = async (e) => {
    e.preventDefault();
    if (!connectCode.trim()) return;
    setRedeeming(true);
    try {
      await vendorPortalService.redeemConnectCode(connectCode);
      showToast('Connected with design firm cleanly.');
      setConnectCode('');
      await loadProfileAndLinks();
      await loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid or expired Connect Code'), 'error');
    } finally {
      setRedeeming(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New password and confirmation do not match.', 'error');
      return;
    }
    setChangingPw(true);
    try {
      await vendorPortalService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      });
      showToast('Vendor password updated.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to change password'), 'error');
    } finally {
      setChangingPw(false);
    }
  };

  // RFQ & Quote Modal Handlers
  const openRfqModal = async (rfq) => {
    const rid = getId(rfq);
    if (!rid) return;
    setRfqModalOpen(true);
    setRfqModalLoading(true);
    setRfqConfirmAction(null);
    setRfqConfirmReason('');
    setRfqDetail(rfq);
    setMyQuote(null);
    setQuoteRates({});
    setQuoteNotes('');
    try {
      const [detail, existingQuote] = await Promise.all([
        vendorPortalService.getRfqById(rid, selectedCompanyId),
        vendorPortalService.getMyQuote(rid, selectedCompanyId)
      ]);
      const resolvedRfq = detail || rfq;
      setRfqDetail(resolvedRfq);
      setMyQuote(existingQuote || null);

      const rateMap = {};
      const qItems = existingQuote?.items || existingQuote?.lines || [];
      qItems.forEach((qi) => {
        const iid = qi.itemId || qi.rfqItemId || getId(qi);
        if (iid) {
          rateMap[iid] = qi.unitRatePaise !== undefined ? String(Number(qi.unitRatePaise) / 100) : String(qi.unitRate || '');
        }
      });
      setQuoteRates(rateMap);
      setQuoteNotes(existingQuote?.notes || '');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load RFQ details'), 'error');
    } finally {
      setRfqModalLoading(false);
    }
  };

  const buildDraftPayload = () => {
    const boqItems = rfqDetail?.items || [];
    const lines = boqItems.map((it) => {
      const iid = getId(it);
      const qty = Number(it.quantity || 1);
      const rupeeRate = Number(quoteRates[iid] || 0);
      const unitRatePaise = Math.round(rupeeRate * 100);
      const lineTotalPaise = Math.round(unitRatePaise * qty);
      return {
        itemId: iid,
        rfqItemId: iid,
        unitRatePaise,
        ratePaise: unitRatePaise,
        lineTotalPaise,
        amountPaise: lineTotalPaise
      };
    });
    const totalAmountPaise = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);
    return {
      notes: quoteNotes.trim() || undefined,
      items: lines,
      lines,
      totalAmountPaise
    };
  };

  const handleSaveDraftQuote = async () => {
    if (!rfqDetail) return;
    setQuoteActionLoading(true);
    try {
      const saved = await vendorPortalService.saveQuoteDraft(getId(rfqDetail), selectedCompanyId, buildDraftPayload());
      setMyQuote(saved);
      showToast('Draft quote saved with exact paise totals.');
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save draft quote'), 'error');
    } finally {
      setQuoteActionLoading(false);
    }
  };

  const handleSubmitQuote = async () => {
    if (!rfqDetail) return;
    setQuoteActionLoading(true);
    try {
      let targetQuote = myQuote;
      if (!getId(targetQuote)) {
        targetQuote = await vendorPortalService.saveQuoteDraft(getId(rfqDetail), selectedCompanyId, buildDraftPayload());
      } else {
        targetQuote = await vendorPortalService.saveQuoteDraft(getId(rfqDetail), selectedCompanyId, buildDraftPayload());
      }
      const submitted = await vendorPortalService.submitQuote(getId(targetQuote), selectedCompanyId, {});
      setMyQuote(submitted || targetQuote);
      showToast('Sealed vendor bid submitted.');
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit bid'), 'error');
    } finally {
      setQuoteActionLoading(false);
    }
  };

  const handleReviseQuote = async () => {
    if (!myQuote) return;
    setQuoteActionLoading(true);
    try {
      const revised = await vendorPortalService.reviseQuote(getId(myQuote), selectedCompanyId, buildDraftPayload());
      setMyQuote(revised);
      showToast('Revised quotation submitted while RFQ gate is OPEN.');
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to revise bid'), 'error');
    } finally {
      setQuoteActionLoading(false);
    }
  };

  const handleWithdrawQuote = async () => {
    if (!myQuote) return;
    setQuoteActionLoading(true);
    try {
      await vendorPortalService.withdrawQuote(getId(myQuote), selectedCompanyId, rfqConfirmReason.trim());
      showToast('Quote withdrawn cleanly.');
      setMyQuote(null);
      setRfqConfirmAction(null);
      setRfqConfirmReason('');
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to withdraw quote'), 'error');
    } finally {
      setQuoteActionLoading(false);
    }
  };

  const handleDeclineRfq = async () => {
    if (!rfqDetail) return;
    setQuoteActionLoading(true);
    try {
      await vendorPortalService.declineRfq(getId(rfqDetail), selectedCompanyId, rfqConfirmReason.trim());
      showToast('Declined RFQ participation.');
      setRfqConfirmAction(null);
      setRfqConfirmReason('');
      setRfqModalOpen(false);
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to decline RFQ'), 'error');
    } finally {
      setQuoteActionLoading(false);
    }
  };

  // Work Order Modal Handlers
  const openWoModal = async (wo) => {
    const wid = getId(wo);
    if (!wid) return;
    setWoModalOpen(true);
    setWoModalLoading(true);
    setWoDetail(wo);
    setWoUpdates([]);
    try {
      const [detail, updates] = await Promise.all([
        vendorPortalService.getWorkOrderById(wid, selectedCompanyId),
        vendorPortalService.getWorkOrderUpdates(wid, selectedCompanyId)
      ]);
      if (detail) setWoDetail(detail);
      setWoUpdates(Array.isArray(updates) ? updates : []);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load Work Order details'), 'error');
    } finally {
      setWoModalLoading(false);
    }
  };

  const handleAcceptWo = async (wo) => {
    const wid = getId(wo);
    try {
      await vendorPortalService.acceptWorkOrder(wid, selectedCompanyId, {});
      showToast('Work Order accepted.');
      openWoModal(wo);
      loadRfqsAndWorkOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to accept Work Order'), 'error');
    }
  };

  const handleSubmitWoUpdate = async (e) => {
    e.preventDefault();
    if (!woDetail || updForm.progressPercent === '') return;
    setSubmittingUpd(true);
    const wid = getId(woDetail);
    try {
      const summaryText = [updForm.milestone.trim(), updForm.notes.trim()].filter(Boolean).join(' — ');
      const typedUrls = String(updForm.photoUrls || '')
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));

      let uploadedIds = [];
      if (updPhotos.length > 0) {
        const activeLink = links.find((l) => {
          const cid = l?.companyId?._id || l?.companyId || l?.company?._id || getId(l);
          return !selectedCompanyId || String(cid) === String(selectedCompanyId);
        }) || links[0];
        const linkId = activeLink ? getId(activeLink) : '';
        const uploadRes = await vendorPortalService.uploadFiles(linkId, updPhotos, {
          kind: 'WORK_UPDATE',
          refId: wid,
          companyId: selectedCompanyId
        });
        uploadedIds = uploadRes?.fileIds || [];
      }

      await vendorPortalService.submitWorkOrderUpdate(wid, selectedCompanyId, {
        progressPercent: Number(updForm.progressPercent),
        summary: summaryText || undefined,
        photos: [...uploadedIds, ...typedUrls]
      });
      showToast('Milestone progress update submitted (pending firm verification).');
      setUpdForm({ progressPercent: '', milestone: '', notes: '', photoUrls: '' });
      setUpdPhotos([]);
      openWoModal(woDetail);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit milestone progress update'), 'error');
    } finally {
      setSubmittingUpd(false);
    }
  };

  const togglePw = (key) => setShowPasswordMap((prev) => ({ ...prev, [key]: !prev[key] }));

  const openRfqsCount = useMemo(
    () => rfqs.filter((r) => String(r.status || 'OPEN').toUpperCase() === 'OPEN').length,
    [rfqs]
  );

  const avgWoProgress = useMemo(() => {
    if (!workOrders.length) return 0;
    const total = workOrders.reduce((acc, w) => acc + Number(w.progressPercent ?? 0), 0);
    return Math.round(total / workOrders.length);
  }, [workOrders]);

  const filteredRfqs = useMemo(() => {
    const q = rfqSearch.trim().toLowerCase();
    return rfqs.filter((r) => {
      const st = String(r.status || 'OPEN').toUpperCase();
      if (rfqStatusFilter === 'OPEN' && st !== 'OPEN') return false;
      if (rfqStatusFilter === 'CLOSED' && st === 'OPEN') return false;
      if (!q) return true;
      return (
        String(r.title || '').toLowerCase().includes(q) ||
        String(r.rfqNumber || r.code || '').toLowerCase().includes(q) ||
        String(r.category || '').toLowerCase().includes(q)
      );
    });
  }, [rfqs, rfqSearch, rfqStatusFilter]);

  const boqSummary = useMemo(() => {
    const items = rfqDetail?.items || [];
    let pricedCount = 0;
    let totalPaise = 0;
    items.forEach((it) => {
      const iid = getId(it);
      const rawRate = Number(quoteRates[iid] || 0);
      if (rawRate > 0) pricedCount += 1;
      const qty = Number(it.quantity || 1);
      totalPaise += Math.round(rawRate * 100) * qty;
    });
    return { itemCount: items.length, pricedCount, totalPaise };
  }, [rfqDetail, quoteRates]);

  // RENDER UNAUTHENTICATED PORTAL AUTH SCREENS
  if (viewMode !== 'PORTAL') {
    return (
      <div className="vp-root">
        {toast && (
          <div className="toast-container">
            <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
          </div>
        )}
        <div className="vp-auth-shell">
          <div className="vp-auth-card">
            <div className="vp-auth-brand">
              <MayurMehtaLogo size="md" color="charcoal" />
              <div>
                <h1 className="vp-auth-title">Vendor &amp; Contractor Portal</h1>
                <p className="vp-auth-subtitle">
                  Tender invitations, sealed BOQ bidding &amp; Work Order execution
                </p>
              </div>
            </div>

            {urlCode && (
              <div className="vp-url-code-banner">
                <span>Firm Invite Code Ready</span>
                <strong>{urlCode.toUpperCase()}</strong>
              </div>
            )}

            {(viewMode === 'LOGIN' || viewMode === 'REGISTER') && (
              <div className="vp-auth-tabs">
                <button
                  type="button"
                  className={`vp-auth-tab ${viewMode === 'LOGIN' ? 'is-active' : ''}`}
                  onClick={() => setViewMode('LOGIN')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`vp-auth-tab ${viewMode === 'REGISTER' ? 'is-active' : ''}`}
                  onClick={() => setViewMode('REGISTER')}
                >
                  Create Vendor Account
                </button>
              </div>
            )}

            {viewMode === 'LOGIN' && (
              <form onSubmit={handleLogin} className="vp-auth-form">
                <Input
                  label="Vendor Email *"
                  type="email"
                  placeholder="Enter email address"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                />
                <Input
                  label="Password *"
                  type={showPasswordMap.login ? 'text' : 'password'}
                  placeholder="Enter password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                  rightElement={
                    <button type="button" className="vp-pw-toggle-btn" onClick={() => togglePw('login')} aria-label="Toggle password">
                      {showPasswordMap.login ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="vp-link-btn" onClick={() => setViewMode('FORGOT')}>
                    Forgot password?
                  </button>
                </div>
                <Button type="submit" variant="primary" size="lg" disabled={authLoading}>
                  {authLoading ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>
            )}

            {viewMode === 'REGISTER' && (
              <form onSubmit={handleRegister} className="vp-auth-form">
                <div className="vp-auth-row-split">
                  <Input
                    label="Full Name *"
                    placeholder="Enter full name"
                    required
                    value={registerForm.fullName}
                    onChange={(e) => setRegisterForm((p) => ({ ...p, fullName: e.target.value }))}
                  />
                  <Input
                    label="Company Name"
                    placeholder="Enter company name"
                    value={registerForm.companyName}
                    onChange={(e) => setRegisterForm((p) => ({ ...p, companyName: e.target.value }))}
                  />
                </div>
                <div className="vp-auth-row-split">
                  <Input
                    label="Email Address *"
                    type="email"
                    placeholder="Enter email address"
                    required
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm((p) => ({ ...p, email: e.target.value }))}
                  />
                  <Input
                    label="Phone Number *"
                    type="tel"
                    isPhone={true}
                    placeholder="Enter 10-digit phone number"
                    required
                    value={registerForm.phone}
                    onChange={(e) => setRegisterForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <Input
                  label="Password *"
                  type={showPasswordMap.register ? 'text' : 'password'}
                  placeholder="Create password"
                  required
                  value={registerForm.password}
                  onChange={(e) => setRegisterForm((p) => ({ ...p, password: e.target.value }))}
                  rightElement={
                    <button type="button" className="vp-pw-toggle-btn" onClick={() => togglePw('register')} aria-label="Toggle password">
                      {showPasswordMap.register ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <Button type="submit" variant="primary" size="lg" disabled={authLoading}>
                  {authLoading ? 'Creating Account...' : 'Create Account'}
                </Button>
              </form>
            )}

            {viewMode === 'FORGOT' && (
              <form onSubmit={handleForgot} className="vp-auth-form">
                <Input
                  label="Registered Vendor Email *"
                  type="email"
                  placeholder="Enter email address"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                />
                <Button type="submit" variant="primary" size="lg" disabled={authLoading}>
                  {authLoading ? 'Sending OTP...' : 'Send Reset OTP'}
                </Button>
                <div className="vp-auth-footer-links" style={{ borderTop: 'none', paddingTop: 0 }}>
                  <button type="button" className="vp-link-btn" onClick={() => setViewMode('RESET')}>
                    Already have an OTP?
                  </button>
                  <button type="button" className="vp-link-btn" onClick={() => setViewMode('LOGIN')}>
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            {viewMode === 'RESET' && (
              <form onSubmit={handleResetPassword} className="vp-auth-form">
                <Input
                  label="Reset Token *"
                  placeholder="Paste reset token from your email"
                  required
                  value={resetForm.token}
                  onChange={(e) => setResetForm((p) => ({ ...p, token: e.target.value }))}
                />
                <Input
                  label="New Password *"
                  type={showPasswordMap.reset ? 'text' : 'password'}
                  placeholder="Create new password"
                  required
                  value={resetForm.newPassword}
                  onChange={(e) => setResetForm((p) => ({ ...p, newPassword: e.target.value }))}
                  rightElement={
                    <button type="button" className="vp-pw-toggle-btn" onClick={() => togglePw('reset')} aria-label="Toggle password">
                      {showPasswordMap.reset ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <Button type="submit" variant="primary" size="lg" disabled={authLoading}>
                  {authLoading ? 'Updating...' : 'Reset Password'}
                </Button>
                <div style={{ textAlign: 'center' }}>
                  <button type="button" className="vp-link-btn" onClick={() => setViewMode('LOGIN')}>
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            <div className="vp-auth-footer-links">
              <button type="button" className="vp-link-btn" onClick={() => navigate('/login?role=client')}>
                Client Sign In
              </button>
              <button type="button" className="vp-link-btn" onClick={() => navigate('/login')}>
                Studio Sign In
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // AUTHENTICATED VENDOR PORTAL
  return (
    <div className="vp-root">
      {toast && (
        <div className="toast-container">
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      <header className="vp-topbar">
        <div className="vp-topbar-brand">
          <MayurMehtaLogo size="sm" color="charcoal" showTagline={false} />
          <span className="vp-brand-divider" />
          <div className="vp-identity">
            <div className="vp-identity-name">
              {vendorMe?.companyName || vendorMe?.fullName || 'Vendor Portal'}
            </div>
            <div className="vp-identity-email">{vendorMe?.email || 'External Vendor Access'}</div>
          </div>
        </div>

        <div className="vp-topbar-actions">
          {links.length > 0 && (
            <div className="vp-firm-picker">
              <Building2 size={15} color="#7B6F62" />
              <div className="vp-firm-select-wrap">
                <Select
                  size="sm"
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  options={links.map((lk, idx) => ({
                    value: String(lk.companyId?._id || lk.companyId || lk.company?._id || getId(lk)),
                    label: lk.company?.name || lk.companyName || lk.firmName || `Firm ${idx + 1}`
                  }))}
                />
              </div>
            </div>
          )}
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadRfqsAndWorkOrders}>
            Refresh
          </Button>
          <Button size="sm" variant="secondary" icon={LogOut} onClick={handleLogout}>
            Sign Out
          </Button>
        </div>
      </header>

      <main className="vp-container">
        {/* Executive KPI Strip */}
        <section className="vp-kpi-strip" aria-label="Vendor summary metrics">
          <div className="vp-kpi-card">
            <span className="vp-kpi-label">Connected Firms</span>
            <span className="vp-kpi-value">{links.length}</span>
            <span className="vp-kpi-sub">Active design firm links</span>
          </div>
          <div className="vp-kpi-card">
            <span className="vp-kpi-label">Open RFQs</span>
            <span className="vp-kpi-value accent-amber">{openRfqsCount}</span>
            <span className="vp-kpi-sub">{rfqs.length} total invitations</span>
          </div>
          <div className="vp-kpi-card">
            <span className="vp-kpi-label">Work Orders</span>
            <span className="vp-kpi-value">{workOrders.length}</span>
            <span className="vp-kpi-sub">Awarded contracts</span>
          </div>
          <div className="vp-kpi-card">
            <span className="vp-kpi-label">Avg WO Progress</span>
            <span className="vp-kpi-value accent-green">{avgWoProgress}%</span>
            <span className="vp-kpi-sub">Across active execution</span>
          </div>
        </section>

        {/* Controls Bar: Tabs + Search/Status Filter */}
        <div className="vp-controls-bar">
          <nav className="vp-nav-pills">
            <button
              type="button"
              className={`vp-nav-pill ${portalTab === 'rfqs' ? 'is-active' : ''}`}
              onClick={() => setPortalTab('rfqs')}
            >
              <FileSpreadsheet size={15} />
              <span>Invited RFQs ({rfqs.length})</span>
            </button>
            <button
              type="button"
              className={`vp-nav-pill ${portalTab === 'work-orders' ? 'is-active' : ''}`}
              onClick={() => setPortalTab('work-orders')}
            >
              <ClipboardCheck size={15} />
              <span>Work Orders ({workOrders.length})</span>
            </button>
            <button
              type="button"
              className={`vp-nav-pill ${portalTab === 'account' ? 'is-active' : ''}`}
              onClick={() => setPortalTab('account')}
            >
              <KeyRound size={15} />
              <span>Connect Code &amp; Profile ({links.length})</span>
            </button>
          </nav>

          {portalTab === 'rfqs' && (
            <div className="vp-filter-row">
              <div className="vp-search-box">
                <Search size={14} className="vp-search-icon" />
                <input
                  type="text"
                  className="vp-search-input"
                  placeholder="Search RFQ title or code..."
                  value={rfqSearch}
                  onChange={(e) => setRfqSearch(e.target.value)}
                />
              </div>
              <div className="vp-status-pills">
                {['ALL', 'OPEN', 'CLOSED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`vp-status-pill ${rfqStatusFilter === st ? 'is-active' : ''}`}
                    onClick={() => setRfqStatusFilter(st)}
                  >
                    {st === 'ALL' ? 'All' : st === 'OPEN' ? 'Open' : 'Closed'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: INVITED RFQS */}
        {portalTab === 'rfqs' && (
          rfqsLoading ? (
            <div className="vp-loading-box">
              <Loader2 size={24} className="vp-spin" />
              <span>Loading invited RFQs...</span>
            </div>
          ) : filteredRfqs.length === 0 ? (
            <div className="vp-card">
              <EmptyState
                icon={FileSpreadsheet}
                title={rfqs.length === 0 ? 'No RFQ Invitations Yet' : 'No Matching RFQs'}
                message={
                  rfqs.length === 0
                    ? 'When an architecture studio invites you to bid on a tender package, it will appear here. Redeem an 8-character Connect Code to link with a firm.'
                    : 'Try clearing your search or switching the status filter.'
                }
                actionButton={
                  rfqs.length === 0 ? (
                    <Button variant="primary" size="sm" icon={KeyRound} onClick={() => setPortalTab('account')}>
                      Redeem Connect Code
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <div className="vp-grid-cards">
              {filteredRfqs.map((r) => {
                const statusStr = String(r.status || 'OPEN').toUpperCase();
                return (
                  <div key={getId(r)} className="vp-item-card">
                    <div className="vp-item-head">
                      <Badge variant="neutral">{r.rfqNumber || r.code || 'RFQ'}</Badge>
                      <Badge variant={statusStr === 'OPEN' ? 'success' : 'neutral'}>{r.status || 'OPEN'}</Badge>
                    </div>
                    <div className="vp-item-title">{r.title || 'RFQ Package'}</div>
                    <div className="vp-item-meta">
                      <span>{r.category || 'Tender Package'}</span>
                      <span>•</span>
                      <span>Due: <strong>{formatDate(r.dueDate)}</strong></span>
                    </div>
                    <div className="vp-item-actions">
                      <Button size="sm" variant="primary" icon={Eye} onClick={() => openRfqModal(r)}>
                        Open BOQ &amp; Bid
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* TAB 2: AWARDED WORK ORDERS */}
        {portalTab === 'work-orders' && (
          woLoading ? (
            <div className="vp-loading-box">
              <Loader2 size={24} className="vp-spin" />
              <span>Loading awarded Work Orders...</span>
            </div>
          ) : workOrders.length === 0 ? (
            <div className="vp-card">
              <EmptyState
                icon={ClipboardCheck}
                title="No Awarded Work Orders"
                message="Awarded contracts and site milestone tracking will appear here once a quotation is accepted by a firm."
              />
            </div>
          ) : (
            <div className="vp-grid-cards">
              {workOrders.map((wo) => {
                const pct = Math.min(100, Math.max(0, Number(wo.progressPercent ?? 0)));
                const woStatus = String(wo.status || 'ISSUED').toUpperCase();
                return (
                  <div key={getId(wo)} className="vp-item-card">
                    <div className="vp-item-head">
                      <Badge variant="neutral">{wo.workOrderNumber || wo.code || 'WO'}</Badge>
                      <Badge variant={woStatus === 'COMPLETED' ? 'success' : 'warning'}>{wo.status || 'ISSUED'}</Badge>
                    </div>
                    <div className="vp-item-title">{wo.title || 'Work Order'}</div>
                    <div className="vp-item-meta">
                      <span>Contract Value: <strong>{formatPaise(wo.totalAmountPaise)}</strong></span>
                    </div>
                    <div className="vp-progress-wrap">
                      <div className="vp-progress-header">
                        <span>Execution Progress</span>
                        <strong>{pct.toFixed(0)}%</strong>
                      </div>
                      <div className="vp-progress-track">
                        <div className="vp-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <div className="vp-item-actions">
                      <Button size="sm" variant="secondary" icon={Eye} onClick={() => openWoModal(wo)}>
                        Details &amp; Progress
                      </Button>
                      {woStatus === 'ISSUED' && (
                        <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => handleAcceptWo(wo)}>
                          Accept WO
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* TAB 3: CONNECT CODES, LINKS & PROFILE */}
        {portalTab === 'account' && (
          <div className="vp-account-grid">
            <div className="vp-card">
              <h3 className="vp-card-title">Redeem Firm Connect Code</h3>
              <p className="vp-card-desc">
                Enter the 8-character single-use Vendor Connect Code provided by an architecture studio to link accounts.
              </p>
              <form onSubmit={handleRedeemCode} className="vp-redeem-form">
                <input
                  className="vp-input vp-code-input"
                  placeholder="Enter connect code"
                  maxLength={12}
                  value={connectCode}
                  onChange={(e) => setConnectCode(e.target.value.toUpperCase())}
                  required
                />
                <Button type="submit" variant="primary" size="md" disabled={redeeming}>
                  {redeeming ? 'Linking...' : 'Redeem'}
                </Button>
              </form>

              <div className="vp-kpi-label" style={{ marginTop: '6px' }}>
                Connected Design Firms ({links.length})
              </div>
              {links.length === 0 ? (
                <div className="vp-box">
                  <span className="vp-card-desc">No active firm connections yet.</span>
                </div>
              ) : (
                links.map((lk, idx) => (
                  <div key={getId(lk) || idx} className="vp-firm-row">
                    <div>
                      <div className="vp-firm-name">{lk.company?.name || lk.companyName || lk.firmName || 'Architecture Firm'}</div>
                      <div className="vp-firm-status">Status: {lk.status || 'ACTIVE'}</div>
                    </div>
                    <Badge variant="success">{lk.status || 'ACTIVE'}</Badge>
                  </div>
                ))
              )}
            </div>

            <div className="vp-card">
              <h3 className="vp-card-title">Profile &amp; Security</h3>
              <div className="vp-profile-summary">
                <div>
                  <div className="vp-profile-field-label">Contact Name</div>
                  <div className="vp-profile-field-value">{vendorMe?.fullName || vendorMe?.name || '—'}</div>
                </div>
                <div>
                  <div className="vp-profile-field-label">Company</div>
                  <div className="vp-profile-field-value">{vendorMe?.companyName || '—'}</div>
                </div>
                <div>
                  <div className="vp-profile-field-label">Email</div>
                  <div className="vp-profile-field-value">{vendorMe?.email || '—'}</div>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="vp-auth-form">
                <div className="vp-kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Lock size={13} /> Change Password
                </div>
                <Input
                  label="Current Password *"
                  type={showPasswordMap.currentPw ? 'text' : 'password'}
                  placeholder="Enter current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  required
                  rightElement={
                    <button type="button" className="vp-pw-toggle-btn" onClick={() => togglePw('currentPw')} aria-label="Toggle password">
                      {showPasswordMap.currentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <Input
                  label="New Password *"
                  type={showPasswordMap.newPw ? 'text' : 'password'}
                  placeholder="Min 8 characters"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                  required
                  rightElement={
                    <button type="button" className="vp-pw-toggle-btn" onClick={() => togglePw('newPw')} aria-label="Toggle password">
                      {showPasswordMap.newPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <Input
                  label="Confirm New Password *"
                  type="password"
                  placeholder="Re-enter new password"
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  required
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button type="submit" size="md" variant="primary" disabled={changingPw}>
                    {changingPw ? 'Updating...' : 'Update Password'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* RFQ BIDDING MODAL */}
      <Modal
        isOpen={rfqModalOpen}
        onClose={() => {
          setRfqModalOpen(false);
          setRfqConfirmAction(null);
        }}
        title={rfqDetail ? `${rfqDetail.rfqNumber || rfqDetail.code || 'RFQ'} · ${rfqDetail.title || ''}` : 'RFQ Bidding'}
        size="xl"
      >
        {rfqModalLoading ? (
          <div className="vp-loading-box">
            <Loader2 size={24} className="vp-spin" />
            <span>Loading BOQ line items &amp; quotation status...</span>
          </div>
        ) : rfqDetail && (
          <div className="vp-modal-stack">
            <div className="vp-box">
              <div className="vp-box-header">
                <span style={{ fontSize: '13px' }}>Due Date: <strong>{formatDate(rfqDetail.dueDate)}</strong></span>
                <span style={{ fontSize: '13px' }}>
                  My Quote Status: <Badge variant={myQuote?.status === 'SUBMITTED' ? 'success' : 'neutral'}>{myQuote?.status || 'NOT_STARTED'}</Badge>
                </span>
              </div>
              {rfqDetail.description && <div className="vp-card-desc">{rfqDetail.description}</div>}
            </div>

            <div className="vp-table-wrap">
              <table className="vp-table">
                <thead>
                  <tr>
                    <th>BOQ Item</th>
                    <th>Unit</th>
                    <th className="is-num">Qty</th>
                    <th className="is-num">Your Unit Rate (₹)</th>
                    <th className="is-num">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(rfqDetail.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#7B6F62' }}>
                        No BOQ line items published for this RFQ yet.
                      </td>
                    </tr>
                  ) : (
                    (rfqDetail.items || []).map((it) => {
                      const iid = getId(it);
                      const qty = Number(it.quantity || 1);
                      const unitRatePaise = Math.round(Number(quoteRates[iid] || 0) * 100);
                      return (
                        <tr key={iid}>
                          <td>
                            <strong>{it.name || it.description}</strong>
                            {it.description && it.name && <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{it.description}</div>}
                          </td>
                          <td>{it.unit || 'Nos'}</td>
                          <td className="is-num">{qty}</td>
                          <td className="is-num">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              className="vp-input vp-rate-input"
                              value={quoteRates[iid] ?? ''}
                              onChange={(e) => setQuoteRates((p) => ({ ...p, [iid]: e.target.value }))}
                            />
                          </td>
                          <td className="is-num"><strong>{formatPaise(unitRatePaise * qty)}</strong></td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {(rfqDetail.items || []).length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Bid Summary ({boqSummary.pricedCount} of {boqSummary.itemCount} items priced)</td>
                      <td className="is-num">Grand Total</td>
                      <td className="is-num" style={{ fontSize: '15px', color: '#18794E' }}>
                        {formatPaise(boqSummary.totalPaise)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="vp-input-group">
              <label>Bid Notes / Validity &amp; Lead Time</label>
              <textarea
                className="vp-textarea"
                rows={2}
                placeholder="Mention delivery schedule, tax assumptions, or validity window..."
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
              />
            </div>

            {rfqConfirmAction && (
              <div className="vp-inline-confirm-bar">
                <div className="vp-inline-confirm-title">
                  {rfqConfirmAction === 'withdraw'
                    ? 'Confirm Quote Withdrawal — Please specify a reason (optional):'
                    : 'Confirm Declining RFQ — Share an optional note for the design firm:'}
                </div>
                <div className="vp-inline-confirm-row">
                  <input
                    type="text"
                    className="vp-input"
                    style={{ flex: 1, minWidth: '200px', height: '36px' }}
                    placeholder={rfqConfirmAction === 'withdraw' ? 'Reason for withdrawing submitted bid...' : 'Optional reason for declining this RFQ...'}
                    value={rfqConfirmReason}
                    onChange={(e) => setRfqConfirmReason(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setRfqConfirmAction(null);
                      setRfqConfirmReason('');
                    }}
                    disabled={quoteActionLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={quoteActionLoading}
                    onClick={rfqConfirmAction === 'withdraw' ? handleWithdrawQuote : handleDeclineRfq}
                  >
                    {quoteActionLoading ? 'Processing...' : rfqConfirmAction === 'withdraw' ? 'Confirm Withdraw' : 'Confirm Decline'}
                  </Button>
                </div>
              </div>
            )}

            <div className="vp-modal-footer-bar">
              <Button
                size="sm"
                variant="danger"
                icon={Ban}
                onClick={() => {
                  setRfqConfirmAction('decline');
                  setRfqConfirmReason('');
                }}
                disabled={quoteActionLoading}
              >
                Decline RFQ
              </Button>
              <div className="vp-modal-footer-actions">
                <Button size="sm" variant="secondary" icon={Save} onClick={handleSaveDraftQuote} disabled={quoteActionLoading}>
                  Save Draft
                </Button>
                {(!myQuote || myQuote.status === 'DRAFT') && (
                  <Button size="sm" variant="primary" icon={Send} onClick={handleSubmitQuote} disabled={quoteActionLoading}>
                    Submit Sealed Bid
                  </Button>
                )}
                {myQuote && ['SUBMITTED', 'REVISED'].includes(String(myQuote.status).toUpperCase()) && (
                  <>
                    <Button size="sm" variant="primary" icon={RotateCcw} onClick={handleReviseQuote} disabled={quoteActionLoading}>
                      Revise Bid
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setRfqConfirmAction('withdraw');
                        setRfqConfirmReason('');
                      }}
                      disabled={quoteActionLoading}
                    >
                      Withdraw Quote
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* WORK ORDER PROGRESS MODAL */}
      <Modal
        isOpen={woModalOpen}
        onClose={() => setWoModalOpen(false)}
        title={woDetail ? `${woDetail.workOrderNumber || woDetail.code || 'WO'} · ${woDetail.title || ''}` : 'Work Order'}
        size="lg"
      >
        {woModalLoading ? (
          <div className="vp-loading-box">
            <Loader2 size={24} className="vp-spin" />
            <span>Loading Work Order &amp; milestone updates...</span>
          </div>
        ) : woDetail && (
          <div className="vp-modal-stack">
            <div className="vp-box">
              <div className="vp-box-header">
                <span style={{ fontSize: '13px' }}>Contract Value: <strong>{formatPaise(woDetail.totalAmountPaise)}</strong></span>
                <Badge variant={String(woDetail.status).toUpperCase() === 'COMPLETED' ? 'success' : 'warning'}>
                  {woDetail.status || 'ISSUED'}
                </Badge>
              </div>
              <div className="vp-progress-wrap">
                <div className="vp-progress-header">
                  <span>Overall Progress</span>
                  <strong>{Number(woDetail.progressPercent ?? 0).toFixed(0)}%</strong>
                </div>
                <div className="vp-progress-track">
                  <div className="vp-progress-fill" style={{ width: `${Math.min(100, Math.max(0, Number(woDetail.progressPercent ?? 0)))}%` }} />
                </div>
              </div>
              {String(woDetail.status).toUpperCase() === 'ISSUED' && (
                <div>
                  <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => handleAcceptWo(woDetail)}>
                    Accept Work Order
                  </Button>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitWoUpdate} className="vp-box">
              <strong style={{ fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Upload size={14} /> Submit Milestone Progress Update
              </strong>
              <div className="vp-wo-update-grid">
                <div className="vp-input-group">
                  <label>Progress % *</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    className="vp-input"
                    placeholder="0 – 100"
                    value={updForm.progressPercent}
                    onChange={(e) => setUpdForm((p) => ({ ...p, progressPercent: e.target.value }))}
                    required
                  />
                </div>
                <div className="vp-input-group">
                  <label>Milestone Title</label>
                  <input
                    className="vp-input"
                    placeholder="Enter milestone title"
                    value={updForm.milestone}
                    onChange={(e) => setUpdForm((p) => ({ ...p, milestone: e.target.value }))}
                  />
                </div>
              </div>
              <div className="vp-input-group">
                <label>Site Notes</label>
                <textarea
                  className="vp-textarea"
                  rows={2}
                  placeholder="Describe work completed, pending clearances, or site blockers..."
                  value={updForm.notes}
                  onChange={(e) => setUpdForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>

              <div className="vp-input-group">
                <label>Optional Site Photos (Upload Files)</label>
                <div
                  className="vp-upload-zone"
                  role="button"
                  tabIndex={0}
                  onClick={() => photoInputRef.current?.click()}
                  onKeyDown={(e) => e.key === 'Enter' && photoInputRef.current?.click()}
                >
                  <div className="vp-upload-hint">
                    <ImageIcon size={18} color="#7B6F62" />
                    <span>Click to attach site photos (JPG / PNG / WebP)</span>
                  </div>
                  <Badge variant="neutral">{updPhotos.length} selected</Badge>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => setUpdPhotos(Array.from(e.target.files || []))}
                  />
                </div>
                {updPhotos.length > 0 && (
                  <div className="vp-upload-chips">
                    {updPhotos.map((file, fIdx) => (
                      <span key={`${file.name}-${fIdx}`} className="vp-upload-chip">
                        <span>{file.name}</span>
                        <button
                          type="button"
                          className="vp-upload-chip-remove"
                          onClick={() => setUpdPhotos((prev) => prev.filter((_, idx) => idx !== fIdx))}
                          aria-label="Remove photo"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="vp-input-group">
                <label>Optional Site Photo URLs (one per line or comma-separated)</label>
                <textarea
                  className="vp-textarea"
                  rows={2}
                  placeholder="Enter image URL (one per line)"
                  value={updForm.photoUrls || ''}
                  onChange={(e) => setUpdForm((p) => ({ ...p, photoUrls: e.target.value }))}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button type="submit" size="md" variant="primary" disabled={submittingUpd}>
                  {submittingUpd ? 'Submitting...' : 'Submit Update for Verification'}
                </Button>
              </div>
            </form>

            <div className="vp-box">
              <strong style={{ fontSize: '13.5px' }}>Submitted Progress Updates ({woUpdates.length})</strong>
              {woUpdates.length === 0 ? (
                <div className="vp-card-desc">No progress updates submitted yet.</div>
              ) : (
                woUpdates.map((u, idx) => (
                  <div key={getId(u) || idx} className="vp-update-item">
                    <div className="vp-update-item-head">
                      <div>
                        <strong>{u.progressPercent ?? 0}%</strong> {u.milestone ? `· ${u.milestone}` : ''}
                      </div>
                      <Badge variant={String(u.verificationStatus || u.status).toUpperCase() === 'VERIFIED' ? 'success' : 'neutral'}>
                        {u.verificationStatus || u.status || 'PENDING'}
                      </Badge>
                    </div>
                    {u.notes && <div className="vp-card-desc">{u.notes}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default VendorPortalPage;
