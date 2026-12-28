import { apiClient } from './apiClient';

/**
 * Platform Billing (Razorpay) & Admin Gateway Service (18 client-callable endpoints)
 * Note: POST /webhooks/razorpay is a server-to-server HMAC-SHA256 webhook receiver.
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

export const platformBillingService = {
  // =========================================================================
  // 1. Platform Billing — Razorpay (7 Client Endpoints)
  // =========================================================================

  /** GET /billing/online/config */
  getOnlineConfig: async () => {
    const res = await apiClient.get('/billing/online/config');
    return unwrapPayload(res);
  },

  /** POST /billing/invoices/{id}/pay-online */
  createInvoiceOnlineOrder: async (invoiceId, data = {}) => {
    const res = await apiClient.post(`/billing/invoices/${encodeURIComponent(invoiceId)}/pay-online`, data);
    return unwrapPayload(res);
  },

  /** POST /billing/checkout/quote */
  getCheckoutQuote: async (data = {}) => {
    const res = await apiClient.post('/billing/checkout/quote', data);
    return unwrapPayload(res);
  },

  /** POST /billing/checkout */
  createCheckoutOrder: async (data = {}) => {
    const res = await apiClient.post('/billing/checkout', data);
    return unwrapPayload(res);
  },

  /** DELETE /billing/checkout/current */
  cancelCurrentCheckout: async () => {
    const res = await apiClient.delete('/billing/checkout/current');
    return unwrapPayload(res);
  },

  /** POST /billing/online/confirm */
  confirmOnlinePayment: async (data = {}) => {
    const res = await apiClient.post('/billing/online/confirm', data);
    return unwrapPayload(res);
  },

  /** GET /billing/online/orders/{ourOrderId}/status */
  getOnlineOrderStatus: async (ourOrderId) => {
    const res = await apiClient.get(`/billing/online/orders/${encodeURIComponent(ourOrderId)}/status`);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 2. Admin Gateway (11 Endpoints)
  // =========================================================================

  /** GET /admin/billing/gateway/health */
  getGatewayHealth: async () => {
    const res = await apiClient.get('/admin/billing/gateway/health');
    return unwrapPayload(res);
  },

  /** GET /admin/billing/gateway/orders */
  getGatewayOrders: async (params = {}) => {
    const res = await apiClient.get('/admin/billing/gateway/orders', { params });
    return unwrapList(res, ['orders', 'items']);
  },

  /** GET /admin/billing/gateway/orders/{id} */
  getGatewayOrderById: async (id) => {
    const res = await apiClient.get(`/admin/billing/gateway/orders/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** POST /admin/billing/gateway/orders/{id}/sync */
  syncGatewayOrder: async (id) => {
    const res = await apiClient.post(`/admin/billing/gateway/orders/${encodeURIComponent(id)}/sync`, {});
    return unwrapPayload(res);
  },

  /** GET /admin/billing/gateway/events */
  getGatewayEvents: async (params = {}) => {
    const res = await apiClient.get('/admin/billing/gateway/events', { params });
    return unwrapList(res, ['events', 'items']);
  },

  /** POST /admin/billing/gateway/events/{id}/retry */
  retryGatewayEvent: async (id) => {
    const res = await apiClient.post(`/admin/billing/gateway/events/${encodeURIComponent(id)}/retry`, {});
    return unwrapPayload(res);
  },

  /** GET /admin/billing/gateway/review */
  getGatewayReviewQueue: async (params = {}) => {
    const res = await apiClient.get('/admin/billing/gateway/review', { params });
    return unwrapList(res, ['orders', 'items']);
  },

  /** POST /admin/billing/gateway/review/{orderId}/retry */
  retryReviewOrder: async (orderId) => {
    const res = await apiClient.post(`/admin/billing/gateway/review/${encodeURIComponent(orderId)}/retry`, {});
    return unwrapPayload(res);
  },

  /** POST /admin/billing/gateway/review/{orderId}/dismiss */
  dismissReviewOrder: async (orderId, data = {}) => {
    const res = await apiClient.post(`/admin/billing/gateway/review/${encodeURIComponent(orderId)}/dismiss`, data);
    return unwrapPayload(res);
  },

  /** GET /admin/billing/gateway/refunds */
  getGatewayRefunds: async (params = {}) => {
    const res = await apiClient.get('/admin/billing/gateway/refunds', { params });
    return unwrapList(res, ['refunds', 'items']);
  },

  /** GET /admin/billing/gateway/audits */
  getGatewayAudits: async (params = {}) => {
    const res = await apiClient.get('/admin/billing/gateway/audits', { params });
    return unwrapList(res, ['audits', 'items']);
  }
};

export default platformBillingService;
