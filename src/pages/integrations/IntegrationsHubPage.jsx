import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  ShieldCheck,
  Plug,
  Smartphone,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  Trash2,
  Send
} from 'lucide-react';
import { platformBillingService } from '../../services/platformBillingService';
import { integrationsService } from '../../services/integrationsService';
import { mobileService } from '../../services/mobileService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function IntegrationsHubPage() {
  const [activeTab, setActiveTab] = useState('integrations');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Integrations (OAuth / ICS / Mail)
  const [myIntegrations, setMyIntegrations] = useState(null);
  const [calendarFeeds, setCalendarFeeds] = useState([]);
  const [mailLogs, setMailLogs] = useState([]);
  const [intHealth, setIntHealth] = useState(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [accountTestEmail, setAccountTestEmail] = useState('');

  // Platform Billing (Razorpay) & Admin Gateway
  const [onlineConfig, setOnlineConfig] = useState(null);
  const [invoiceIdInput, setInvoiceIdInput] = useState('');
  const [orderStatusId, setOrderStatusId] = useState('');
  const [billingOutput, setBillingOutput] = useState(null);
  const [gwHealth, setGwHealth] = useState(null);
  const [gwOrders, setGwOrders] = useState([]);
  const [gwEvents, setGwEvents] = useState([]);
  const [gwReview, setGwReview] = useState([]);
  const [gwRefunds, setGwRefunds] = useState([]);
  const [gwAudits, setGwAudits] = useState([]);

  // Mobile
  const [mobileCfg, setMobileCfg] = useState(null);
  const [mobileBadges, setMobileBadges] = useState(null);
  const [mobilePrefs, setMobilePrefs] = useState('{}');
  const [mobileDevices, setMobileDevices] = useState([]);
  const [mobileAdminCfgs, setMobileAdminCfgs] = useState([]);
  const [mobileAdminHealth, setMobileAdminHealth] = useState(null);

  const showToast = useCallback((text, type = 'success') => {
    setNotice({ text, type });
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mi, cf, ml, ih, oc, mCfg, mBdg, mPrf, mDev] = await Promise.all([
        integrationsService.getMyIntegrations().catch(() => null),
        integrationsService.getMyCalendarFeeds().catch(() => []),
        integrationsService.getMailLog().catch(() => []),
        integrationsService.getAdminHealth().catch(() => null),
        platformBillingService.getOnlineConfig().catch(() => null),
        mobileService.getConfig().catch(() => null),
        mobileService.getBadges().catch(() => null),
        mobileService.getPreferences().catch(() => null),
        mobileService.getDevices().catch(() => [])
      ]);
      setMyIntegrations(mi);
      setCalendarFeeds(cf);
      setMailLogs(ml);
      setIntHealth(ih);
      setOnlineConfig(oc);
      setMobileCfg(mCfg);
      setMobileBadges(mBdg);
      setMobilePrefs(JSON.stringify(mPrf || {}, null, 2));
      setMobileDevices(mDev);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAdminGateway = useCallback(async () => {
    try {
      const [h, o, e, r, rf, a, mc, mh] = await Promise.all([
        platformBillingService.getGatewayHealth().catch(() => null),
        platformBillingService.getGatewayOrders().catch(() => []),
        platformBillingService.getGatewayEvents().catch(() => []),
        platformBillingService.getGatewayReviewQueue().catch(() => []),
        platformBillingService.getGatewayRefunds().catch(() => []),
        platformBillingService.getGatewayAudits().catch(() => []),
        mobileService.getAdminConfigs().catch(() => []),
        mobileService.getAdminHealth().catch(() => null)
      ]);
      setGwHealth(h);
      setGwOrders(o);
      setGwEvents(e);
      setGwReview(r);
      setGwRefunds(rf);
      setGwAudits(a);
      setMobileAdminCfgs(mc);
      setMobileAdminHealth(mh);
    } catch {
      // handled per-call
    }
  }, []);

  useEffect(() => {
    loadAll();
    loadAdminGateway();
  }, [loadAll, loadAdminGateway]);

  const accounts = myIntegrations?.accounts || myIntegrations?.connected || [];

  return (
    <div className="sm-page">
      <header className="sm-header">
        <div className="sm-title-group">
          <h1>Integrations, Gateway &amp; Mobile</h1>
          <p>OAuth accounts, ICS calendar feeds, Razorpay online billing, Admin Gateway &amp; Mobile sync.</p>
        </div>
        <div className="sm-header-actions">
          <button type="button" className="sm-btn" onClick={() => { loadAll(); loadAdminGateway(); }} disabled={loading}>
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

      <nav className="sm-tabs">
        {[
          { key: 'integrations', label: 'OAuth, Calendar & Mail', icon: Plug },
          { key: 'razorpay', label: 'Platform Billing (Razorpay)', icon: CreditCard },
          { key: 'gateway', label: 'Admin Gateway', icon: ShieldCheck },
          { key: 'mobile', label: 'Mobile & Devices', icon: Smartphone }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} type="button" className={`sm-tab ${activeTab === t.key ? 'is-active' : ''}`} onClick={() => setActiveTab(t.key)}>
              <Icon size={14} /> <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: INTEGRATIONS */}
      {activeTab === 'integrations' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head">
              <h2>Connected Accounts</h2>
              <div className="sm-actions">
                <button
                  type="button"
                  className="sm-btn is-primary is-sm"
                  onClick={() => integrationsService.connectProvider('google', {}).then((res) => { if (res?.authUrl || res?.url) window.open(res.authUrl || res.url, '_blank'); showToast('Google OAuth started.'); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
                >
                  Connect Google
                </button>
                <button
                  type="button"
                  className="sm-btn is-sm"
                  onClick={() => integrationsService.connectProvider('microsoft', {}).then((res) => { if (res?.authUrl || res?.url) window.open(res.authUrl || res.url, '_blank'); showToast('Microsoft OAuth started.'); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
                >
                  Connect Microsoft
                </button>
              </div>
            </div>
            <div className="sm-list">
              {accounts.length === 0 ? <div className="sm-empty">No OAuth accounts connected yet.</div> : accounts.map((acc) => {
                const aid = getId(acc);
                return (
                  <div key={aid} className="sm-row-card">
                    <div className="sm-row-top">
                      <span className="sm-row-title">{acc.provider || 'Account'} — {acc.email || aid}</span>
                      <div className="sm-actions">
                        <button type="button" className="sm-btn is-sm" onClick={() => setSelectedAccountId(aid)}>Select</button>
                        <button type="button" className="sm-btn is-danger is-sm" onClick={() => integrationsService.disconnectAccount(aid).then(() => { showToast('Disconnected.'); loadAll(); })}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {selectedAccountId && (
              <div className="sm-form-grid">
                <input className="sm-input" placeholder="Test recipient email" value={accountTestEmail} onChange={(e) => setAccountTestEmail(e.target.value)} />
                <button
                  type="button"
                  className="sm-btn is-primary"
                  onClick={() => integrationsService.sendTestMail(selectedAccountId, { to: accountTestEmail.trim() }).then(() => showToast('Test mail sent.')).catch((err) => showToast(extractErrorMessage(err), 'error'))}
                >
                  <Send size={13} /> Send Test Mail
                </button>
              </div>
            )}
            {intHealth && (
              <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>
                {JSON.stringify(intHealth, null, 2)}
              </pre>
            )}
          </section>

          <section className="sm-card">
            <div className="sm-card-head">
              <h2>ICS Calendar Feeds ({calendarFeeds.length})</h2>
              <button
                type="button"
                className="sm-btn is-primary is-sm"
                onClick={() => integrationsService.createCalendarFeed({ label: 'Studio Feed' }).then(() => { showToast('Calendar feed token created.'); loadAll(); }).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                Create Token
              </button>
            </div>
            <div className="sm-list">
              {calendarFeeds.length === 0 ? <div className="sm-empty">No calendar feed tokens created yet.</div> : calendarFeeds.map((f) => (
                <div key={getId(f)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{f.label || f.token || getId(f)}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => integrationsService.revokeCalendarFeed(getId(f)).then(() => { showToast('Feed revoked.'); loadAll(); })}>Revoke</button>
                  </div>
                </div>
              ))}
            </div>
            <h3 style={{ fontSize: 13, margin: '10px 0 0' }}>Outbound Mail Log ({mailLogs.length})</h3>
            {mailLogs.slice(0, 6).map((m, i) => (
              <div key={getId(m) || i} className="sm-row-meta">{m.to || m.recipient} — {m.subject || m.status}</div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 2: RAZORPAY BILLING */}
      {activeTab === 'razorpay' && (
        <section className="sm-card">
          <div className="sm-card-head"><h2>Platform Billing (Razorpay)</h2></div>
          <div className="sm-row-card">
            <strong>Online Payment Config:</strong>
            <pre style={{ fontSize: 11, margin: '4px 0 0', overflowX: 'auto' }}>{JSON.stringify(onlineConfig || {}, null, 2)}</pre>
          </div>
          <div className="sm-form-grid">
            <input className="sm-input" placeholder="Invoice ID" value={invoiceIdInput} onChange={(e) => setInvoiceIdInput(e.target.value)} />
            <button type="button" className="sm-btn is-primary" onClick={() => platformBillingService.createInvoiceOnlineOrder(invoiceIdInput.trim()).then(setBillingOutput).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Pay Invoice Online</button>
            <button type="button" className="sm-btn" onClick={() => platformBillingService.getCheckoutQuote({}).then(setBillingOutput).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Get Quote</button>
            <button type="button" className="sm-btn" onClick={() => platformBillingService.cancelCurrentCheckout().then(() => showToast('Checkout draft cancelled.')).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Cancel Draft</button>
          </div>
          <div className="sm-form-grid">
            <input className="sm-input" placeholder="Order ID" value={orderStatusId} onChange={(e) => setOrderStatusId(e.target.value)} />
            <button type="button" className="sm-btn" onClick={() => platformBillingService.getOnlineOrderStatus(orderStatusId.trim()).then(setBillingOutput).catch((err) => showToast(extractErrorMessage(err), 'error'))}>Check Order Status</button>
          </div>
          {billingOutput && (
            <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>
              {JSON.stringify(billingOutput, null, 2)}
            </pre>
          )}
        </section>
      )}

      {/* TAB 3: ADMIN GATEWAY */}
      {activeTab === 'gateway' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Gateway Health &amp; Orders ({gwOrders.length})</h2></div>
            <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>{JSON.stringify(gwHealth || {}, null, 2)}</pre>
            <div className="sm-list">
              {gwOrders.slice(0, 10).map((o) => (
                <div key={getId(o)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{o.orderNumber || getId(o)}</span>
                    <button type="button" className="sm-btn is-sm" onClick={() => platformBillingService.syncGatewayOrder(getId(o)).then(() => { showToast('Order synced.'); loadAdminGateway(); })}>Sync</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Events ({gwEvents.length}), Review ({gwReview.length}), Refunds ({gwRefunds.length}), Audits ({gwAudits.length})</h2></div>
            <div className="sm-list">
              {gwEvents.slice(0, 6).map((ev) => (
                <div key={getId(ev)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{ev.type || ev.event || getId(ev)}</span>
                    <button type="button" className="sm-btn is-sm" onClick={() => platformBillingService.retryGatewayEvent(getId(ev)).then(() => { showToast('Event retried.'); loadAdminGateway(); })}>Retry</button>
                  </div>
                </div>
              ))}
              {gwReview.slice(0, 6).map((rv) => (
                <div key={getId(rv)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>Review: {getId(rv)}</span>
                    <div className="sm-actions">
                      <button type="button" className="sm-btn is-sm" onClick={() => platformBillingService.retryReviewOrder(getId(rv)).then(() => loadAdminGateway())}>Retry</button>
                      <button type="button" className="sm-btn is-danger is-sm" onClick={() => platformBillingService.dismissReviewOrder(getId(rv), {}).then(() => loadAdminGateway())}>Dismiss</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: MOBILE */}
      {activeTab === 'mobile' && (
        <div className="sm-split">
          <section className="sm-card">
            <div className="sm-card-head"><h2>Mobile Devices ({mobileDevices.length}) &amp; Preferences</h2></div>
            <div className="sm-row-card">
              <strong>Live Badges:</strong> {JSON.stringify(mobileBadges || {})}
            </div>
            <div className="sm-row-card">
              <strong>Config:</strong> {JSON.stringify(mobileCfg || {})}
            </div>
            <textarea className="sm-textarea" value={mobilePrefs} onChange={(e) => setMobilePrefs(e.target.value)} />
            <div className="sm-actions">
              <button
                type="button"
                className="sm-btn is-primary"
                onClick={() => {
                  try {
                    mobileService.updatePreferences(JSON.parse(mobilePrefs))
                      .then(() => showToast('Mobile preferences saved.'))
                      .catch((err) => showToast(extractErrorMessage(err), 'error'));
                  } catch {
                    showToast('Invalid JSON.', 'error');
                  }
                }}
              >
                Save Preferences
              </button>
              <button
                type="button"
                className="sm-btn"
                onClick={() => mobileService.sendTestPush({}).then(() => showToast('Test push queued.')).catch((err) => showToast(extractErrorMessage(err), 'error'))}
              >
                Test Push
              </button>
            </div>
            <div className="sm-list">
              {mobileDevices.map((d) => (
                <div key={getId(d)} className="sm-row-card">
                  <div className="sm-row-top">
                    <span>{d.platform || d.name || getId(d)}</span>
                    <button type="button" className="sm-btn is-danger is-sm" onClick={() => mobileService.signOutDevice(getId(d)).then(() => { showToast('Device signed out.'); loadAll(); })}>Sign Out</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sm-card">
            <div className="sm-card-head"><h2>Admin Mobile Health &amp; Configs ({mobileAdminCfgs.length})</h2></div>
            <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto' }}>
              {JSON.stringify({ health: mobileAdminHealth, configs: mobileAdminCfgs }, null, 2)}
            </pre>
          </section>
        </div>
      )}
    </div>
  );
}

export default IntegrationsHubPage;
