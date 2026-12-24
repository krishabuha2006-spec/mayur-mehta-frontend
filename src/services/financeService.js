import { apiClient } from './apiClient';

/**
 * M3.6 Financial - Project Service — Full Integration (39/39 Endpoints)
 * - Project budget, contract, invoices, receivables, vendor bills, expenses & P&L
 * - Billing milestones
 * - Client invoices CRUD, issue, cancel, share/unshare
 * - Client receipts, reverse, receivables & credit notes
 * - Vendor bills, submit/approve, vendor payments & reverse
 * - Project expenses, approve/void, receivable ageing, GST summary & period lock
 */

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res.data !== undefined ? res.data : res;
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, keys = []) {
  const payload = unwrapPayload(res);
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const k of keys) {
      if (Array.isArray(payload[k])) return payload[k];
    }
  }
  return [];
}

export const financeService = {
  // =========================================================================
  // 1. Project-Scoped Finance (8 Endpoints)
  // =========================================================================

  /** GET /projects/{projectId}/finance/budget */
  getProjectBudget: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/budget`);
    return unwrapPayload(res);
  },

  /** PUT /projects/{projectId}/finance/budget/lines */
  replaceProjectBudgetLines: async (projectId, data = {}) => {
    const res = await apiClient.put(`/projects/${projectId}/finance/budget/lines`, data);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/finance/contract */
  getProjectContract: async (projectId) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/contract`);
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/finance/invoices */
  getProjectInvoices: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/invoices`, { params });
    return unwrapList(res, ['invoices', 'items']);
  },

  /** GET /projects/{projectId}/finance/receivables */
  getProjectReceivables: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/receivables`, { params });
    return unwrapPayload(res);
  },

  /** GET /projects/{projectId}/finance/vendor-bills */
  getProjectVendorBills: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/vendor-bills`, { params });
    return unwrapList(res, ['vendorBills', 'bills', 'items']);
  },

  /** GET /projects/{projectId}/finance/expenses */
  getProjectExpenses: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/expenses`, { params });
    return unwrapList(res, ['expenses', 'items']);
  },

  /** GET /projects/{projectId}/finance/pnl - Get project P&L (Accrual or Cash) */
  getProjectPnl: async (projectId, params = {}) => {
    const res = await apiClient.get(`/projects/${projectId}/finance/pnl`, { params });
    return unwrapPayload(res);
  },

  // =========================================================================
  // 2. Billing Milestones (3 Endpoints)
  // =========================================================================

  /** POST /finance/quotations/{quotationId}/milestones */
  createMilestone: async (quotationId, data = {}) => {
    const res = await apiClient.post(`/finance/quotations/${quotationId}/milestones`, data);
    return unwrapPayload(res);
  },

  /** GET /finance/quotations/{quotationId}/milestones */
  getMilestones: async (quotationId, params = {}) => {
    const res = await apiClient.get(`/finance/quotations/${quotationId}/milestones`, { params });
    return unwrapList(res, ['milestones', 'items']);
  },

  /** POST /finance/milestones/{id}/cancel */
  cancelMilestone: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/milestones/${id}/cancel`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Client Invoices (8 Endpoints)
  // =========================================================================

  /** POST /finance/invoices */
  createInvoice: async (data = {}) => {
    const res = await apiClient.post('/finance/invoices', data);
    return unwrapPayload(res);
  },

  /** GET /finance/invoices */
  getInvoices: async (params = {}) => {
    const res = await apiClient.get('/finance/invoices', { params });
    return unwrapList(res, ['invoices', 'items']);
  },

  /** GET /finance/invoices/{id} */
  getInvoiceById: async (id) => {
    const res = await apiClient.get(`/finance/invoices/${id}`);
    return unwrapPayload(res);
  },

  /** DELETE /finance/invoices/{id} */
  deleteDraftInvoice: async (id) => {
    const res = await apiClient.delete(`/finance/invoices/${id}`);
    return unwrapPayload(res);
  },

  /** POST /finance/invoices/{id}/issue */
  issueInvoice: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/invoices/${id}/issue`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/invoices/{id}/cancel */
  cancelInvoice: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/invoices/${id}/cancel`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/invoices/{id}/share */
  shareInvoice: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/invoices/${id}/share`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/invoices/{id}/unshare */
  unshareInvoice: async (id) => {
    const res = await apiClient.post(`/finance/invoices/${id}/unshare`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Client Receipts, Receivables & Credit Notes (6 Endpoints)
  // =========================================================================

  /** POST /finance/receipts */
  recordReceipt: async (data = {}) => {
    const res = await apiClient.post('/finance/receipts', data);
    return unwrapPayload(res);
  },

  /** GET /finance/receipts */
  getReceipts: async (params = {}) => {
    const res = await apiClient.get('/finance/receipts', { params });
    return unwrapList(res, ['receipts', 'items']);
  },

  /** POST /finance/receipts/{id}/reverse */
  reverseReceipt: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/receipts/${id}/reverse`, data);
    return unwrapPayload(res);
  },

  /** GET /finance/receivables */
  getReceivables: async (params = {}) => {
    const res = await apiClient.get('/finance/receivables', { params });
    return unwrapPayload(res);
  },

  /** POST /finance/credit-notes */
  issueCreditNote: async (data = {}) => {
    const res = await apiClient.post('/finance/credit-notes', data);
    return unwrapPayload(res);
  },

  /** GET /finance/credit-notes */
  getCreditNotes: async (params = {}) => {
    const res = await apiClient.get('/finance/credit-notes', { params });
    return unwrapList(res, ['creditNotes', 'items']);
  },

  // =========================================================================
  // 5. Vendor Bills & Vendor Payments (7 Endpoints)
  // =========================================================================

  /** POST /finance/vendor-bills */
  createVendorBill: async (data = {}) => {
    const res = await apiClient.post('/finance/vendor-bills', data);
    return unwrapPayload(res);
  },

  /** GET /finance/vendor-bills */
  getVendorBills: async (params = {}) => {
    const res = await apiClient.get('/finance/vendor-bills', { params });
    return unwrapList(res, ['vendorBills', 'bills', 'items']);
  },

  /** POST /finance/vendor-bills/{id}/submit */
  submitVendorBill: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/vendor-bills/${id}/submit`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/vendor-bills/{id}/approve */
  approveVendorBill: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/vendor-bills/${id}/approve`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/vendor-payments */
  recordVendorPayment: async (data = {}) => {
    const res = await apiClient.post('/finance/vendor-payments', data);
    return unwrapPayload(res);
  },

  /** GET /finance/vendor-payments */
  getVendorPayments: async (params = {}) => {
    const res = await apiClient.get('/finance/vendor-payments', { params });
    return unwrapList(res, ['vendorPayments', 'payments', 'items']);
  },

  /** POST /finance/vendor-payments/{id}/reverse */
  reverseVendorPayment: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/vendor-payments/${id}/reverse`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 6. Expenses, Ageing, GST Summary & Period Lock (8 Endpoints)
  // =========================================================================

  /** POST /finance/expenses */
  createExpense: async (data = {}) => {
    const res = await apiClient.post('/finance/expenses', data);
    return unwrapPayload(res);
  },

  /** GET /finance/expenses */
  getExpenses: async (params = {}) => {
    const res = await apiClient.get('/finance/expenses', { params });
    return unwrapList(res, ['expenses', 'items']);
  },

  /** POST /finance/expenses/{id}/approve */
  approveExpense: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/expenses/${id}/approve`, data);
    return unwrapPayload(res);
  },

  /** POST /finance/expenses/{id}/void */
  voidExpense: async (id, data = {}) => {
    const res = await apiClient.post(`/finance/expenses/${id}/void`, data);
    return unwrapPayload(res);
  },

  /** GET /finance/receivable-ageing */
  getReceivableAgeing: async (params = {}) => {
    const res = await apiClient.get('/finance/receivable-ageing', { params });
    return unwrapPayload(res);
  },

  /** GET /finance/gst-summary */
  getGstSummary: async (params = {}) => {
    const res = await apiClient.get('/finance/gst-summary', { params });
    return unwrapPayload(res);
  },

  /** GET /finance/lock */
  getPeriodLock: async () => {
    const res = await apiClient.get('/finance/lock');
    return unwrapPayload(res);
  },

  /** PUT /finance/lock */
  setPeriodLock: async (data = {}) => {
    const res = await apiClient.put('/finance/lock', data);
    return unwrapPayload(res);
  }
};

export default financeService;
