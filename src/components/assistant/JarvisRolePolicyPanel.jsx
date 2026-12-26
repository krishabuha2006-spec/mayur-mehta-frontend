import React, { useEffect, useState, useCallback } from 'react';
import { ShieldAlert, Save, RotateCcw, CheckCircle2 } from 'lucide-react';
import { jarvisService } from '../../services/jarvisService';
import { extractErrorMessage } from '../../utils/errorHandler';

const ROLES = ['ADMIN', 'MEMBER'];

/**
 * Role-Tool Policy Matrix (PRD Screen S-10 — F-06, FE-60, FE-78).
 * Backed by GET / PUT /api/v1/jarvis/role-policies (OWNER/ADMIN only; OWNER always has full access).
 */
export function JarvisRolePolicyPanel({ isOwnerOrAdmin, onDirtyChange, onSaved }) {
  const [tools, setTools] = useState([]);
  const [policies, setPolicies] = useState({});
  const [initialJson, setInitialJson] = useState('{}');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isDirty = JSON.stringify(policies) !== initialJson;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const loadPolicies = useCallback(async () => {
    if (!isOwnerOrAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [polRes, toolRes] = await Promise.all([
        jarvisService.getRolePolicies(),
        jarvisService.getTools().catch(() => [])
      ]);
      const rawPol = polRes?.policies || polRes?.data?.policies || polRes || {};
      const normalized = {};
      for (const r of ROLES) {
        normalized[r] = { ...(rawPol?.[r] || {}) };
      }
      setTools(Array.isArray(polRes?.tools) ? polRes.tools : (Array.isArray(toolRes) ? toolRes : []));
      setPolicies(normalized);
      setInitialJson(JSON.stringify(normalized));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load role-tool policies.'));
    } finally {
      setLoading(false);
    }
  }, [isOwnerOrAdmin]);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  if (!isOwnerOrAdmin) {
    return (
      <div className="j-preview-card" style={{ marginTop: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#9A3F10', fontSize: 12.5 }}>
          <ShieldAlert size={16} />
          <strong>Not permitted</strong> — only OWNER or ADMIN can view or edit the Role-Tool policy matrix.
        </div>
      </div>
    );
  }

  const toggleCell = (role, toolName) => {
    setNotice('');
    setPolicies((prev) => {
      const roleMap = { ...(prev[role] || {}) };
      const current = roleMap[toolName] !== false;
      roleMap[toolName] = !current;
      return { ...prev, [role]: roleMap };
    });
  };

  const handleSave = async () => {
    if (!window.confirm('Save these Role-Tool permission changes? This action is recorded in the immutable audit chain.')) {
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await jarvisService.saveRolePolicies(policies);
      setInitialJson(JSON.stringify(policies));
      setNotice('Role-tool policies saved and audited.');
      onSaved?.();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save role policies.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    try {
      setPolicies(JSON.parse(initialJson));
      setNotice('');
    } catch {}
  };

  const grouped = tools.reduce((acc, t) => {
    const key = t?.moduleKey || 'core';
    if (!acc[key]) acc[key] = [];
    acc[key].push(t);
    return acc;
  }, {});

  return (
    <div className="j-preview-card" style={{ marginTop: 0 }}>
      <div className="j-preview-head">
        <div>
          <strong style={{ fontSize: 13 }}>Role-Tool Policy Matrix (S-10)</strong>
          <p className="j-preview-summary" style={{ marginTop: 2 }}>
            OWNER always retains full access. Changes are written to the SHA-256 hash-chained audit trail.
          </p>
        </div>
        {isDirty && (
          <span className="j-action-badge" style={{ background: '#FEF4D6', color: '#9A6700' }}>
            Unsaved changes
          </span>
        )}
      </div>

      {loading ? (
        <p className="j-empty-hint">Loading policy grid…</p>
      ) : error ? (
        <div className="j-danger-note">{error}</div>
      ) : tools.length === 0 ? (
        <p className="j-empty-hint">No tools returned by policy endpoint.</p>
      ) : (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 320, overflowY: 'auto' }}>
          {Object.entries(grouped).map(([modKey, list]) => (
            <div key={modKey}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#6366F1', marginBottom: 6 }}>
                {modKey} pack ({list.length})
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border, #e8e3db)', textAlign: 'left' }}>
                      <th style={{ padding: '6px 4px' }}>Tool</th>
                      <th style={{ padding: '6px 4px' }}>Risk</th>
                      {ROLES.map((r) => (
                        <th key={r} style={{ padding: '6px 4px', textAlign: 'center' }}>{r}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((tool) => {
                      const tName = typeof tool === 'string' ? tool : (tool.name || tool.toolName || tool.key);
                      const risk = typeof tool === 'object' ? (tool.risk || 'read') : 'read';
                      return (
                        <tr key={tName} style={{ borderBottom: '1px solid rgba(123,111,98,0.1)' }}>
                          <td style={{ padding: '6px 4px', fontFamily: 'monospace', fontSize: 11.5 }}>{tName}</td>
                          <td style={{ padding: '6px 4px' }}>
                            <span className={`j-action-badge ${/high|critical/i.test(risk) ? 'is-delete' : /medium/i.test(risk) ? '' : 'is-create'}`}>
                              {risk}
                            </span>
                          </td>
                          {ROLES.map((r) => {
                            const allowed = policies?.[r]?.[tName] !== false;
                            return (
                              <td key={r} style={{ padding: '6px 4px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={allowed}
                                  onChange={() => toggleCell(r, tName)}
                                  aria-label={`Allow ${tName} for ${r}`}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', color: '#145E36', fontSize: 12, marginTop: 10 }}>
          <CheckCircle2 size={14} /> <span>{notice}</span>
        </div>
      )}

      <div className="j-preview-actions">
        <button type="button" className="j-btn-ghost" disabled={!isDirty || saving} onClick={handleReset}>
          <RotateCcw size={13} /> Revert
        </button>
        <button type="button" className="j-btn-primary" disabled={!isDirty || saving} onClick={handleSave}>
          <Save size={13} /> {saving ? 'Saving…' : 'Save Policies'}
        </button>
      </div>
    </div>
  );
}

export default JarvisRolePolicyPanel;
