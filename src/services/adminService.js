import { apiClient } from './apiClient';

/**
 * Super Admin API Client - Direct Integration with Mayur-Maheta Backend API (Swagger v1.3.0)
 * All operations map 1-to-1 with live MongoDB database collections and endpoints.
 * 100% Dynamic Database Driven - Zero Static / Fallback Mock Data
 */
export const adminService = {
  // =========================================================================
  // 1. SUPER ADMIN - DASHBOARD
  // =========================================================================

  /**
   * GET /admin/dashboard - Get Platform Dashboard Statistics
   * Real-time aggregated company counts, seat/storage utilization, and metrics.
   */
  getDashboardMetrics: async () => {
    try {
      const res = await apiClient.get('/admin/dashboard');
      const data = res?.data || res;
      return data?.data || data || null;
    } catch (err) {
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code;
      if (errCode === 'PASSWORD_CHANGE_REQUIRED') {
        window.dispatchEvent(new CustomEvent('admin:password_change_required'));
      }
      return null;
    }
  },

  // =========================================================================
  // 2. SUPER ADMIN - COMPANIES & TENANTS
  // =========================================================================

  /**
   * GET /admin/companies - List Companies
   * Parameters: search, status, plan, seatsFull, sort, page, limit
   */
  getCompanies: async (params = {}) => {
    try {
      const res = await apiClient.get('/admin/companies', { params });
      const payload = res?.data || res;
      const list = Array.isArray(payload) ? payload : (payload?.companies || payload?.data || []);
      return {
        data: list,
        pagination: payload?.pagination || { total: list.length, page: 1, limit: 20 }
      };
    } catch (err) {
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code;
      if (errCode === 'PASSWORD_CHANGE_REQUIRED') {
        window.dispatchEvent(new CustomEvent('admin:password_change_required'));
      }
      return {
        data: [],
        pagination: { total: 0, page: 1, limit: 20 }
      };
    }
  },

  /**
   * GET /admin/companies/{id} - Get Company Details
   */
  getCompanyDetails: async (id) => {
    const res = await apiClient.get(`/admin/companies/${id}`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies - Create Company and Invite Owner
   * Request Body: CreateCompanyInput (conforms to Swagger v1.4.0 specification)
   */
  createCompany: async (formData) => {
    const payload = {
      name: formData.name?.trim(),
      owner: {
        name: formData.owner?.name?.trim() || formData.ownerName?.trim() || 'Firm Principal',
        email: formData.owner?.email?.trim() || formData.ownerEmail?.trim(),
        mobile: formData.owner?.mobile?.trim() || formData.ownerPhone?.trim() || undefined
      },
      plan: (formData.plan || 'FREE').toUpperCase(),
      seatLimit: Number(formData.seatLimit) || 10,
      storageLimitMB: Number(formData.storageLimitMB) || 5120,
      legalName: formData.legalName?.trim() || undefined,
      phone: formData.phone?.trim() || formData.ownerPhone?.trim() || undefined,
      gstNumber: formData.gstNumber?.trim() || undefined,
      address: formData.address || (formData.city || formData.state || formData.addressLine1 || formData.pincode ? {
        line1: formData.addressLine1?.trim() || undefined,
        city: formData.city?.trim() || undefined,
        state: formData.state?.trim() || undefined,
        pincode: formData.pincode?.trim() || undefined,
        country: formData.country?.trim() || 'India'
      } : undefined),
      timezone: formData.timezone || 'Asia/Kolkata',
      notes: formData.notes?.trim() || undefined,
      sendInvite: formData.sendInvite !== undefined ? formData.sendInvite : true
    };
    const res = await apiClient.post('/admin/companies', payload);
    return res?.data || res;
  },

  /**
   * PATCH /admin/companies/{id} - Update Company Profile
   */
  updateCompanyProfile: async (id, data) => {
    const res = await apiClient.patch(`/admin/companies/${id}`, data);
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/owner - Fix Pending Owner
   * Allows modifying Owner name and email while their status is INVITED (M1.3)
   */
  fixPendingOwner: async (id, ownerData) => {
    const payload = {};
    if (ownerData.name?.trim()) payload.name = ownerData.name.trim();
    if (ownerData.email?.trim()) payload.email = ownerData.email.trim();
    if (ownerData.mobile?.trim()) payload.mobile = ownerData.mobile.trim();
    const res = await apiClient.put(`/admin/companies/${id}/owner`, payload);
    return res?.data || res;
  },

  /**
   * POST /admin/companies/{id}/resend-owner-invite - Resend Owner Invite
   */
  resendOwnerInvite: async (id) => {
    const res = await apiClient.post(`/admin/companies/${id}/resend-owner-invite`);
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/plan - Change Company Plan and Limits
   */
  updatePlan: async (id, { plan = 'FREE', seatLimit = 10, storageLimitMB, reason = 'Administrative plan update' }) => {
    const payload = {
      plan: String(plan).toUpperCase(),
      seatLimit: Number(seatLimit),
      reason: String(reason).trim()
    };
    if (storageLimitMB) {
      payload.storageLimitMB = Number(storageLimitMB);
    }
    const res = await apiClient.put(`/admin/companies/${id}/plan`, payload);
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/suspend - Suspend Company
   */
  suspendCompany: async (id, reason = 'Administrative suspension', notifyOwner = true) => {
    const res = await apiClient.put(`/admin/companies/${id}/suspend`, {
      reason: reason?.trim() || 'Administrative suspension',
      notifyOwner
    });
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/activate - Activate Company
   */
  activateCompany: async (id) => {
    const res = await apiClient.put(`/admin/companies/${id}/activate`);
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/delete - Soft Delete Company
   */
  deleteCompany: async (id, reason = 'Customer requested account closure', confirmName = '') => {
    const res = await apiClient.put(`/admin/companies/${id}/delete`, {
      reason: reason?.trim() || 'Company archived by administrator',
      confirmName: confirmName?.trim()
    });
    return res?.data || res;
  },

  /**
   * PUT /admin/companies/{id}/restore - Restore Soft-Deleted Company
   */
  restoreCompany: async (id) => {
    const res = await apiClient.put(`/admin/companies/${id}/restore`);
    return res?.data || res;
  },

  /**
   * POST /admin/companies/{id}/purge-now - Purge Company Immediately
   */
  purgeCompanyNow: async (id, reason = 'Permanent erasure requested', confirmName = '') => {
    const res = await apiClient.post(`/admin/companies/${id}/purge-now`, {
      reason: reason?.trim() || 'Permanent erasure confirmed',
      confirmName: confirmName?.trim()
    });
    return res?.data || res;
  },

  /**
   * POST /admin/companies/{id}/impersonate - Support Impersonation (Login as Company)
   */
  impersonateCompany: async (id, reason = 'Diagnosing firm workspace for customer support') => {
    const res = await apiClient.post(`/admin/companies/${id}/impersonate`, {
      reason: reason?.trim() || 'Diagnosing firm workspace for customer support'
    });
    return res?.data || res;
  },

  /**
   * GET /admin/companies/{id}/audit-logs - Get Audit Logs for Specific Company
   */
  getCompanyAuditLogs: async (id) => {
    const res = await apiClient.get(`/admin/companies/${id}/audit-logs`);
    const payload = res?.data || res;
    return Array.isArray(payload) ? payload : (payload?.data || []);
  },

  /**
   * POST /admin/companies/{id}/reconcile-seats - Reconcile Company Seat Counter
   */
  reconcileSeats: async (id) => {
    const res = await apiClient.post(`/admin/companies/${id}/reconcile-seats`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{id}/reconcile-storage - Super Admin: Recompute and reconcile company storage quota usage from disk (M1.9)
   */
  reconcileStorage: async (id) => {
    const res = await apiClient.post(`/admin/companies/${id}/reconcile-storage`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  // =========================================================================
  // 3. SUPER ADMIN - TEAM MANAGEMENT (ADMINS)
  // =========================================================================

  /**
   * GET /admin/admins - List Super Admins
   */
  getAdmins: async () => {
    try {
      const res = await apiClient.get('/admin/admins');
      const payload = res?.data || res;
      return Array.isArray(payload) ? payload : (payload?.data || payload?.admins || []);
    } catch (err) {
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code;
      if (errCode === 'PASSWORD_CHANGE_REQUIRED') {
        window.dispatchEvent(new CustomEvent('admin:password_change_required'));
      }
      return [];
    }
  },

  /**
   * POST /admin/admins - Invite Super Admin
   */
  inviteAdmin: async ({ name, email }) => {
    const res = await apiClient.post('/admin/admins', {
      name: name?.trim(),
      email: email?.trim()
    });
    return res?.data || res;
  },

  /**
   * GET /admin/admins/{id} - Get Super Admin Detail
   */
  getAdminDetail: async (id) => {
    const res = await apiClient.get(`/admin/admins/${id}`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  getAdmin: async (id) => adminService.getAdminDetail(id),

  /**
   * PATCH /admin/admins/{id} - Update Super Admin Name
   */
  updateAdminName: async (id, { name }) => {
    const res = await apiClient.patch(`/admin/admins/${id}`, {
      name: name?.trim()
    });
    return res?.data || res;
  },

  updateAdmin: async (id, payload) => {
    const name = typeof payload === 'string' ? payload : payload?.name;
    return adminService.updateAdminName(id, { name });
  },

  /**
   * PUT /admin/admins/{id}/disable - Disable Super Admin
   */
  disableAdmin: async (id, reason = 'Role terminated') => {
    const res = await apiClient.put(`/admin/admins/${id}/disable`, {
      reason: reason?.trim() || 'Administrative deactivation'
    });
    return res?.data || res;
  },

  /**
   * PUT /admin/admins/{id}/enable - Enable Super Admin
   */
  enableAdmin: async (id) => {
    const res = await apiClient.put(`/admin/admins/${id}/enable`);
    return res?.data || res;
  },

  /**
   * PUT /admin/admins/{id}/unlock - Unlock Super Admin Account
   */
  unlockAdmin: async (id) => {
    const res = await apiClient.put(`/admin/admins/${id}/unlock`);
    return res?.data || res;
  },

  /**
   * POST /admin/admins/{id}/resend-invite - Resend Super Admin Invite
   */
  resendAdminInvite: async (id) => {
    const res = await apiClient.post(`/admin/admins/${id}/resend-invite`);
    return res?.data || res;
  },

  // =========================================================================
  // 4. SUPER ADMIN - AUDIT LOGS
  // =========================================================================

  /**
   * GET /admin/audit-logs - Query Platform Audit Logs
   * Parameters: companyId, action, actorId, from, to, search, page, limit
   */
  getAuditLogs: async (params = {}) => {
    try {
      const res = await apiClient.get('/admin/audit-logs', { params });
      const payload = res?.data || res;
      const list = Array.isArray(payload) ? payload : (payload?.data || payload?.logs || []);
      return {
        data: list,
        pagination: payload?.pagination || { total: list.length, page: 1, limit: 20 }
      };
    } catch (err) {
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code;
      if (errCode === 'PASSWORD_CHANGE_REQUIRED') {
        window.dispatchEvent(new CustomEvent('admin:password_change_required'));
      }
      return {
        data: [],
        pagination: { total: 0, page: 1, limit: 20 }
      };
    }
  },

  /**
   * GET /admin/audit-logs/{id} - Get Audit Log Entry Detail
   */
  getAuditLogDetail: async (id) => {
    const res = await apiClient.get(`/admin/audit-logs/${id}`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  getAuditLogEntry: async (id) => adminService.getAuditLogDetail(id),

  // =========================================================================
  // 5. SUPER ADMIN - BILLING & REVENUE (Module M1.6)
  // =========================================================================

  /**
   * GET /admin/billing/overview - Get Platform Billing Overview & MRR
   */
  getBillingOverview: async () => {
    try {
      const res = await apiClient.get('/admin/billing/overview');
      const payload = res?.data || res;
      return payload?.data || payload;
    } catch (err) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  },

  /**
   * GET /admin/companies/{id}/billing - Get Single Company Billing Overview
   */
  getCompanyBilling: async (companyId) => {
    if (!companyId) throw new Error('companyId is required');
    const res = await apiClient.get(`/admin/companies/${companyId}/billing`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{id}/billing/quote - Calculate Company Billing Quote
   */
  calculateCompanyBillingQuote: async (companyId, { seats, billingCycle = 'MONTHLY', isUpgrade = false }) => {
    if (!companyId) throw new Error('companyId is required');
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/quote`, {
      seats: Number(seats),
      billingCycle: String(billingCycle).toUpperCase(),
      isUpgrade: Boolean(isUpgrade)
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/billing/invoices - List All Platform Invoices
   * Params: status, companyId, page, limit
   */
  getAdminInvoices: async (params = {}) => {
    try {
      const res = await apiClient.get('/admin/billing/invoices', { params });
      const payload = res?.data || res;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.invoices)
        ? payload.invoices
        : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.data?.invoices)
        ? payload.data.invoices
        : [];
      return {
        invoices: list,
        pagination: payload?.pagination || payload?.data?.pagination || { total: list.length, page: 1, limit: 20 }
      };
    } catch (err) {
      if (err?.response?.status === 404) {
        return { invoices: [], pagination: { total: 0, page: 1, limit: 20 } };
      }
      throw err;
    }
  },

  /**
   * POST /admin/companies/{companyId}/billing/invoices - Create Invoice Draft
   */
  createInvoiceDraft: async (data) => {
    const { companyId, ...rest } = data || {};
    if (!companyId) throw new Error('companyId is required to create invoice draft');
    const cleanBody = {
      invoiceType: rest.invoiceType,
      ...(rest.seats ? { seats: Number(rest.seats) } : {}),
      ...(rest.billingCycle ? { billingCycle: rest.billingCycle } : {}),
      ...(Array.isArray(rest.lineItems) ? { lineItems: rest.lineItems } : {}),
      ...(rest.dueDate ? { dueDate: rest.dueDate } : {}),
      ...(rest.notes ? { notes: rest.notes } : {})
    };
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/invoices`, cleanBody);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/billing/invoices (or company billing lookup)
   */
  getAdminInvoice: async (id, companyId = '') => {
    if (!companyId) {
      throw new Error('companyId is required to fetch invoice details');
    }
    const res = await apiClient.get(`/admin/companies/${companyId}/billing/invoices/${id}`);
    const payload = res?.data || res;
    const inner = payload?.data || payload;
    if (!companyId && Array.isArray(inner?.invoices || inner)) {
      const list = Array.isArray(inner) ? inner : inner.invoices;
      return list.find((inv) => (inv._id || inv.id) === id) || null;
    }
    return inner;
  },

  /**
   * PATCH /admin/companies/{companyId}/billing/invoices/{id} - Update Draft Invoice
   */
  updateDraftInvoice: async (id, data) => {
    const { companyId, ...rest } = data || {};
    if (!companyId) throw new Error('companyId is required to update draft invoice');
    const cleanBody = {
      invoiceType: rest.invoiceType,
      ...(rest.seats ? { seats: Number(rest.seats) } : {}),
      ...(rest.billingCycle ? { billingCycle: rest.billingCycle } : {}),
      ...(Array.isArray(rest.lineItems) ? { lineItems: rest.lineItems } : {}),
      ...(rest.dueDate ? { dueDate: rest.dueDate } : {}),
      ...(rest.notes ? { notes: rest.notes } : {})
    };
    const res = await apiClient.patch(`/admin/companies/${companyId}/billing/invoices/${id}`, cleanBody);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * DELETE /admin/companies/{companyId}/billing/invoices/{id} - Delete Draft Invoice
   */
  deleteDraftInvoice: async (id, companyId) => {
    if (!companyId) throw new Error('companyId is required to delete draft invoice');
    const res = await apiClient.delete(`/admin/companies/${companyId}/billing/invoices/${id}`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{companyId}/billing/invoices/{id}/issue - Issue Invoice
   */
  issueInvoice: async (id, companyId) => {
    if (!companyId) throw new Error('companyId is required to issue invoice');
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/invoices/${id}/issue`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{companyId}/billing/invoices/{id}/void - Void Invoice
   */
  voidInvoice: async (id, reason = 'Administrative cancellation', companyId) => {
    if (!companyId) throw new Error('companyId is required to void invoice');
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/invoices/${id}/void`, { reason });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/companies/{companyId}/billing/invoices/{id}/pdf - Download Platform Invoice PDF
   */
  downloadAdminInvoicePdf: async (id, invoiceNumber = 'invoice', companyId) => {
    if (!companyId) throw new Error('companyId is required to download invoice PDF');
    const response = await apiClient.get(`/admin/companies/${companyId}/billing/invoices/${id}/pdf`, {
      responseType: 'blob'
    });
    const blob = response instanceof Blob ? response : new Blob([response?.data || response], { type: 'application/pdf' });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', `${invoiceNumber.replace(/\//g, '_')}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
    return true;
  },

  /**
   * POST /admin/companies/{companyId}/billing/invoices/{id}/resend - Resend Invoice Notification
   */
  resendInvoiceNotification: async (id, companyId) => {
    if (!companyId) throw new Error('companyId is required to resend invoice notification');
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/invoices/${id}/resend`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/billing/payments - List All Platform Payments
   */
  getAdminPayments: async (params = {}) => {
    try {
      const res = await apiClient.get('/admin/billing/payments', { params });
      const payload = res?.data || res;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.payments)
        ? payload.payments
        : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.data?.payments)
        ? payload.data.payments
        : [];
      return {
        payments: list,
        pagination: payload?.pagination || payload?.data?.pagination || { total: list.length, page: 1, limit: 20 }
      };
    } catch (err) {
      if (err?.response?.status === 404) {
        return { payments: [], pagination: { total: 0, page: 1, limit: 20 } };
      }
      throw err;
    }
  },

  /**
   * POST /admin/companies/{companyId}/billing/invoices/{invoiceId}/payments - Record Manual Payment
   */
  recordManualPayment: async (data) => {
    const companyId = data.companyId;
    if (!companyId) throw new Error('companyId is required to record payment');
    const payload = {
      amountPaise: Number(data.amountPaise),
      method: String(data.method || 'BANK_TRANSFER').toUpperCase(),
      reference: String(data.reference || '').trim(),
      recordedAt: data.recordedAt || new Date().toISOString(),
      notes: data.notes?.trim() || undefined
    };
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/invoices/${data.invoiceId}/payments`, payload);
    const result = res?.data || res;
    return result?.data || result;
  },

  /**
   * POST /admin/companies/{companyId}/billing/payments/{id}/reverse - Reverse Payment (LIFO)
   */
  reversePayment: async (id, reason, companyId) => {
    if (!companyId) throw new Error('companyId is required to reverse payment');
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/payments/${id}/reverse`, {
      reason: String(reason).trim()
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/billing/requests - List All Platform Billing Requests
   */
  getAdminBillingRequests: async () => {
    try {
      const res = await apiClient.get('/admin/billing/requests');
      const payload = res?.data || res;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.requests)
        ? payload.requests
        : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.data?.requests)
        ? payload.data.requests
        : [];
      return list;
    } catch (err) {
      if (err?.response?.status === 404) return [];
      throw err;
    }
  },

  /**
   * PUT /admin/billing/requests/{id}/in-progress - Mark Billing Request In Progress
   */
  markBillingRequestInProgress: async (id, notes = '') => {
    const res = await apiClient.put(`/admin/billing/requests/${id}/in-progress`, notes ? { notes } : {});
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * PUT /admin/billing/requests/{id}/resolve - Resolve Billing Request
   */
  resolveBillingRequest: async (id, data = {}) => {
    const res = await apiClient.put(`/admin/billing/requests/${id}/resolve`, {
      resolutionNotes: data.resolutionNotes?.trim() || 'Request resolved by Super Admin',
      createInvoice: Boolean(data.createInvoice),
      lineItems: data.lineItems || undefined
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * PUT /admin/billing/requests/{id}/reject - Reject Billing Request
   */
  rejectBillingRequest: async (id, rejectionReason) => {
    const res = await apiClient.put(`/admin/billing/requests/${id}/reject`, {
      rejectionReason: String(rejectionReason).trim()
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{id}/billing/extend-grace - Extend Grace Period (1..30 days)
   */
  extendGracePeriod: async (companyId, { additionalDays, reason }) => {
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/extend-grace`, {
      additionalDays: Number(additionalDays),
      reason: String(reason).trim()
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/companies/{id}/billing/grant - Grant Complimentary Paid Days (1..90 days)
   * Body: { days, reason }
   */
  grantComplimentary: async (companyId, { days, reason }) => {
    const res = await apiClient.post(`/admin/companies/${companyId}/billing/grant`, {
      days: Number(days),
      reason: String(reason).trim()
    });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  // ==========================================
  // Super Admin Email Outbox Operations (Module M2.1)
  // ==========================================

  /**
   * GET /admin/email-outbox - List outbox emails with filtering and pagination
   * @param {Object} params - { status, category, toEmail, companyId, page, limit }
   */
  getEmailOutbox: async (params = {}) => {
    const res = await apiClient.get('/admin/email-outbox', { params });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * GET /admin/email-outbox/stats - Get outbox metrics, counts, and 24h throughput stats
   */
  getEmailOutboxStats: async () => {
    const res = await apiClient.get('/admin/email-outbox/stats');
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/email-outbox/{id}/retry - Manually retry a failed email outbox row
   */
  retryEmailOutbox: async (id) => {
    const res = await apiClient.post(`/admin/email-outbox/${id}/retry`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/email-outbox/{id}/cancel - Cancel a pending or failed outbox email
   */
  cancelEmailOutbox: async (id) => {
    const res = await apiClient.post(`/admin/email-outbox/${id}/cancel`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  retryOutboxEmail: async (id) => {
    return adminService.retryEmailOutbox(id);
  },

  cancelOutboxEmail: async (id) => {
    return adminService.cancelEmailOutbox(id);
  },

  // ==========================================
  // 12. External Client Account Management (M2.6)
  // ==========================================

  /**
   * GET /admin/client-accounts - List client accounts with filters & search
   */
  getClientAccounts: async (params = {}) => {
    const res = await apiClient.get('/admin/client-accounts', { params });
    const payload = res?.data || res;
    const list = Array.isArray(payload) ? payload : (payload?.accounts || payload?.data || []);
    return {
      accounts: list,
      pagination: payload?.pagination || { total: list.length, page: 1, limit: 20 }
    };
  },

  /**
   * GET /admin/client-accounts/{id} - View client account details and connected firms
   */
  getClientAccount: async (id) => {
    const res = await apiClient.get(`/admin/client-accounts/${id}`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/client-accounts/{id}/disable - Disable client account and revoke sessions
   */
  disableClientAccount: async (id, reason) => {
    const res = await apiClient.post(`/admin/client-accounts/${id}/disable`, { reason });
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/client-accounts/{id}/enable - Re-enable disabled client account
   */
  enableClientAccount: async (id) => {
    const res = await apiClient.post(`/admin/client-accounts/${id}/enable`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /**
   * POST /admin/client-accounts/{id}/unlock - Clear failed login attempts and lockout
   */
  unlockClientAccount: async (id) => {
    const res = await apiClient.post(`/admin/client-accounts/${id}/unlock`);
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  // ==========================================
  // 13. Rate Limit Unlock (/rate-limit/*)
  // ==========================================

  /** GET /rate-limit/blocked - List currently rate-limited keys/users */
  getRateLimitBlocked: async () => {
    const res = await apiClient.get('/rate-limit/blocked');
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /** POST /rate-limit/request-token - Send one-time Hash Token to Super Admin email */
  requestRateLimitToken: async () => {
    const res = await apiClient.post('/rate-limit/request-token');
    const payload = res?.data || res;
    return payload?.data || payload;
  },

  /** POST /rate-limit/unlock - Remove rate limit for selected keys */
  unlockRateLimitKeys: async ({ keys, password, hashToken }) => {
    const res = await apiClient.post('/rate-limit/unlock', { keys, password, hashToken });
    const payload = res?.data || res;
    return payload?.data || payload;
  }
};

export default adminService;

