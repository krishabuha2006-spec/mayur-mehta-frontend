import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  UserCheck,
  UserX,
  Unlock,
  Eye,
  Building2,
  Mail,
  Phone,
  ShieldAlert,
  Users,
  ShieldCheck,
  Ban
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Avatar } from '../../components/common/Avatar/Avatar';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatDate } from '../../utils/formatDate';
import './SuperAdminPage.css';

export function SuperAdminClientAccounts({ showToast }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [disableModalAccount, setDisableModalAccount] = useState(null);
  const [disableReason, setDisableReason] = useState('');
  const [actionId, setActionId] = useState('');

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      const res = await adminService.getClientAccounts(params);
      setAccounts(Array.isArray(res?.accounts) ? res.accounts : []);
    } catch (err) {
      showToast?.(extractErrorMessage(err, 'Failed to load client accounts'), 'error');
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const stats = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let totalLinks = 0;
    accounts.forEach((acc) => {
      const isDisabled = acc.status === 'DISABLED' || acc.isDisabled;
      if (isDisabled) disabled++;
      else active++;
      totalLinks += acc.linksCount ?? acc.connectedFirmsCount ?? (Array.isArray(acc.links) ? acc.links.length : 0);
    });
    return { total: accounts.length, active, disabled, totalLinks };
  }, [accounts]);

  const handleInspect = async (acc) => {
    const id = acc._id || acc.id;
    setSelectedAccount(acc);
    setDetailModalOpen(true);
    setDetailLoading(true);
    try {
      const detail = await adminService.getClientAccount(id);
      if (detail) setSelectedAccount(detail?.account || detail);
    } catch (err) {
      showToast?.(extractErrorMessage(err, 'Could not fetch account details'), 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleEnable = async (acc) => {
    const id = acc._id || acc.id;
    setActionId(id);
    try {
      await adminService.enableClientAccount(id);
      showToast?.(`Client account ${acc.email || acc.name} enabled.`);
      fetchAccounts();
    } catch (err) {
      showToast?.(extractErrorMessage(err, 'Failed to enable account'), 'error');
    } finally {
      setActionId('');
    }
  };

  const handleUnlock = async (acc) => {
    const id = acc._id || acc.id;
    setActionId(id);
    try {
      await adminService.unlockClientAccount(id);
      showToast?.(`Lockout cleared for ${acc.email || acc.name}.`);
      fetchAccounts();
    } catch (err) {
      showToast?.(extractErrorMessage(err, 'Failed to unlock account'), 'error');
    } finally {
      setActionId('');
    }
  };

  const handleDisableSubmit = async (e) => {
    e.preventDefault();
    if (!disableModalAccount) return;
    const id = disableModalAccount._id || disableModalAccount.id;
    setActionId(id);
    try {
      await adminService.disableClientAccount(id, disableReason.trim() || 'Disabled by Super Admin');
      showToast?.(`Client account ${disableModalAccount.email || disableModalAccount.name} disabled.`);
      setDisableModalAccount(null);
      setDisableReason('');
      fetchAccounts();
    } catch (err) {
      showToast?.(extractErrorMessage(err, 'Failed to disable account'), 'error');
    } finally {
      setActionId('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '100%', minWidth: 0 }}>
      {/* KPI Summary Cards — Exact Studio Frosted Glass Match */}
      <div className="admin-metrics-grid">
        <div className="admin-kpi-card">
          <div className="kpi-icon-wrap bg-taupe">
            <Users size={20} />
          </div>
          <div className="kpi-info">
            <span className="kpi-label">Total Clients</span>
            <span className="kpi-value">{stats.total}</span>
            <span className="kpi-subtext">Portal user accounts</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="kpi-icon-wrap bg-green">
            <ShieldCheck size={20} />
          </div>
          <div className="kpi-info">
            <span className="kpi-label">Active Clients</span>
            <span className="kpi-value">{stats.active}</span>
            <span className="kpi-subtext">Currently enabled</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="kpi-icon-wrap bg-copper">
            <Ban size={20} />
          </div>
          <div className="kpi-info">
            <span className="kpi-label">Disabled</span>
            <span className="kpi-value">{stats.disabled}</span>
            <span className="kpi-subtext">Access revoked</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="kpi-icon-wrap bg-blue">
            <Building2 size={20} />
          </div>
          <div className="kpi-info">
            <span className="kpi-label">Connected Studios</span>
            <span className="kpi-value">{stats.totalLinks}</span>
            <span className="kpi-subtext">Active firm links</span>
          </div>
        </div>
      </div>

      {/* Toolbar — Search Icon Cleanly Inside Input */}
      <div className="admin-toolbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div className="admin-search-wrap" style={{ minWidth: '240px', maxWidth: '460px' }}>
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="admin-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name, email, or phone..."
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="status-pill-group">
            {[
              { key: 'ALL', label: 'All' },
              { key: 'ACTIVE', label: 'Active' },
              { key: 'DISABLED', label: 'Disabled' },
              { key: 'LOCKED', label: 'Locked' }
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={`filter-pill ${statusFilter === item.key ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={fetchAccounts} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Data Table — Exact Studio Frosted Glass Table */}
      <div className="admin-table-card" style={{ overflowX: 'auto' }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Client Account</th>
              <th>Contact</th>
              <th>Status</th>
              <th>Connected Studios</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#7B6F62' }}>
                  Loading external client portal accounts...
                </td>
              </tr>
            ) : accounts.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#7B6F62' }}>
                  No client portal accounts found.
                </td>
              </tr>
            ) : (
              accounts.map((acc) => {
                const id = acc._id || acc.id;
                const displayName = acc.name || acc.fullName || 'Client User';
                const isDisabled = acc.status === 'DISABLED' || acc.isDisabled;
                const isLocked = acc.isLocked || acc.status === 'LOCKED';
                const busy = actionId === id;
                const linkCount = acc.linksCount ?? acc.connectedFirmsCount ?? (Array.isArray(acc.links) ? acc.links.length : 0);

                return (
                  <tr key={id}>
                    <td>
                      <div className="tenant-name-cell">
                        <Avatar name={displayName} size="sm" />
                        <div>
                          <span className="tenant-firm-name">{displayName}</span>
                          <span className="tenant-sub-label">{acc.email}</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: '#4A4036', fontVariantNumeric: 'tabular-nums' }}>
                      {acc.phone || '—'}
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}>
                        <Badge variant={isDisabled ? 'danger' : 'success'}>
                          {isDisabled ? 'Disabled' : 'Active'}
                        </Badge>
                        {isLocked && <Badge variant="warning">Locked</Badge>}
                      </div>
                    </td>
                    <td style={{ color: '#4A4036' }}>
                      {linkCount} {linkCount === 1 ? 'firm' : 'firms'}
                    </td>
                    <td style={{ color: '#6B5F53', whiteSpace: 'nowrap' }}>
                      {acc.createdAt ? formatDate(acc.createdAt) : '—'}
                    </td>
                    <td>
                      <div className="admin-actions-cell">
                        <button
                          type="button"
                          className="action-icon-btn"
                          title="View Details"
                          aria-label="View Details"
                          onClick={() => handleInspect(acc)}
                        >
                          <Eye size={15} />
                        </button>
                        {isLocked && (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title="Unlock Account"
                            aria-label="Unlock Account"
                            onClick={() => handleUnlock(acc)}
                            disabled={busy}
                          >
                            <Unlock size={15} />
                          </button>
                        )}
                        {isDisabled ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title="Enable Account"
                            aria-label="Enable Account"
                            onClick={() => handleEnable(acc)}
                            disabled={busy}
                            style={{ color: '#1E6B37' }}
                          >
                            <UserCheck size={15} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title="Disable Account"
                            aria-label="Disable Account"
                            onClick={() => setDisableModalAccount(acc)}
                            disabled={busy}
                            style={{ color: '#9E3428' }}
                          >
                            <UserX size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Inspect Account Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={`Client Account: ${selectedAccount?.name || selectedAccount?.email || ''}`}
        size="md"
      >
        {detailLoading ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#7B6F62' }}>Loading details...</div>
        ) : selectedAccount ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Mail size={15} color="#7B6F62" />
              <span>{selectedAccount.email || '—'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Phone size={15} color="#7B6F62" />
              <span>{selectedAccount.phone || '—'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={15} color="#7B6F62" />
              <span>
                Connected Firms:{' '}
                {Array.isArray(selectedAccount.links) && selectedAccount.links.length > 0
                  ? selectedAccount.links.map((l) => l.companyName || l.company?.name || l.clientName).filter(Boolean).join(', ')
                  : (selectedAccount.linksCount ?? 0)}
              </span>
            </div>
            {selectedAccount.disabledReason && (
              <div style={{ padding: '10px', borderRadius: '8px', background: '#FEF2F2', color: '#991B1B', display: 'flex', gap: '8px' }}>
                <ShieldAlert size={16} />
                <span>Disabled Reason: {selectedAccount.disabledReason}</span>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Disable Confirmation Modal */}
      <Modal
        isOpen={Boolean(disableModalAccount)}
        onClose={() => setDisableModalAccount(null)}
        title="Disable Client Portal Account"
        size="sm"
      >
        <form onSubmit={handleDisableSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#4A4036' }}>
            This will disable <strong>{disableModalAccount?.email || disableModalAccount?.name}</strong> and revoke active sessions.
          </p>
          <Input
            label="Reason"
            placeholder="Enter reason for disabling account..."
            value={disableReason}
            onChange={(e) => setDisableReason(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <Button type="button" variant="secondary" onClick={() => setDisableModalAccount(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={Boolean(actionId)}>
              Disable Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
