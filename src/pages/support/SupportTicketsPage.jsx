import React, { useState } from 'react';
import { Ticket, Plus, Mail, CheckCircle2, Clock } from 'lucide-react';
import { config } from '../../config/config';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Toast } from '../../components/common/Toast/Toast';

const TICKETS_STORAGE_KEY = 'mm_studio_support_tickets';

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
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.description.trim()) {
      showToast('Subject and description are required.', 'error');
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

    const updated = [newTicket, ...tickets];
    setTickets(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {}

    setForm({ subject: '', category: 'Technical Issue', priority: 'NORMAL', description: '' });
    showToast(`Support ticket ${newTicket.id} logged.`);
  };

  const toggleStatus = (id) => {
    const updated = tickets.map((t) =>
      t.id === id ? { ...t, status: t.status === 'OPEN' ? 'RESOLVED' : 'OPEN' } : t
    );
    setTickets(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {}
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingBottom: '32px' }}>
      {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Ticket size={18} color="#7B6F62" />
            <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#7B6F62' }}>
              Studio Helpdesk &amp; Requests
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#1E1A17', letterSpacing: '-0.02em' }}>
            Support Ticket
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#7B6F62' }}>
            Raise studio support issues, feature requests, or contact {config.supportEmail}.
          </p>
        </div>

        <a
          href={`mailto:${config.supportEmail}?subject=Archezy%20Studio%20Support%20Request`}
          style={{ textDecoration: 'none' }}
        >
          <Button size="sm" variant="secondary" icon={Mail}>
            Email {config.supportEmail}
          </Button>
        </a>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px', alignItems: 'start' }}>
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#FFFEFC',
            border: '1px solid #E5DFD5',
            borderRadius: '14px',
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#1E1A17' }}>Log New Support Ticket</h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>Subject *</label>
            <input
              type="text"
              placeholder="Brief summary of the issue or request..."
              value={form.subject}
              onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
              required
              style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #DCD4C7', fontSize: '13px' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #DCD4C7', fontSize: '13px', background: '#FFFEFC' }}
              >
                <option value="Technical Issue">Technical Issue</option>
                <option value="Access & Permissions">Access &amp; Permissions</option>
                <option value="Billing & Subscription">Billing &amp; Subscription</option>
                <option value="Feature Request">Feature Request</option>
              </select>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #DCD4C7', fontSize: '13px', background: '#FFFEFC' }}
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: '#4A4036' }}>Details *</label>
            <textarea
              rows={4}
              placeholder="Describe steps, project or module affected..."
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              required
              style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #DCD4C7', fontSize: '13px', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="submit" variant="primary" icon={Plus}>
              Submit Ticket
            </Button>
          </div>
        </form>

        <div
          style={{
            background: '#FFFEFC',
            border: '1px solid #E5DFD5',
            borderRadius: '14px',
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#1E1A17' }}>
            Recent Studio Tickets ({tickets.length})
          </h3>
          {tickets.length === 0 ? (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: '#7B6F62', fontSize: '13px' }}>
              No support tickets logged yet. Use the form on the left to submit a request.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  style={{
                    background: '#FAF8F5',
                    border: '1px solid #EAE3D8',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '13.5px', color: '#1E1A17' }}>
                      {t.id} · {t.subject}
                    </span>
                    <Badge variant={t.status === 'RESOLVED' ? 'success' : 'warning'}>{t.status}</Badge>
                  </div>
                  <div style={{ fontSize: '12px', color: '#6B5F53' }}>{t.description}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: '#8A7F73', marginTop: '2px' }}>
                    <span>
                      <Clock size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      {new Date(t.createdAt).toLocaleDateString('en-IN')} · {t.category} ({t.priority})
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleStatus(t.id)}
                      style={{
                        background: 'none',
                        border: '1px solid #DCD4C7',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        color: '#1E1A17',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <CheckCircle2 size={12} /> {t.status === 'OPEN' ? 'Mark Resolved' : 'Reopen'}
                    </button>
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
