import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  CalendarClock,
  Wallet,
  FileSpreadsheet,
  RefreshCw,
  Plus,
  Trash2,
  Download,
  CheckCircle2,
  AlertCircle,
  X
} from 'lucide-react';
import { hrService } from '../../services/hrService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function HrPayrollPage() {
  const [activeTab, setActiveTab] = useState('payroll');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Setup & Employees
  const [employeeId, setEmployeeId] = useState('');
  const [empProfile, setEmpProfile] = useState(null);
  const [profileJson, setProfileJson] = useState('{}');
  const [revisions, setRevisions] = useState([]);
  const [newRevision, setNewRevision] = useState({ effectiveFrom: '', basicSalary: '' });
  const [holidays, setHolidays] = useState([]);
  const [newHoliday, setNewHoliday] = useState({ name: '', date: '' });
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [newLeaveType, setNewLeaveType] = useState({ name: '', code: '', annualQuota: 12 });

  // Leaves & Attendance
  const [leaves, setLeaves] = useState([]);
  const [newLeave, setNewLeave] = useState({ employeeId: '', leaveTypeId: '', fromDate: '', toDate: '', reason: '' });
  const [leaveAdjust, setLeaveAdjust] = useState({ employeeId: '', leaveTypeId: '', delta: 1, reason: '' });
  const [attendance, setAttendance] = useState([]);
  const [newAttendance, setNewAttendance] = useState({ employeeId: '', date: '', status: 'PRESENT' });

  // Advances & Claims
  const [advances, setAdvances] = useState([]);
  const [newAdvance, setNewAdvance] = useState({ employeeId: '', amount: '', reason: '' });
  const [claims, setClaims] = useState([]);
  const [newClaim, setNewClaim] = useState({ employeeId: '', amount: '', title: '' });

  // Payroll, Payslips & Reports
  const [runs, setRuns] = useState([]);
  const [newRun, setNewRun] = useState({ month: new Date().toISOString().slice(0, 7) });
  const [selectedRun, setSelectedRun] = useState(null);
  const [adjustmentForm, setAdjustmentForm] = useState({ employeeId: '', amount: '', note: '' });
  const [payslips, setPayslips] = useState([]);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [registerReport, setRegisterReport] = useState(null);
  const [overheadReport, setOverheadReport] = useState(null);

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadHrData = useCallback(async () => {
    setLoading(true);
    try {
      const [hld, lts, lvs, att, adv, clm, pr, ps, reg, ovh] = await Promise.all([
        hrService.getHolidays().catch(() => []),
        hrService.getLeaveTypes().catch(() => []),
        hrService.getLeaves().catch(() => []),
        hrService.getAttendance().catch(() => []),
        hrService.getAdvances().catch(() => []),
        hrService.getClaims().catch(() => []),
        hrService.getPayrollRuns().catch(() => []),
        hrService.getPayslips().catch(() => []),
        hrService.getPayrollRegisterReport().catch(() => null),
        hrService.getPayrollOverheadReport().catch(() => null)
      ]);
      setHolidays(hld);
      setLeaveTypes(lts);
      setLeaves(lvs);
      setAttendance(att);
      setAdvances(adv);
      setClaims(clm);
      setRuns(pr);
      setPayslips(ps);
      setRegisterReport(reg);
      setOverheadReport(ovh);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load HR & Payroll data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHrData();
  }, [loadHrData]);

  const handleLoadEmployee = async () => {
    if (!employeeId.trim()) return;
    try {
      const [prof, revs] = await Promise.all([
        hrService.getEmployeeProfile(employeeId.trim()).catch(() => null),
        hrService.getSalaryRevisions(employeeId.trim()).catch(() => [])
      ]);
      setEmpProfile(prof);
      setProfileJson(JSON.stringify(prof || {}, null, 2));
      setRevisions(revs);
      showToast('Employee HR profile loaded.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load employee profile'), 'error');
    }
  };

  const handleRunAction = async (runId, action) => {
    try {
      if (action === 'view') {
        const det = await hrService.getPayrollRunById(runId);
        setSelectedRun(det?.run || det);
        return;
      }
      if (action === 'compute') await hrService.computePayrollRun(runId, {});
      if (action === 'finalise') await hrService.finalisePayrollRun(runId, {});
      if (action === 'pay') await hrService.payPayrollRun(runId, {});
      if (action === 'cancel') await hrService.cancelPayrollRun(runId, { reason: 'Cancelled' });
      if (action === 'csv') { await hrService.exportPayrollBankCsv(runId); return; }
      showToast(`Payroll run ${action} completed.`);
      await loadHrData();
    } catch (err) {
      showToast(extractErrorMessage(err, `Payroll ${action} failed`), 'error');
    }
  };

  return (
    <div className="sm-page">
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>HR &amp; Payroll</h1>
          <p>Employee profiles, salary revisions, holidays, leaves, attendance, advances, claims &amp; payroll runs.</p>
        </div>
        <div className="sm-header-actions">
          <button type="button" className="sm-btn" onClick={loadHrData} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      {notice && (
        <div className={`sm-banner ${notice.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            {notice.text}
          </span>
          <button type="button" className="sm-btn is-sm" onClick={() => setNotice(null)}><X size={13} /></button>
        </div>
      )}

      <section className="sm-kpi-grid">
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Payroll Runs</div>
          <div className="sm-kpi-value">{runs.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Leave Requests</div>
          <div className="sm-kpi-value">{leaves.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Expense Claims</div>
          <div className="sm-kpi-value">{claims.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Payslips</div>
          <div className="sm-kpi-value">{payslips.length}</div>
        </div>
      </section>

      <nav className="sm-tabs">
        {[
          { key: 'payroll', label: 'Payroll & Reports', icon: FileSpreadsheet },
          { key: 'leaves', label: 'Leaves & Attendance', icon: CalendarClock },
          { key: 'advances', label: 'Advances & Claims', icon: Wallet },
          { key: 'setup', label: 'Employees & Setup', icon: Briefcase }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} type="button" className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`} onClick={() => setActiveTab(t.key)}>
              <Icon size={14} /> <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: PAYROLL & REPORTS */}
      {activeTab === 'payroll' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Payroll Runs ({runs.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.createPayrollRun({ month: newRun.month, period: newRun.month })
                  .then(() => { showToast('Payroll run created.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" type="month" value={newRun.month} onChange={(e) => setNewRun({ month: e.target.value })} />
              <button type="submit" className="sm-btn is-primary"><Plus size={14} /> Create Run</button>
            </form>
            <div className="sm-list">
              {runs.length === 0 ? <div className="sm-empty">No payroll runs yet.</div> : runs.map((r) => {
                const rid = getId(r);
                return (
                  <div key={rid} className="sm-row-card">
                    <div className="sm-row-top">
                      <span className="sm-row-title">{r.period || r.month || rid}</span>
                      <span className="sm-badge">{r.status || 'DRAFT'}</span>
                    </div>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => handleRunAction(rid, 'view')}>View</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleRunAction(rid, 'compute')}>Compute</button>
                      <button type="button" className="sm-btn is-primary is-sm" onClick={() => handleRunAction(rid, 'finalise')}>Finalise</button>
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => handleRunAction(rid, 'pay')}>Pay</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => handleRunAction(rid, 'csv')}><Download size={12} /> Bank CSV</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => handleRunAction(rid, 'cancel')}>Cancel</button>
                    </div>
                  </div>
                );
              })}
            </div>
            {selectedRun && (
              <div className="sm-card" style={{ padding: 12, background: '#FAF8F5' }}>
                <strong>Run Adjustment ({getId(selectedRun)})</strong>
                <div className="sm-form-grid">
                  <input className="sm-input" placeholder="Employee ID" value={adjustmentForm.employeeId} onChange={(e) => setAdjustmentForm((s) => ({ ...s, employeeId: e.target.value }))} />
                  <input className="sm-input" type="number" placeholder="Amount" value={adjustmentForm.amount} onChange={(e) => setAdjustmentForm((s) => ({ ...s, amount: e.target.value }))} />
                  <input className="sm-input" placeholder="Note" value={adjustmentForm.note} onChange={(e) => setAdjustmentForm((s) => ({ ...s, note: e.target.value }))} />
                  <button
                    type="button"
                    className="sm-btn is-primary"
                    onClick={() => hrService.addPayrollAdjustment(getId(selectedRun), {
                      employeeId: adjustmentForm.employeeId.trim(),
                      amount: Number(adjustmentForm.amount) || 0,
                      note: adjustmentForm.note.trim()
                    }).then(() => { setAdjustmentForm({ employeeId: '', amount: '', note: '' }); showToast('Adjustment added.'); handleRunAction(getId(selectedRun), 'view'); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
                  >
                    Add Adjustment
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Payslips ({payslips.length}) &amp; Reports</h2></div>
            <div className="sm-list">
              {payslips.slice(0, 8).map((p) => (
                <div key={getId(p)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{p.employeeName || p.period || getId(p)}</span>
                    <button type="button" className="sm-btn is-sm" onClick={() => hrService.getPayslipById(getId(p)).then(setSelectedPayslip)}>View</button>
                  </div>
                </div>
              ))}
            </div>
            {selectedPayslip && (
              <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>
                {JSON.stringify(selectedPayslip, null, 2)}
              </pre>
            )}
            <div className="sm-row-card">
              <strong>Register Report:</strong>
              <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(registerReport || {}, null, 2)}</pre>
            </div>
            <div className="sm-row-card">
              <strong>Overhead Report:</strong>
              <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(overheadReport || {}, null, 2)}</pre>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: LEAVES & ATTENDANCE */}
      {activeTab === 'leaves' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Leave Requests ({leaves.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.applyLeave({
                  ...(newLeave.employeeId.trim() ? { employeeId: newLeave.employeeId.trim() } : {}),
                  ...(newLeave.leaveTypeId.trim() ? { leaveTypeId: newLeave.leaveTypeId.trim() } : {}),
                  fromDate: newLeave.fromDate,
                  toDate: newLeave.toDate,
                  reason: newLeave.reason.trim()
                }).then(() => { setNewLeave({ employeeId: '', leaveTypeId: '', fromDate: '', toDate: '', reason: '' }); showToast('Leave applied.'); loadHrData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Leave Type ID" value={newLeave.leaveTypeId} onChange={(e) => setNewLeave((s) => ({ ...s, leaveTypeId: e.target.value }))} />
              <input className="sm-input" type="date" value={newLeave.fromDate} onChange={(e) => setNewLeave((s) => ({ ...s, fromDate: e.target.value }))} />
              <input className="sm-input" type="date" value={newLeave.toDate} onChange={(e) => setNewLeave((s) => ({ ...s, toDate: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Apply Leave</button>
            </form>
            <div className="sm-form-grid">
              <input className="sm-input" placeholder="Employee ID" value={leaveAdjust.employeeId} onChange={(e) => setLeaveAdjust((s) => ({ ...s, employeeId: e.target.value }))} />
              <input className="sm-input" placeholder="Type ID" value={leaveAdjust.leaveTypeId} onChange={(e) => setLeaveAdjust((s) => ({ ...s, leaveTypeId: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Delta" value={leaveAdjust.delta} onChange={(e) => setLeaveAdjust((s) => ({ ...s, delta: e.target.value }))} />
              <button
                type="button"
                className="sm-btn"
                onClick={() => hrService.adjustLeaveBalance({ ...leaveAdjust, delta: Number(leaveAdjust.delta) }).then(() => showToast('Balance adjusted.')).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                Adjust Balance
              </button>
            </div>
            <div className="sm-list">
              {leaves.map((l) => (
                <div key={getId(l)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{l.employeeName || l.reason || getId(l)}</span>
                    <div className="sm-actions">
                      <span className="sm-badge">{l.status || 'PENDING'}</span>
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => hrService.decideLeave(getId(l), { decision: 'APPROVE' }).then(() => loadHrData())}>Approve</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => hrService.decideLeave(getId(l), { decision: 'REJECT' }).then(() => loadHrData())}>Reject</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Attendance ({attendance.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.markAttendance(newAttendance)
                  .then(() => { showToast('Attendance marked.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Employee ID" value={newAttendance.employeeId} onChange={(e) => setNewAttendance((s) => ({ ...s, employeeId: e.target.value }))} />
              <input className="sm-input" type="date" value={newAttendance.date} onChange={(e) => setNewAttendance((s) => ({ ...s, date: e.target.value }))} />
              <select className="sm-select" value={newAttendance.status} onChange={(e) => setNewAttendance((s) => ({ ...s, status: e.target.value }))}>
                <option value="PRESENT">PRESENT</option>
                <option value="ABSENT">ABSENT</option>
                <option value="HALF_DAY">HALF_DAY</option>
              </select>
              <button type="submit" className="sm-btn is-primary">Mark</button>
            </form>
            <div className="sm-list">
              {attendance.slice(0, 12).map((a, idx) => (
                <div key={getId(a) || idx} className="sm-row-card">
                  <span>{a.employeeName || a.employeeId} — {a.date} ({a.status})</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: ADVANCES & CLAIMS */}
      {activeTab === 'advances' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Salary Advances ({advances.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.createAdvance({ ...newAdvance, amount: Number(newAdvance.amount) || 0 })
                  .then(() => { setNewAdvance({ employeeId: '', amount: '', reason: '' }); showToast('Advance created.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Employee ID" value={newAdvance.employeeId} onChange={(e) => setNewAdvance((s) => ({ ...s, employeeId: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newAdvance.amount} onChange={(e) => setNewAdvance((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Create</button>
            </form>
            <div className="sm-list">
              {advances.map((a) => (
                <div key={getId(a)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{a.employeeName || a.employeeId} — {a.amount}</span>
                    <button type="button" className="sm-btn is-success is-sm" onClick={() => hrService.disburseAdvance(getId(a), {}).then(() => { showToast('Disbursed.'); loadHrData(); })}>Disburse</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Expense Claims ({claims.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.createClaim({ ...newClaim, amount: Number(newClaim.amount) || 0 })
                  .then(() => { setNewClaim({ employeeId: '', amount: '', title: '' }); showToast('Claim created.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Title" value={newClaim.title} onChange={(e) => setNewClaim((s) => ({ ...s, title: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newClaim.amount} onChange={(e) => setNewClaim((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Submit</button>
            </form>
            <div className="sm-list">
              {claims.map((c) => (
                <div key={getId(c)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{c.title || getId(c)} — {c.amount}</span>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => hrService.decideClaim(getId(c), { decision: 'APPROVE' }).then(() => loadHrData())}>Approve</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => hrService.decideClaim(getId(c), { decision: 'REJECT' }).then(() => loadHrData())}>Reject</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: EMPLOYEES & SETUP */}
      {activeTab === 'setup' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Employee HR Profile &amp; Revisions</h2></div>
            <div className="sm-form-grid">
              <input className="sm-input" placeholder="Employee ID" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} />
              <button type="button" className="sm-btn is-primary" onClick={handleLoadEmployee}>Load Profile</button>
            </div>
            <textarea className="sm-textarea" value={profileJson} onChange={(e) => setProfileJson(e.target.value)} placeholder="Employee profile JSON" />
            <button
              type="button"
              className="sm-btn"
              onClick={() => {
                if (!employeeId.trim()) return;
                try {
                  const data = JSON.parse(profileJson);
                  hrService.upsertEmployeeProfile(employeeId.trim(), data)
                    .then(() => { showToast('Profile saved.'); handleLoadEmployee(); })
                    .catch((err) => showToast(extractErrorMessage(err), 'error'));
                } catch {
                  showToast('Invalid JSON.', 'error');
                }
              }}
            >
              Save Profile
            </button>
            {empProfile && <span className="sm-badge is-green">Profile Loaded</span>}
            <div className="sm-form-grid">
              <input className="sm-input" type="date" value={newRevision.effectiveFrom} onChange={(e) => setNewRevision((s) => ({ ...s, effectiveFrom: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Basic Salary" value={newRevision.basicSalary} onChange={(e) => setNewRevision((s) => ({ ...s, basicSalary: e.target.value }))} />
              <button
                type="button"
                className="sm-btn is-primary"
                onClick={() => {
                  if (!employeeId.trim()) return;
                  hrService.createSalaryRevision(employeeId.trim(), { ...newRevision, basicSalary: Number(newRevision.basicSalary) || 0 })
                    .then(() => { setNewRevision({ effectiveFrom: '', basicSalary: '' }); showToast('Salary revision created.'); handleLoadEmployee(); })
                    .catch((err) => showToast(extractErrorMessage(err), 'error'));
                }}
              >
                Add Revision
              </button>
            </div>
            {revisions.length > 0 && <div className="sm-row-meta">{revisions.length} salary revision(s) recorded.</div>}
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Holidays ({holidays.length}) &amp; Leave Types ({leaveTypes.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.createHoliday(newHoliday)
                  .then(() => { setNewHoliday({ name: '', date: '' }); showToast('Holiday created.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Holiday name" value={newHoliday.name} onChange={(e) => setNewHoliday((s) => ({ ...s, name: e.target.value }))} />
              <input className="sm-input" type="date" value={newHoliday.date} onChange={(e) => setNewHoliday((s) => ({ ...s, date: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Add Holiday</button>
            </form>
            <div className="sm-list">
              {holidays.map((h) => (
                <div key={getId(h)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{h.name} — {h.date}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => hrService.deleteHoliday(getId(h)).then(() => { showToast('Holiday deleted.'); loadHrData(); })}><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
            </div>

            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                hrService.createLeaveType({ ...newLeaveType, annualQuota: Number(newLeaveType.annualQuota) || 0 })
                  .then(() => { setNewLeaveType({ name: '', code: '', annualQuota: 12 }); showToast('Leave type created.'); loadHrData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Leave type name" value={newLeaveType.name} onChange={(e) => setNewLeaveType((s) => ({ ...s, name: e.target.value }))} />
              <input className="sm-input" placeholder="Code" value={newLeaveType.code} onChange={(e) => setNewLeaveType((s) => ({ ...s, code: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Quota" value={newLeaveType.annualQuota} onChange={(e) => setNewLeaveType((s) => ({ ...s, annualQuota: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Add Type</button>
            </form>
            <div className="sm-list">
              {leaveTypes.map((lt) => (
                <div key={getId(lt)} className="sm-row-card">{lt.name} ({lt.code}) — {lt.annualQuota ?? '—'} days</div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default HrPayrollPage;
