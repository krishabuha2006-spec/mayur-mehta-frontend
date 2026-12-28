import { apiClient } from './apiClient';

function unwrapPayload(res) {
  if (!res) return null;
  const payload = res?.data !== undefined ? res.data : res;
  if (payload && typeof payload === 'object' && payload.data !== undefined && !Array.isArray(payload.data)) {
    return payload.data;
  }
  return payload?.data !== undefined ? payload.data : payload;
}

function unwrapList(res, preferredKeys = []) {
  if (!res) return { items: [], pagination: { total: 0, page: 1, limit: 50 } };
  if (Array.isArray(res)) return { items: res, pagination: { total: res.length, page: 1, limit: res.length } };

  const root = res?.data !== undefined ? res.data : res;
  if (Array.isArray(root)) {
    return { items: root, pagination: res?.pagination || { total: root.length, page: 1, limit: root.length } };
  }

  const inner = root?.data && !Array.isArray(root.data) ? root.data : root;
  const keys = [
    ...preferredKeys,
    'rfqs',
    'items',
    'invites',
    'events',
    'rows',
    'records',
    'data'
  ];

  let list = [];
  for (const key of keys) {
    if (Array.isArray(inner?.[key])) {
      list = inner[key];
      break;
    }
    if (Array.isArray(root?.[key])) {
      list = root[key];
      break;
    }
  }

  const pagination =
    inner?.pagination ||
    root?.pagination ||
    res?.pagination ||
    inner?.meta ||
    root?.meta || {
      total: list.length,
      page: 1,
      limit: Math.max(list.length, 50)
    };

  return { items: list, pagination, raw: inner };
}

/**
 * Procurement - RFQs, RFQ Items & RFQ Invites Service (20 Backend Endpoints)
 *
 * Procurement - RFQs (11):
 * - GET    /rfqs
 * - POST   /rfqs
 * - GET    /rfqs/{id}
 * - PATCH  /rfqs/{id}
 * - DELETE /rfqs/{id}
 * - POST   /rfqs/{id}/open
 * - POST   /rfqs/{id}/close
 * - POST   /rfqs/{id}/reopen
 * - POST   /rfqs/{id}/cancel
 * - POST   /rfqs/{id}/duplicate
 * - GET    /rfqs/{id}/events
 *
 * Procurement - RFQ Items (5):
 * - GET    /rfqs/{rfqId}/items
 * - POST   /rfqs/{rfqId}/items
 * - PATCH  /rfqs/{rfqId}/items/{itemId}
 * - DELETE /rfqs/{rfqId}/items/{itemId}
 * - POST   /rfqs/{rfqId}/items/import-csv
 *
 * Procurement - RFQ Invites (4):
 * - GET    /rfqs/{rfqId}/invites
 * - POST   /rfqs/{rfqId}/invites
 * - DELETE /rfqs/{rfqId}/invites/{inviteId}
 * - PATCH  /rfqs/{rfqId}/invites/{inviteId}/due-date
 */
