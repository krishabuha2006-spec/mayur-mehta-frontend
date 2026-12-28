import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  FileText,
  Receipt,
  Building2,
  CreditCard,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Lock
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { financeService } from '../../services/financeService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function FinancePage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Overview / project-scoped data
  const [budget, setBudget] = useState(null);
  const [contract, setContract] = useState(null);
  const [pnl, setPnl] = useState(null);
  const [pnlBasis, setPnlBasis] = useState('ACCRUAL');
  const [receivables, setReceivables] = useState(null);
  const [ageing, setAgeing] = useState(null);
  const [gstSummary, setGstSummary] = useState(null);
  const [periodLock, setPeriodLock] = useState(null);
  const [lockDate, setLockDate] = useState('');

  // Lists
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]);
  const [vendorBills, setVendorBills] = useState([]);
  const [vendorPayments, setVendorPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [quotationId, setQuotationId] = useState('');
  const [milestones, setMilestones] = useState([]);

  // Forms
  const [budgetLinesJson, setBudgetLinesJson] = useState('[]');
  const [newMilestone, setNewMilestone] = useState({ title: '', amount: '' });
  const [newInvoice, setNewInvoice] = useState({ title: '', amount: '' });
  const [newReceipt, setNewReceipt] = useState({ invoiceId: '', amount: '', mode: 'BANK' });
  const [newCreditNote, setNewCreditNote] = useState({ invoiceId: '', amount: '', reason: '' });
  const [newBill, setNewBill] = useState({ vendorName: '', amount: '' });
  const [newVendorPay, setNewVendorPay] = useState({ vendorBillId: '', amount: '', mode: 'BANK' });
  const [newExpense, setNewExpense] = useState({ title: '', category: 'SITE', amount: '' });

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(() => {
    let active = true;
    projectService.getProjects({ limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res?.items || res?.projects || res?.data || []);
        setProjects(list);
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    try {
      const [invs, rcpts, cns, bills, vPays, exps, rec, age, gst, lck] = await Promise.all([
        selectedProjectId ? financeService.getProjectInvoices(selectedProjectId).catch(() => []) : financeService.getInvoices().catch(() => []),
        financeService.getReceipts(selectedProjectId ? { projectId: selectedProjectId } : {}).catch(() => []),
        financeService.getCreditNotes(selectedProjectId ? { projectId: selectedProjectId } : {}).catch(() => []),
        selectedProjectId ? financeService.getProjectVendorBills(selectedProjectId).catch(() => []) : financeService.getVendorBills().catch(() => []),
        financeService.getVendorPayments(selectedProjectId ? { projectId: selectedProjectId } : {}).catch(() => []),
        selectedProjectId ? financeService.getProjectExpenses(selectedProjectId).catch(() => []) : financeService.getExpenses().catch(() => []),
        selectedProjectId ? financeService.getProjectReceivables(selectedProjectId).catch(() => null) : financeService.getReceivables().catch(() => null),
        financeService.getReceivableAgeing(selectedProjectId ? { projectId: selectedProjectId } : {}).catch(() => null),
        financeService.getGstSummary(selectedProjectId ? { projectId: selectedProjectId } : {}).catch(() => null),
        financeService.getPeriodLock().catch(() => null)
      ]);
      setInvoices(invs);
      setReceipts(rcpts);
      setCreditNotes(cns);
      setVendorBills(bills);
      setVendorPayments(vPays);
      setExpenses(exps);
      setReceivables(rec);
      setAgeing(age);
      setGstSummary(gst);
      setPeriodLock(lck);
      if (lck?.lockDate || lck?.date) setLockDate(String(lck.lockDate || lck.date).slice(0, 10));

      if (selectedProjectId) {
        const [bgt, ctr, pl] = await Promise.all([
          financeService.getProjectBudget(selectedProjectId).catch(() => null),
          financeService.getProjectContract(selectedProjectId).catch(() => null),
          financeService.getProjectPnl(selectedProjectId, { basis: pnlBasis }).catch(() => null)
        ]);
        setBudget(bgt);
        setBudgetLinesJson(JSON.stringify(bgt?.lines || [], null, 2));
        setContract(ctr);
        setPnl(pl);
      } else {
        setBudget(null);
        setContract(null);
        setPnl(null);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load finance data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, pnlBasis, showToast]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  const handleLoadMilestones = async () => {
    if (!quotationId.trim()) return;
    try {
      const list = await financeService.getMilestones(quotationId.trim());
      setMilestones(list);
      showToast(`Loaded ${list.length} milestone(s).`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load milestones'), 'error');
    }
  };

  return (
    <div className="sm-page">
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>Financials &amp; Project Accounting</h1>
          <p>Budgets, P&amp;L, invoices, milestones, receipts, credit notes, vendor bills, expenses &amp; GST.</p>
        </div>
        <div className="sm-header-actions">
          <select className="sm-select" value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)}>
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={getId(p)} value={getId(p)}>{p.name || p.title || p.code || getId(p)}</option>
            ))}
          </select>
          <button type="button" className="sm-btn" onClick={loadFinanceData} disabled={loading}>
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
          <div className="sm-kpi-label">Invoices</div>
          <div className="sm-kpi-value">{invoices.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Receipts</div>
          <div className="sm-kpi-value">{receipts.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Vendor Bills</div>
          <div className="sm-kpi-value">{vendorBills.length}</div>
        </div>
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Expenses</div>
          <div className="sm-kpi-value">{expenses.length}</div>
        </div>
      </section>

      <nav className="sm-tabs">
        {[
          { key: 'overview', label: 'Overview & Budget', icon: Wallet },
          { key: 'invoices', label: 'Invoices & Milestones', icon: FileText },
          { key: 'receipts', label: 'Receipts & Credit Notes', icon: Receipt },
          { key: 'vendors', label: 'Vendor Bills & Payments', icon: Building2 },
          { key: 'expenses', label: 'Expenses', icon: CreditCard }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} type="button" className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`} onClick={() => setActiveTab(t.key)}>
              <Icon size={14} /> <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: OVERVIEW & BUDGET */}
      {activeTab === 'overview' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Project Budget &amp; P&amp;L</h2>
              <select className="sm-select" value={pnlBasis} onChange={(e) => setPnlBasis(e.target.value)} style={{ height: 32 }}>
                <option value="ACCRUAL">Accrual Basis</option>
                <option value="CASH">Cash Basis</option>
              </select>
            </div>
            {!selectedProjectId ? (
              <div className="sm-empty">Select a project to view its budget, contract value &amp; P&amp;L.</div>
            ) : (
              <>
                <div className="sm-row-card">
                  <strong>Contract Value:</strong> {contract?.total ?? contract?.amount ?? '—'}
                </div>
                <div className="sm-row-card">
                  <strong>Budget Total:</strong> {budget?.total ?? budget?.amount ?? '—'}
                </div>
                <div className="sm-row-card">
                  <strong>P&amp;L ({pnlBasis}):</strong>
                  <pre style={{ fontSize: 11, margin: '6px 0 0', overflowX: 'auto' }}>{JSON.stringify(pnl || {}, null, 2)}</pre>
                </div>
                <textarea className="sm-textarea" value={budgetLinesJson} onChange={(e) => setBudgetLinesJson(e.target.value)} placeholder="Budget lines JSON array" />
                <button
                  type="button"
                  className="sm-btn is-primary"
                  onClick={() => {
                    try {
                      const lines = JSON.parse(budgetLinesJson);
                      financeService.replaceProjectBudgetLines(selectedProjectId, { lines })
                        .then(() => { showToast('Budget lines updated.'); loadFinanceData(); })
                        .catch((err) => showToast(extractErrorMessage(err), 'error'));
                    } catch {
                      showToast('Invalid JSON for budget lines.', 'error');
                    }
                  }}
                >
                  Save Budget Lines
                </button>
              </>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Receivables, Ageing, GST &amp; Lock</h2>
            </div>
            <div className="sm-row-card">
              <strong>Receivables:</strong>
              <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(receivables || {}, null, 2)}</pre>
            </div>
            <div className="sm-row-card">
              <strong>Receivable Ageing:</strong>
              <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(ageing || {}, null, 2)}</pre>
            </div>
            <div className="sm-row-card">
              <strong>GST Summary (Estimate):</strong>
              <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(gstSummary || {}, null, 2)}</pre>
            </div>
            <div className="sm-form-grid">
              <input className="sm-input" type="date" value={lockDate} onChange={(e) => setLockDate(e.target.value)} />
              <button
                type="button"
                className="sm-btn is-primary"
                onClick={() => financeService.setPeriodLock({ lockDate }).then(() => { showToast('Period lock updated.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                <Lock size={13} /> Set Lock Date
              </button>
            </div>
            {periodLock?.lockDate && <span className="sm-badge">Locked through: {String(periodLock.lockDate).slice(0, 10)}</span>}
          </section>
        </div>
      )}

      {/* TAB 2: INVOICES & MILESTONES */}
      {activeTab === 'invoices' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Client Invoices ({invoices.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                financeService.createInvoice({
                  ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
                  title: newInvoice.title.trim() || 'Client Invoice',
                  amount: Number(newInvoice.amount) || 0
                })
                  .then(() => { setNewInvoice({ title: '', amount: '' }); showToast('Draft invoice created.'); loadFinanceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Invoice title" value={newInvoice.title} onChange={(e) => setNewInvoice((s) => ({ ...s, title: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newInvoice.amount} onChange={(e) => setNewInvoice((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary"><Plus size={14} /> Create Draft</button>
            </form>
            <div className="sm-list">
              {invoices.length === 0 ? <div className="sm-empty">No invoices found.</div> : invoices.map((inv) => {
                const iid = getId(inv);
                return (
                  <div key={iid} className="sm-row-card">
                    <div className="sm-row-top">
                      <span className="sm-row-title">{inv.invoiceNumber || inv.title || 'Invoice'}</span>
                      <span className="sm-badge">{inv.status || 'DRAFT'}</span>
                    </div>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => financeService.getInvoiceById(iid).then(setSelectedInvoice).catch((err) => showToast(extractErrorMessage(err), 'error'))}>View</button>
                      <button type="button" className="sm-btn is-primary is-sm" onClick={() => financeService.issueInvoice(iid, {}).then(() => { showToast('Invoice issued.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Issue</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => financeService.shareInvoice(iid, {}).then(() => { showToast('Shared with client.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Share</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => financeService.unshareInvoice(iid).then(() => { showToast('Unshared.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Unshare</button>
                      <button type="button" className="sm-btn is-sm" onClick={() => financeService.cancelInvoice(iid, { reason: 'Cancelled' }).then(() => { showToast('Cancelled.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Cancel</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => financeService.deleteDraftInvoice(iid).then(() => { showToast('Draft deleted.'); loadFinanceData(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}><Trash2 size={12} /></button>
                    </div>
                  </div>
                );
              })}
            </div>
            {selectedInvoice && (
              <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 10, borderRadius: 8, overflowX: 'auto' }}>
                {JSON.stringify(selectedInvoice, null, 2)}
              </pre>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Billing Milestones</h2></div>
            <div className="sm-form-grid">
              <input className="sm-input" placeholder="Quotation ID" value={quotationId} onChange={(e) => setQuotationId(e.target.value)} />
              <button type="button" className="sm-btn" onClick={handleLoadMilestones}>Load</button>
            </div>
            {quotationId.trim() && (
              <form
                className="sm-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  financeService.createMilestone(quotationId.trim(), { title: newMilestone.title.trim(), amount: Number(newMilestone.amount) || 0 })
                    .then(() => { setNewMilestone({ title: '', amount: '' }); showToast('Milestone created.'); handleLoadMilestones(); })
                    .catch((err) => showToast(extractErrorMessage(err), 'error'));
                }}
              >
                <input className="sm-input" placeholder="Milestone title" value={newMilestone.title} onChange={(e) => setNewMilestone((s) => ({ ...s, title: e.target.value }))} />
                <input className="sm-input" type="number" placeholder="Amount" value={newMilestone.amount} onChange={(e) => setNewMilestone((s) => ({ ...s, amount: e.target.value }))} />
                <button type="submit" className="sm-btn is-primary">Add</button>
              </form>
            )}
            <div className="sm-list">
              {milestones.map((m) => (
                <div key={getId(m)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{m.title || 'Milestone'}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => financeService.cancelMilestone(getId(m), {}).then(() => { showToast('Milestone cancelled.'); handleLoadMilestones(); })}>Cancel</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: RECEIPTS & CREDIT NOTES */}
      {activeTab === 'receipts' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Client Receipts ({receipts.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                financeService.recordReceipt({ invoiceId: newReceipt.invoiceId.trim(), amount: Number(newReceipt.amount) || 0, mode: newReceipt.mode })
                  .then(() => { setNewReceipt({ invoiceId: '', amount: '', mode: 'BANK' }); showToast('Receipt recorded.'); loadFinanceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Invoice ID" value={newReceipt.invoiceId} onChange={(e) => setNewReceipt((s) => ({ ...s, invoiceId: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newReceipt.amount} onChange={(e) => setNewReceipt((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Record</button>
            </form>
            <div className="sm-list">
              {receipts.map((r) => (
                <div key={getId(r)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>Receipt {r.receiptNumber || getId(r)}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => financeService.reverseReceipt(getId(r), { reason: 'Reversed' }).then(() => { showToast('Receipt reversed.'); loadFinanceData(); })}>Reverse</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Credit Notes ({creditNotes.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                financeService.issueCreditNote({ invoiceId: newCreditNote.invoiceId.trim(), amount: Number(newCreditNote.amount) || 0, reason: newCreditNote.reason.trim() })
                  .then(() => { setNewCreditNote({ invoiceId: '', amount: '', reason: '' }); showToast('Credit note issued.'); loadFinanceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Invoice ID" value={newCreditNote.invoiceId} onChange={(e) => setNewCreditNote((s) => ({ ...s, invoiceId: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newCreditNote.amount} onChange={(e) => setNewCreditNote((s) => ({ ...s, amount: e.target.value }))} />
              <input className="sm-input" placeholder="Reason" value={newCreditNote.reason} onChange={(e) => setNewCreditNote((s) => ({ ...s, reason: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Issue</button>
            </form>
            <div className="sm-list">
              {creditNotes.map((cn) => (
                <div key={getId(cn)} className="sm-row-card">{cn.creditNoteNumber || cn.reason || getId(cn)}</div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: VENDOR BILLS & PAYMENTS */}
      {activeTab === 'vendors' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Vendor Bills ({vendorBills.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                financeService.createVendorBill({
                  ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
                  vendorName: newBill.vendorName.trim(),
                  amount: Number(newBill.amount) || 0
                })
                  .then(() => { setNewBill({ vendorName: '', amount: '' }); showToast('Vendor bill created.'); loadFinanceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Vendor Name" value={newBill.vendorName} onChange={(e) => setNewBill((s) => ({ ...s, vendorName: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newBill.amount} onChange={(e) => setNewBill((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Create</button>
            </form>
            <div className="sm-list">
              {vendorBills.map((b) => (
                <div key={getId(b)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{b.billNumber || b.vendorName || getId(b)}</span>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => financeService.submitVendorBill(getId(b), {}).then(() => { showToast('Submitted.'); loadFinanceData(); })}>Submit</button>
                      <button type="button" className="sm-btn is-success is-sm" onClick={() => financeService.approveVendorBill(getId(b), {}).then(() => { showToast('Approved.'); loadFinanceData(); })}>Approve</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Vendor Payments ({vendorPayments.length})</h2></div>
            <form
              className="sm-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                financeService.recordVendorPayment({ vendorBillId: newVendorPay.vendorBillId.trim(), amount: Number(newVendorPay.amount) || 0, mode: newVendorPay.mode })
                  .then(() => { setNewVendorPay({ vendorBillId: '', amount: '', mode: 'BANK' }); showToast('Vendor payment recorded.'); loadFinanceData(); })
                  .catch((err) => showToast(extractErrorMessage(err), 'error'));
              }}
            >
              <input className="sm-input" placeholder="Vendor Bill ID" value={newVendorPay.vendorBillId} onChange={(e) => setNewVendorPay((s) => ({ ...s, vendorBillId: e.target.value }))} />
              <input className="sm-input" type="number" placeholder="Amount" value={newVendorPay.amount} onChange={(e) => setNewVendorPay((s) => ({ ...s, amount: e.target.value }))} />
              <button type="submit" className="sm-btn is-primary">Record</button>
            </form>
            <div className="sm-list">
              {vendorPayments.map((p) => (
                <div key={getId(p)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>Payment {p.paymentNumber || getId(p)}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => financeService.reverseVendorPayment(getId(p), { reason: 'Reversed' }).then(() => { showToast('Payment reversed.'); loadFinanceData(); })}>Reverse</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: EXPENSES */}
      {activeTab === 'expenses' && (
        <section className="sm-card">
          <div className="sm-card-head"><h2>Project Expenses ({expenses.length})</h2></div>
          <form
            className="sm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              financeService.createExpense({
                ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
                title: newExpense.title.trim(),
                category: newExpense.category,
                amount: Number(newExpense.amount) || 0
              })
                .then(() => { setNewExpense({ title: '', category: 'SITE', amount: '' }); showToast('Expense created.'); loadFinanceData(); })
                .catch((err) => showToast(extractErrorMessage(err), 'error'));
            }}
          >
            <input className="sm-input" placeholder="Expense title" value={newExpense.title} onChange={(e) => setNewExpense((s) => ({ ...s, title: e.target.value }))} />
            <input className="sm-input" placeholder="Category" value={newExpense.category} onChange={(e) => setNewExpense((s) => ({ ...s, category: e.target.value }))} />
            <input className="sm-input" type="number" placeholder="Amount" value={newExpense.amount} onChange={(e) => setNewExpense((s) => ({ ...s, amount: e.target.value }))} />
            <button type="submit" className="sm-btn is-primary"><Plus size={14} /> Add Expense</button>
          </form>
          <div className="sm-list">
            {expenses.length === 0 ? <div className="sm-empty">No expenses found.</div> : expenses.map((ex) => (
              <div key={getId(ex)} className="sm-row-card">
                <div className="sm-row-top">
                  <span className="sm-row-title">{ex.title || ex.category || 'Expense'}</span>
                  <div className="sm-actions">
                    <span className="sm-badge">{ex.status || 'DRAFT'}</span>
                    <button type="button" className="sm-btn is-success is-sm" onClick={() => financeService.approveExpense(getId(ex), {}).then(() => { showToast('Expense approved.'); loadFinanceData(); })}>Approve</button>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => financeService.voidExpense(getId(ex), { reason: 'Voided' }).then(() => { showToast('Expense voided.'); loadFinanceData(); })}>Void</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default FinancePage;
