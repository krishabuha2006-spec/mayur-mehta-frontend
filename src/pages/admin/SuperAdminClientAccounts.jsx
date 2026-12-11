import React, { useState, useEffect, useCallback } from 'react';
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
  ShieldAlert
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatDate } from '../../utils/formatDate';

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          padding: '14px 16px',
          background: '#FFFFFF',
          border: '1px solid #E5DFD5',
          borderRadius: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
          <Search size={16} color="#7B6F62" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name, email, or phone..."
            style={{
              flex: 1,
              border: '1px solid #E5DFD5',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '13px',
              color: '#1E1A17',
              background: '#FAF8F5'
            }}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              border: '1px solid #E5DFD5',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '13px',
              color: '#1E1A17',
              background: '#FFFFFF'
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
            <option value="LOCKED">Locked</option>
          </select>
        </div>
        <Button size="sm" variant="secondary" icon={RefreshCw} onClick={fetchAccounts} disabled={loading}>
          Refresh
        </Button>
      </div>

      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #E5DFD5',
          borderRadius: '12px',
          overflowX: 'auto'
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
          <thead>
            <tr style={{ background: '#FAF8F5', borderBottom: '1px solid #E5DFD5', color: '#7B6F62', fontSize: '11.5px', textTransform: 'uppercase' }}>
              <th style={{ padding: '12px 14px' }}>Client Account</th>
              <th style={{ padding: '12px 14px' }}>Contact</th>
              <th style={{ padding: '12px 14px' }}>Status</th>
              <th style={{ padding: '12px 14px' }}>Connected Studios</th>
              <th style={{ padding: '12px 14px' }}>Created</th>
              <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: '#7B6F62' }}>
                  Loading external client portal accounts...
                </td>
              </tr>
            ) : accounts.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: '#7B6F62' }}>
                  No client portal accounts found.
                </td>
              </tr>
            ) : (
              accounts.map((acc) => {
                const id = acc._id || acc.id;
                const isDisabled = acc.status === 'DISABLED' || acc.isDisabled;
                const isLocked = acc.isLocked || acc.status === 'LOCKED';
                const busy = actionId === id;
                const linkCount = acc.linksCount ?? acc.connectedFirmsCount ?? (Array.isArray(acc.links) ? acc.links.length : 0);

                return (
                  <tr key={id} style={{ borderBottom: '1px solid #F1ECE4' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600, color: '#1E1A17' }}>{acc.name || acc.fullName || 'Client User'}</div>
                      <div style={{ fontSize: '11.5px', color: '#7B6F62' }}>{acc.email}</div>
                    </td>
                    <td style={{ padding: '12px 14px', color: '#4A4036' }}>{acc.phone || '—'}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <Badge variant={isDisabled ? 'danger' : 'success'}>
                          {isDisabled ? 'Disabled' : (acc.status || 'Active')}
                        </Badge>
                        {isLocked && <Badge variant="warning">Locked</Badge>}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>{linkCount} firm(s)</td>
                    <td style={{ padding: '12px 14px', color: '#6B5F53' }}>
                      {acc.createdAt ? formatDate(acc.createdAt) : '—'}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <Button size="sm" variant="secondary" icon={Eye} onClick={() => handleInspect(acc)}>
                          Details
                        </Button>
                        {isLocked && (
                          <Button size="sm" variant="secondary" icon={Unlock} onClick={() => handleUnlock(acc)} disabled={busy}>
                            Unlock
                          </Button>
                        )}
                        {isDisabled ? (
                          <Button size="sm" variant="primary" icon={UserCheck} onClick={() => handleEnable(acc)} disabled={busy}>
                            Enable
                          </Button>
                        ) : (
                          <Button size="sm" variant="danger" icon={UserX} onClick={() => setDisableModalAccount(acc)} disabled={busy}>
                            Disable
                          </Button>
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
            required
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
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

export default SuperAdminClientAccounts;