export const rfqService = {
  // =========================================================
  // 1. Procurement - RFQs (11 Endpoints)
  // =========================================================

  /**
   * GET /rfqs - List RFQs with project and status filtering
   */
  getRfqs: async (params = {}) => {
    const res = await apiClient.get('/rfqs', { params });
    return unwrapList(res, ['rfqs', 'items']);
  },

  /**
   * POST /rfqs - Create a new RFQ in DRAFT status
   */
  createRfq: async (data = {}) => {
    const res = await apiClient.post('/rfqs', data);
    const result = unwrapPayload(res);
    return result?.rfq || result;
  },

  /**
   * GET /rfqs/{id} - Get RFQ details including items, invites, and drawing snapshots
   */
  getRfqById: async (rfqId) => {
    const res = await apiClient.get(`/rfqs/${rfqId}`);
    const result = unwrapPayload(res);
    return result?.rfq || result;
  },

  /**
   * PATCH /rfqs/{id} - Update DRAFT RFQ fields
   */
  updateRfq: async (rfqId, data = {}) => {
    const res = await apiClient.patch(`/rfqs/${rfqId}`, data);
    const result = unwrapPayload(res);
    return result?.rfq || result;
  },

  /**
   * DELETE /rfqs/{id} - Delete DRAFT RFQ
   */
  deleteRfq: async (rfqId) => {
    const res = await apiClient.delete(`/rfqs/${rfqId}`);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{id}/open - Open / publish RFQ and unlock vendor submission gate
   */
  openRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/open`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{id}/close - Close RFQ submission gate and unseal vendor bids for comparison
   */
  closeRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/close`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{id}/reopen - Reopen closed RFQ with updated due date
   */
  reopenRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/reopen`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{id}/cancel - Cancel RFQ and notify invited vendors
   */
  cancelRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/cancel`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{id}/duplicate - Duplicate existing RFQ and its items into a new DRAFT
   */
  duplicateRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/duplicate`, data);
    const result = unwrapPayload(res);
    return result?.rfq || result;
  },

  /**
   * GET /rfqs/{id}/events - Get append-only procurement audit events for RFQ
   */
  getRfqEvents: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/events`, { params });
    return unwrapList(res, ['events', 'timeline', 'items']);
  },

  // =========================================================
  // 2. Procurement - RFQ Items (5 Endpoints)
  // =========================================================

  /**
   * GET /rfqs/{rfqId}/items - List BOQ line items on RFQ
   */
  getRfqItems: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/items`, { params });
    return unwrapList(res, ['items', 'boqItems']);
  },

  /**
   * POST /rfqs/{rfqId}/items - Add BOQ line item to RFQ
   */
  addRfqItem: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/items`, data);
    const result = unwrapPayload(res);
    return result?.item || result;
  },

  /**
   * PATCH /rfqs/{rfqId}/items/{itemId} - Update RFQ line item
   */
  updateRfqItem: async (rfqId, itemId, data = {}) => {
    const res = await apiClient.patch(`/rfqs/${rfqId}/items/${itemId}`, data);
    const result = unwrapPayload(res);
    return result?.item || result;
  },

  /**
   * DELETE /rfqs/{rfqId}/items/{itemId} - Remove line item from RFQ
   */
  deleteRfqItem: async (rfqId, itemId) => {
    const res = await apiClient.delete(`/rfqs/${rfqId}/items/${itemId}`);
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{rfqId}/items/import-csv - Bulk import RFQ line items from CSV
   * Accepts a File / FormData (multipart) OR raw CSV text / JSON rows cleanly
   */
  importRfqItemsCsv: async (rfqId, fileOrPayload) => {
    let body = fileOrPayload;
    if (typeof File !== 'undefined' && fileOrPayload instanceof File) {
      const fd = new FormData();
      fd.append('file', fileOrPayload);
      body = fd;
    } else if (typeof fileOrPayload === 'string') {
      body = { csv: fileOrPayload, content: fileOrPayload };
    }
    const res = await apiClient.post(`/rfqs/${rfqId}/items/import-csv`, body);
    return unwrapPayload(res);
  },

  // =========================================================
  // 3. Procurement - RFQ Invites (4 Endpoints)
  // =========================================================

  /**
   * GET /rfqs/{rfqId}/invites - List invited vendor partners & quote statuses
   */
  getRfqInvites: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/invites`, { params });
    return unwrapList(res, ['invites', 'vendors', 'items']);
  },

  /**
   * POST /rfqs/{rfqId}/invites - Invite ACVC vendor partners to RFQ
   * Supports single partnerId or array partnerIds / vendors
   */
  inviteVendorsToRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/invites`, data);
    return unwrapPayload(res);
  },

  /**
   * DELETE /rfqs/{rfqId}/invites/{inviteId} - Remove vendor invitation from RFQ
   */
  removeRfqInvite: async (rfqId, inviteId) => {
    const res = await apiClient.delete(`/rfqs/${rfqId}/invites/${inviteId}`);
    return unwrapPayload(res);
  },

  /**
   * PATCH /rfqs/{rfqId}/invites/{inviteId}/due-date - Extend individual vendor quote submission deadline
   */
  updateInviteDueDate: async (rfqId, inviteId, data = {}) => {
    const res = await apiClient.patch(`/rfqs/${rfqId}/invites/${inviteId}/due-date`, data);
    return unwrapPayload(res);
  },

  // =========================================================
  // 4. Procurement - Quotes & Comparison (7 Endpoints)
  // =========================================================

  /**
   * GET /rfqs/{rfqId}/quotes - List submitted/offline quotes on RFQ (masked if sealed and OPEN)
   */
  getRfqQuotes: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/quotes`, { params });
    return unwrapList(res, ['quotes', 'bids', 'items']);
  },

  /**
   * POST /rfqs/{rfqId}/quotes - Firm enters an offline vendor quote on behalf of a partner
   */
  submitOfflineQuote: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/quotes`, data);
    const result = unwrapPayload(res);
    return result?.quote || result;
  },

  /**
   * GET /rfqs/{rfqId}/quotes/{quoteId} - Get individual vendor quote details
   */
  getRfqQuoteById: async (rfqId, quoteId) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/quotes/${quoteId}`);
    const result = unwrapPayload(res);
    return result?.quote || result;
  },

  /**
   * GET /rfqs/{rfqId}/comparison - Side-by-side comparison matrix with L1/L2 rankings & savings
   */
  getRfqComparison: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/comparison`, { params });
    return unwrapPayload(res);
  },

  /**
   * GET /rfqs/{rfqId}/comparison/export - Export side-by-side RFQ comparison matrix as CSV
   */
  exportRfqComparisonCsv: async (rfqId, params = {}, rfqCode = 'RFQ') => {
    const res = await apiClient.get(`/rfqs/${rfqId}/comparison/export`, {
      params,
      responseType: 'blob'
    });
    const blob = res instanceof Blob ? res : new Blob([res?.data || res], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeCode = String(rfqCode || 'RFQ').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.setAttribute('download', `${safeCode}_Bid_Comparison_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return true;
  },

  /**
   * GET /rfqs/{rfqId}/comparison/share-summary - Plain-text L1/L2 summary snippet for WhatsApp/Email sharing
   */
  getRfqComparisonShareSummary: async (rfqId, params = {}) => {
    const res = await apiClient.get(`/rfqs/${rfqId}/comparison/share-summary`, { params });
    return unwrapPayload(res);
  },

  /**
   * POST /rfqs/{rfqId}/award - Finalize WHOLE or SPLIT award and automatically generate Work Orders
   */
  awardRfq: async (rfqId, data = {}) => {
    const res = await apiClient.post(`/rfqs/${rfqId}/award`, data);
    return unwrapPayload(res);
  },

  // =========================================================
  // 5. Procurement - Work Orders (10 Endpoints)
  // =========================================================

  /**
   * GET /work-orders - List work orders with project, partner, and status filters
   */
  getWorkOrders: async (params = {}) => {
    const res = await apiClient.get('/work-orders', { params });
    return unwrapList(res, ['workOrders', 'orders', 'items']);
  },

  /**
   * POST /work-orders - Create a direct Work Order without an RFQ
   */
  createWorkOrder: async (data = {}) => {
    const res = await apiClient.post('/work-orders', data);
    const result = unwrapPayload(res);
    return result?.workOrder || result;
  },

  /**
   * GET /work-orders/{id} - Get Work Order details, lines, progress %, and earned value in paise
   */
  getWorkOrderById: async (workOrderId) => {
    const res = await apiClient.get(`/work-orders/${workOrderId}`);
    const result = unwrapPayload(res);
    return result?.workOrder || result;
  },

  /**
   * POST /work-orders/{id}/start - Transition Work Order to IN_PROGRESS
   */
  startWorkOrder: async (workOrderId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/start`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /work-orders/{id}/complete - Mark Work Order as COMPLETED
   */
  completeWorkOrder: async (workOrderId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/complete`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /work-orders/{id}/cancel - Cancel Work Order
   */
  cancelWorkOrder: async (workOrderId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/cancel`, data);
    return unwrapPayload(res);
  },

  /**
   * GET /work-orders/{id}/updates - List all milestone progress updates on Work Order
   */
  getWorkOrderUpdates: async (workOrderId, params = {}) => {
    const res = await apiClient.get(`/work-orders/${workOrderId}/updates`, { params });
    return unwrapList(res, ['updates', 'progressUpdates', 'items']);
  },

  /**
   * POST /work-orders/{id}/updates - Firm staff records verified progress update directly
   */
  addWorkOrderUpdate: async (workOrderId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/updates`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /work-orders/{id}/updates/{updateId}/verify - Verify vendor progress update & recompute project progress
   */
  verifyWorkOrderUpdate: async (workOrderId, updateId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/updates/${updateId}/verify`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /work-orders/{id}/updates/{updateId}/reject - Reject inflated/inaccurate vendor progress update
   */
  rejectWorkOrderUpdate: async (workOrderId, updateId, data = {}) => {
    const res = await apiClient.post(`/work-orders/${workOrderId}/updates/${updateId}/reject`, data);
    return unwrapPayload(res);
  },

  // =========================================================
  // 6. Procurement - Client Quotations (5 Endpoints)
  // =========================================================

  /**
   * GET /client-quotations - List client quotations (cost-masked per permission)
   */
  getClientQuotations: async (params = {}) => {
    const res = await apiClient.get('/client-quotations', { params });
    return unwrapList(res, ['quotations', 'clientQuotations', 'items']);
  },

  /**
   * POST /client-quotations - Create client quotation with line markups in exact integer paise math
   */
  createClientQuotation: async (data = {}) => {
    const res = await apiClient.post('/client-quotations', data);
    const result = unwrapPayload(res);
    return result?.quotation || result?.clientQuotation || result;
  },

  /**
   * GET /client-quotations/{id} - Get client quotation detail (permission-aware cost masking)
   */
  getClientQuotationById: async (quotationId) => {
    const res = await apiClient.get(`/client-quotations/${quotationId}`);
    const result = unwrapPayload(res);
    return result?.quotation || result?.clientQuotation || result;
  },

  /**
   * POST /client-quotations/{id}/submit-approval - Submit client quotation to M2.7 Client Approvals engine
   */
  submitClientQuotationApproval: async (quotationId, data = {}) => {
    const res = await apiClient.post(`/client-quotations/${quotationId}/submit-approval`, data);
    return unwrapPayload(res);
  },

  /**
   * POST /client-quotations/{id}/revise - Create new revision of client quotation and supersede prior revision
   */
  reviseClientQuotation: async (quotationId, data = {}) => {
    const res = await apiClient.post(`/client-quotations/${quotationId}/revise`, data);
    const result = unwrapPayload(res);
    return result?.quotation || result?.clientQuotation || result;
  },

  // =========================================================
  // 7. Procurement - Vendor Portal Admin (4 Endpoints)
  // =========================================================

  /**
   * POST /vendor-portal/partners/{partnerId}/codes - Generate single-use 8-char Vendor Connect Code
   */
  generateVendorConnectCode: async (partnerId, data = {}) => {
    const res = await apiClient.post(`/vendor-portal/partners/${encodeURIComponent(partnerId)}/codes`, data);
    return unwrapPayload(res);
  },

  /**
   * GET /vendor-portal/partners/{partnerId}/codes - List connect codes issued for a Partner
   */
  getVendorConnectCodes: async (partnerId, params = {}) => {
    const res = await apiClient.get(`/vendor-portal/partners/${encodeURIComponent(partnerId)}/codes`, { params });
    return unwrapList(res, ['codes', 'links', 'items']);
  },

  /**
   * DELETE /vendor-portal/partners/{partnerId}/codes/{codeId} - Revoke unused vendor connect code
   */
  revokeVendorConnectCode: async (partnerId, codeId) => {
    const res = await apiClient.delete(`/vendor-portal/partners/${encodeURIComponent(partnerId)}/codes/${encodeURIComponent(codeId)}`);
    return unwrapPayload(res);
  },

  /**
   * POST /vendor-portal/links/{linkId}/revoke - Revoke an active VendorLink immediately blocking vendor portal access
   */
  revokeVendorLink: async (linkId, data = {}) => {
    const res = await apiClient.post(`/vendor-portal/links/${encodeURIComponent(linkId)}/revoke`, data);
    return unwrapPayload(res);
  }
};

export default rfqService;
