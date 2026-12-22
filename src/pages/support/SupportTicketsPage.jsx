import React, { useState, useMemo } from 'react';
import {
  Ticket,
  Plus,
  CheckCircle2,
  Clock,
  Search,
  Trash2,
  RotateCcw,
  Inbox
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { Toast } from '../../components/common/Toast/Toast';
import './SupportTicketsPage.css';

const TICKETS_STORAGE_KEY = 'mm_studio_support_tickets';

const CATEGORY_OPTIONS = [
  { value: 'Technical Issue', label: 'Technical Issue' },
  { value: 'Access & Permissions', label: 'Access & Permissions' },
  { value: 'Billing & Subscription', label: 'Billing & Subscription' },
  { value: 'Feature Request', label: 'Feature Request' }
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' }
];

const PRIORITY_BADGE_MAP = {
  LOW: 'neutral',
  NORMAL: 'info',
  HIGH: 'warning',
  URGENT: 'danger'
};

export function SupportTicketsPage() {
  const { user } = useAuth();
  const storageKey = `${TICKETS_STORAGE_KEY}_${user?.id || user?._id || 'studio'}`;
  const [tickets, setTickets] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setTickets(saved ? JSON.parse(saved) : []);
    } catch {
      setTickets([]);
    }
  }, [storageKey]);

  const [form, setForm] = useState({
    subject: '',
    category: 'Technical Issue',
    priority: 'NORMAL',
    description: ''
  });
  const [errors, setErrors] = useState({ subject: '', description: '' });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const persistTickets = (next) => {
    setTickets(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {
      subject: form.subject.trim() ? '' : 'Please enter a subject for this ticket.',
      description: form.description.trim() ? '' : 'Please provide ticket details.'
    };
    if (nextErrors.subject || nextErrors.description) {
      setErrors(nextErrors);
      showToast('Subject and details are required.', 'error');
      return;
    }

    const newTicket = {
      id: `TKT-${String(Date.now()).slice(-5)}`,
      subject: form.subject.trim(),
      category: form.category,
      priority: form.priority,
      description: form.description.trim(),
      status: 'OPEN',
      createdBy: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Studio User',
      createdAt: new Date().toISOString()
    };

    persistTickets([newTicket, ...tickets]);
    setForm({ subject: '', category: 'Technical Issue', priority: 'NORMAL', description: '' });
    setErrors({ subject: '', description: '' });
    showToast(`Support ticket ${newTicket.id} logged.`);
  };

  const toggleStatus = (id) => {
    const updated = tickets.map((t) =>
      t.id === id ? { ...t, status: t.status === 'OPEN' ? 'RESOLVED' : 'OPEN' } : t
    );
    persistTickets(updated);
  };

  const deleteTicket = (id) => {
    persistTickets(tickets.filter((t) => t.id !== id));
    showToast('Ticket removed from local log.');
  };

  const counts = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'OPEN').length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED').length;
    return { total: tickets.length, open, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (t.id || '').toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  return (
    <div className="support-page">
      {toast && (
        <div className="toast-container">
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}

      {/* Header */}
      <header className="support-header">
        <div>
          <div className="support-eyebrow">
            <Ticket size={15} />
            <span>Studio Helpdesk &amp; Requests</span>
          </div>
          <h1 className="support-title">Support Ticket</h1>
          <p className="support-subtitle">
            Raise studio support issues, access requests, or feature requests.
          </p>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="support-kpi-strip">
        <div className="support-kpi-card">
          <div>
            <div className="support-kpi-label">Total Logged</div>
            <div className="support-kpi-val">{counts.total}</div>
          </div>
          <div className="support-kpi-icon">
            <Inbox size={18} />
          </div>
        </div>
        <div className="support-kpi-card">
          <div>
            <div className="support-kpi-label">Open Tickets</div>
            <div className="support-kpi-val">{counts.open}</div>
          </div>
          <div className="support-kpi-icon is-open">
            <Clock size={18} />
          </div>
        </div>
        <div className="support-kpi-card">
          <div>
            <div className="support-kpi-label">Resolved</div>
            <div className="support-kpi-val">{counts.resolved}</div>
          </div>
          <div className="support-kpi-icon is-resolved">
            <CheckCircle2 size={18} />
          </div>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="support-grid">
        {/* Left: Log Ticket Form */}
        <form onSubmit={handleSubmit} noValidate className="support-card">
          <div className="support-card-header">
            <div>
              <h3 className="support-card-title">Log New Support Ticket</h3>
              <p className="support-card-subtitle">Provide clear details so your request can be tracked easily.</p>
            </div>
          </div>

          <Input
            label="Subject *"
            id="support-subject"
            placeholder="Brief summary of the issue or request..."
            value={form.subject}
            error={errors.subject}
            onChange={(e) => {
              const val = e.target.value;
              setForm((p) => ({ ...p, subject: val }));
              if (errors.subject && val.trim()) setErrors((er) => ({ ...er, subject: '' }));
            }}
          />

          <div className="support-form-row-2">
            <Select
              label="Category"
              id="support-category"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              options={CATEGORY_OPTIONS}
            />
            <Select
              label="Priority"
              id="support-priority"
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
              options={PRIORITY_OPTIONS}
            />
          </div>

          <div className="support-field">
            <label htmlFor="support-details" className="support-field-label">
              Details <span className="required-indicator">*</span>
            </label>
            <textarea
              id="support-details"
              rows={4}
              className={`support-textarea ${errors.description ? 'is-error' : ''}`}
              placeholder="Describe steps, project or module affected..."
              value={form.description}
              onChange={(e) => {
                const val = e.target.value;
                setForm((p) => ({ ...p, description: val }));
                if (errors.description && val.trim()) setErrors((er) => ({ ...er, description: '' }));
              }}
            />
            {errors.description && (
              <span className="support-field-error">{errors.description}</span>
            )}
          </div>

          <div className="support-form-footer">
            <span className="support-local-hint">Tracked in your workspace support log</span>
            <Button type="submit" variant="primary" size="sm" icon={Plus}>
              Submit Ticket
            </Button>
          </div>
        </form>

        {/* Right: Recent Tickets List */}
        <div className="support-card">
          <div className="support-card-header">
            <div>
              <h3 className="support-card-title">Recent Studio Tickets ({filteredTickets.length})</h3>
              <p className="support-card-subtitle">Track status or mark requests as resolved.</p>
            </div>
          </div>

          <div className="support-toolbar">
            <div className="support-filter-pills">
              {[
                { id: 'ALL', label: `All (${counts.total})` },
                { id: 'OPEN', label: `Open (${counts.open})` },
                { id: 'RESOLVED', label: `Resolved (${counts.resolved})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`support-filter-pill ${statusFilter === tab.id ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="support-search-box">
              <Search size={14} className="support-search-icon" />
              <input
                type="text"
                className="support-search-input"
                placeholder="Search tickets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="support-empty-box">
              <div className="support-empty-icon">
                <Ticket size={20} />
              </div>
              <div className="support-empty-title">
                {tickets.length === 0 ? 'No Support Tickets Yet' : 'No Matching Tickets'}
              </div>
              <div className="support-empty-desc">
                {tickets.length === 0
                  ? 'Use the form on the left to log a support issue or feature request.'
                  : 'Try adjusting your status filter or search query.'}
              </div>
            </div>
          ) : (
            <div className="support-tickets-list">
              {filteredTickets.map((t) => (
                <div key={t.id} className="support-ticket-item">
                  <div className="support-ticket-top">
                    <div className="support-ticket-title-row">
                      <span className="card-code-pill">{t.id}</span>
                      <span className="support-ticket-subject">{t.subject}</span>
                    </div>
                    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                      <Badge variant={PRIORITY_BADGE_MAP[t.priority] || 'neutral'}>{t.priority}</Badge>
                      <Badge variant={t.status === 'RESOLVED' ? 'success' : 'warning'}>{t.status}</Badge>
                    </div>
                  </div>

                  <div className="support-ticket-desc">{t.description}</div>

                  <div className="support-ticket-footer">
                    <span className="support-ticket-meta">
                      <Clock size={12} />
                      <span>{new Date(t.createdAt).toLocaleDateString('en-IN')}</span>
                      <span>•</span>
                      <span>{t.category}</span>
                    </span>

                    <div className="support-ticket-actions">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={t.status === 'OPEN' ? CheckCircle2 : RotateCcw}
                        onClick={() => toggleStatus(t.id)}
                      >
                        {t.status === 'OPEN' ? 'Mark Resolved' : 'Reopen'}
                      </Button>
                      <button
                        type="button"
                        className="support-icon-btn"
                        title="Delete ticket"
                        onClick={() => deleteTicket(t.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SupportTicketsPage;
