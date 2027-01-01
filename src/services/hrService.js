import { apiClient } from './apiClient';

/**
 * HR & Payroll Service — Full Integration (34/34 Endpoints)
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

function triggerBlobDownload(response, fileName) {
  const blob = response instanceof Blob ? response : new Blob([response?.data || response]);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
  return true;
}

export const hrService = {
  // =========================================================================
  // 1. Employees, Holidays & Leave Types (9 Endpoints)
  // =========================================================================

  /** GET /hr/employees/{employeeId}/profile */
  getEmployeeProfile: async (employeeId) => {
    const res = await apiClient.get(`/hr/employees/${encodeURIComponent(employeeId)}/profile`);
    return unwrapPayload(res);
  },

  /** PUT /hr/employees/{employeeId}/profile */
  upsertEmployeeProfile: async (employeeId, data = {}) => {
    const res = await apiClient.put(`/hr/employees/${encodeURIComponent(employeeId)}/profile`, data);
    return unwrapPayload(res);
  },

  /** GET /hr/employees/{employeeId}/salary-revisions */
  getSalaryRevisions: async (employeeId, params = {}) => {
    const res = await apiClient.get(`/hr/employees/${encodeURIComponent(employeeId)}/salary-revisions`, { params });
    return unwrapList(res, ['revisions', 'salaryRevisions', 'items']);
  },

  /** POST /hr/employees/{employeeId}/salary-revisions */
  createSalaryRevision: async (employeeId, data = {}) => {
    const res = await apiClient.post(`/hr/employees/${encodeURIComponent(employeeId)}/salary-revisions`, data);
    return unwrapPayload(res);
  },

  /** GET /hr/holidays */
  getHolidays: async (params = {}) => {
    const res = await apiClient.get('/hr/holidays', { params });
    return unwrapList(res, ['holidays', 'items']);
  },

  /** POST /hr/holidays */
  createHoliday: async (data = {}) => {
    const res = await apiClient.post('/hr/holidays', data);
    return unwrapPayload(res);
  },

  /** DELETE /hr/holidays/{id} */
  deleteHoliday: async (id) => {
    const res = await apiClient.delete(`/hr/holidays/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** GET /hr/leave-types */
  getLeaveTypes: async (params = {}) => {
    const res = await apiClient.get('/hr/leave-types', { params });
    return unwrapList(res, ['leaveTypes', 'types', 'items']);
  },

  /** POST /hr/leave-types */
  createLeaveType: async (data = {}) => {
    const res = await apiClient.post('/hr/leave-types', data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 2. Leaves & Attendance (6 Endpoints)
  // =========================================================================

  /** POST /hr/leaves/adjust */
  adjustLeaveBalance: async (data = {}) => {
    const res = await apiClient.post('/hr/leaves/adjust', data);
    return unwrapPayload(res);
  },

  /** GET /hr/leaves */
  getLeaves: async (params = {}) => {
    const res = await apiClient.get('/hr/leaves', { params });
    return unwrapList(res, ['leaves', 'requests', 'items']);
  },

  /** POST /hr/leaves */
  applyLeave: async (data = {}) => {
    const res = await apiClient.post('/hr/leaves', data);
    return unwrapPayload(res);
  },

  /** POST /hr/leaves/{id}/decide */
  decideLeave: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/leaves/${encodeURIComponent(id)}/decide`, data);
    return unwrapPayload(res);
  },

  /** GET /hr/attendance */
  getAttendance: async (params = {}) => {
    const res = await apiClient.get('/hr/attendance', { params });
    return unwrapList(res, ['attendance', 'records', 'items']);
  },

  /** POST /hr/attendance */
  markAttendance: async (data = {}) => {
    const res = await apiClient.post('/hr/attendance', data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 3. Salary Advances & Expense Claims (6 Endpoints)
  // =========================================================================

  /** GET /hr/advances */
  getAdvances: async (params = {}) => {
    const res = await apiClient.get('/hr/advances', { params });
    return unwrapList(res, ['advances', 'items']);
  },

  /** POST /hr/advances */
  createAdvance: async (data = {}) => {
    const res = await apiClient.post('/hr/advances', data);
    return unwrapPayload(res);
  },

  /** POST /hr/advances/{id}/disburse */
  disburseAdvance: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/advances/${encodeURIComponent(id)}/disburse`, data);
    return unwrapPayload(res);
  },

  /** GET /hr/claims */
  getClaims: async (params = {}) => {
    const res = await apiClient.get('/hr/claims', { params });
    return unwrapList(res, ['claims', 'items']);
  },

  /** POST /hr/claims */
  createClaim: async (data = {}) => {
    const res = await apiClient.post('/hr/claims', data);
    return unwrapPayload(res);
  },

  /** POST /hr/claims/{id}/decide */
  decideClaim: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/claims/${encodeURIComponent(id)}/decide`, data);
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. Payroll Runs, Payslips & Reports (13 Endpoints)
  // =========================================================================

  /** GET /hr/payroll-runs */
  getPayrollRuns: async (params = {}) => {
    const res = await apiClient.get('/hr/payroll-runs', { params });
    return unwrapList(res, ['runs', 'payrollRuns', 'items']);
  },

  /** POST /hr/payroll-runs */
  createPayrollRun: async (data = {}) => {
    const res = await apiClient.post('/hr/payroll-runs', data);
    return unwrapPayload(res);
  },

  /** GET /hr/payroll-runs/{id} */
  getPayrollRunById: async (id) => {
    const res = await apiClient.get(`/hr/payroll-runs/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** POST /hr/payroll-runs/{id}/compute */
  computePayrollRun: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/payroll-runs/${encodeURIComponent(id)}/compute`, data);
    return unwrapPayload(res);
  },

  /** POST /hr/payroll-runs/{id}/adjustments */
  addPayrollAdjustment: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/payroll-runs/${encodeURIComponent(id)}/adjustments`, data);
    return unwrapPayload(res);
  },

  /** POST /hr/payroll-runs/{id}/finalise */
  finalisePayrollRun: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/payroll-runs/${encodeURIComponent(id)}/finalise`, data);
    return unwrapPayload(res);
  },

  /** POST /hr/payroll-runs/{id}/pay */
  payPayrollRun: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/payroll-runs/${encodeURIComponent(id)}/pay`, data);
    return unwrapPayload(res);
  },

  /** POST /hr/payroll-runs/{id}/cancel */
  cancelPayrollRun: async (id, data = {}) => {
    const res = await apiClient.post(`/hr/payroll-runs/${encodeURIComponent(id)}/cancel`, data);
    return unwrapPayload(res);
  },

  /** GET /hr/payroll-runs/{id}/bank-csv */
  exportPayrollBankCsv: async (id, fileName = `payroll-${id}-bank.csv`) => {
    const res = await apiClient.get(`/hr/payroll-runs/${encodeURIComponent(id)}/bank-csv`, { responseType: 'blob' });
    return triggerBlobDownload(res, fileName);
  },

  /** GET /hr/payslips */
  getPayslips: async (params = {}) => {
    const res = await apiClient.get('/hr/payslips', { params });
    return unwrapList(res, ['payslips', 'items']);
  },

  /** GET /hr/payslips/{id} */
  getPayslipById: async (id) => {
    const res = await apiClient.get(`/hr/payslips/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** GET /hr/reports/register */
  getPayrollRegisterReport: async (params = {}) => {
    const res = await apiClient.get('/hr/reports/register', { params });
    return unwrapPayload(res);
  },

  /** GET /hr/reports/overhead */
  getPayrollOverheadReport: async (params = {}) => {
    const res = await apiClient.get('/hr/reports/overhead', { params });
    return unwrapPayload(res);
  },

  // =========================================================================
  // 4. HR Self-Service (/me/hr/*)
  // =========================================================================

  /** GET /me/hr/profile - Get my HR profile */
  getMyHrProfile: async () => {
    const res = await apiClient.get('/me/hr/profile');
    return unwrapPayload(res);
  },

  /** GET /me/hr/payslips - List my payslips */
  getMyPayslips: async (params = {}) => {
    const res = await apiClient.get('/me/hr/payslips', { params });
    return unwrapList(res, ['payslips', 'items']);
  },

  /** GET /me/hr/payslips/{id} - Get my payslip */
  getMyPayslipById: async (id) => {
    const res = await apiClient.get(`/me/hr/payslips/${encodeURIComponent(id)}`);
    return unwrapPayload(res);
  },

  /** GET /me/hr/leaves - List my leave requests */
  getMyLeaves: async (params = {}) => {
    const res = await apiClient.get('/me/hr/leaves', { params });
    return unwrapList(res, ['leaves', 'items']);
  },

  /** POST /me/hr/leaves - Apply my leave */
  applyMyLeave: async (data = {}) => {
    const res = await apiClient.post('/me/hr/leaves', data);
    return unwrapPayload(res);
  },

  /** GET /me/hr/attendance - List my attendance */
  getMyAttendance: async (params = {}) => {
    const res = await apiClient.get('/me/hr/attendance', { params });
    return unwrapList(res, ['attendance', 'records', 'items']);
  },

  /** GET /me/hr/claims - List my expense claims */
  getMyClaims: async (params = {}) => {
    const res = await apiClient.get('/me/hr/claims', { params });
    return unwrapList(res, ['claims', 'items']);
  },

  /** POST /me/hr/claims - Submit my expense claim */
  submitMyClaim: async (data = {}) => {
    const res = await apiClient.post('/me/hr/claims', data);
    return unwrapPayload(res);
  }
};

export default hrService;
