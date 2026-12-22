import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Plus,
  Trash2,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  FileCheck2,
  CheckSquare,
  StickyNote,
  BookUser
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { projectService } from '../../services/projectService';
import { Button } from '../../components/common/Button/Button';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { ROUTES } from '../../constants/routes';
import './ShortcutsPage.css';

const STUDIO_SHORTCUTS = [
  { label: 'Main Dashboard', desc: 'Studio overview & KPIs', route: ROUTES.DASHBOARD, icon: LayoutDashboard },
  { label: 'Projects List', desc: 'All active commissions', route: `${ROUTES.PROJECTS}?view=list`, icon: FolderKanban },
  { label: 'Pending Approvals', desc: 'Review & approve drawings', route: `${ROUTES.APPROVALS}?tab=pending`, icon: FileCheck2 },
  { label: 'User Tasks', desc: 'Tasks assigned to you', route: `${ROUTES.TASKS}?tab=my`, icon: CheckSquare },
  { label: 'Sticky Notes', desc: 'Personal & project notes', route: ROUTES.STICKY_NOTES, icon: StickyNote },
  { label: 'ACVC Directory', desc: 'Agencies, contractors, vendors', route: ROUTES.DIRECTORY, icon: BookUser }
];

export function ShortcutsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const storageKey = `mm_custom_shortcuts_${user?.id || user?._id || 'studio'}`;

  const [projects, setProjects] = useState([]);
  const [customShortcuts, setCustomShortcuts] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const loadedKeyRef = React.useRef(storageKey);

  useEffect(() => {
    loadedKeyRef.current = storageKey;
    try {
      const saved = localStorage.getItem(storageKey);
      setCustomShortcuts(saved ? JSON.parse(saved) : []);
    } catch {
      setCustomShortcuts([]);
    }
  }, [storageKey]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ label: '', url: '', note: '' });

  useEffect(() => {
    projectService
      .getProjects({ limit: 12 })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        setProjects(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(customShortcuts));
    } catch {}
  }, [customShortcuts, storageKey]);

  const handleAddCustom = (e) => {
    e.preventDefault();
    if (!form.label.trim() || !form.url.trim()) return;
    setCustomShortcuts((prev) => [
      { id: `sc-${Date.now()}`, label: form.label.trim(), url: form.url.trim(), note: form.note.trim() },
      ...prev
    ]);
    setForm({ label: '', url: '', note: '' });
    setModalOpen(false);
  };

  return (
    <div className="sc-page">
      <div className="sc-header">
        <div>
          <h1>Shortcuts</h1>
          <p>One-click access to active project workspaces, studio modules, and custom bookmarks.</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>
          Add Custom Shortcut
        </Button>
      </div>

      {/* Top: Compact 6-Tile Horizontal Quick Dock */}
      <div className="sc-dock-section">
        <div className="sc-dock-label-row">
          <h2 className="sc-section-title">
            <Bookmark size={14} color="#7B6F62" /> Quick Access Modules
          </h2>
          <span className="sc-section-count">{STUDIO_SHORTCUTS.length} Modules</span>
        </div>
        <div className="sc-dock-grid">
          {STUDIO_SHORTCUTS.map((s, idx) => {
            const IconComp = s.icon;
            return (
              <div
                key={s.label}
                className="sc-dock-tile"
                onClick={() => navigate(s.route)}
                title={s.desc}
              >
                <span className={`sc-dock-icon tone-${idx % 6}`}>
                  <IconComp size={18} />
                </span>
                <span className="sc-dock-title">{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom: Full-Width Project Launch Matrix Table */}
      <div className="sc-table-panel">
        <div className="sc-table-panel-head">
          <h2 className="sc-section-title">
            <FolderKanban size={14} color="#7B6F62" /> Project Workspaces Quick Launch
          </h2>
          <span className="sc-section-count">{Math.min(projects.length, 8)} Active</span>
        </div>
        {projects.length === 0 ? (
          <div className="sc-empty-text">No active projects found.</div>
        ) : (
          <div className="sc-table-scroll">
            <table className="sc-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Code</th>
                  <th>Quick Jump</th>
                  <th style={{ textAlign: 'right' }}>Workspace</th>
                </tr>
              </thead>
              <tbody>
                {projects.slice(0, 8).map((proj) => {
                  const pid = proj._id || proj.id;
                  return (
                    <tr key={pid} style={{ cursor: 'pointer' }} onClick={() => navigate(`${ROUTES.PROJECTS}/${pid}`)}>
                      <td>
                        <div className="sc-proj-identity">
                          <span className="sc-proj-avatar">
                            {(proj.name || 'P').charAt(0)}
                          </span>
                          <span className="sc-card-label">{proj.name}</span>
                        </div>
                      </td>
                      <td>
                        <span className="sc-card-code">
                          {proj.projectCode || proj.code || 'PRJ'}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="sc-quick-pills">
                          {[
                            { id: 'task', label: 'Task' },
                            { id: 'process_dwg', label: 'Process Dwg.' },
                            { id: 'gfc_dwg', label: 'GFC Dwg.' },
                            { id: 'site', label: 'Site' },
                            { id: 'chat', label: 'Chat' }
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              className="sc-pill"
                              onClick={() => navigate(`${ROUTES.PROJECTS}/${pid}?tab=${t.id}`)}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="sc-open-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`${ROUTES.PROJECTS}/${pid}`);
                          }}
                        >
                          Open →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Custom Bookmarks */}
      {customShortcuts.length > 0 && (
        <div className="sc-table-panel">
          <div className="sc-table-panel-head">
            <h2 className="sc-section-title">
              <ExternalLink size={14} color="#7B6F62" /> Custom Links
            </h2>
            <span className="sc-section-count">{customShortcuts.length} Saved</span>
          </div>
          <div className="sc-table-scroll">
            <table className="sc-table">
              <tbody>
                {customShortcuts.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <a
                        href={item.url.startsWith('http') ? item.url : `https://${item.url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="sc-proj-identity"
                        style={{ textDecoration: 'none' }}
                      >
                        <span className="sc-dock-icon tone-1" style={{ width: 32, height: 32, borderRadius: 7 }}>
                          <ExternalLink size={14} />
                        </span>
                        <div>
                          <div className="sc-card-label">{item.label}</div>
                          {item.note && <div className="sc-card-sub">{item.note}</div>}
                        </div>
                      </a>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="sc-pill"
                        onClick={() => setCustomShortcuts((prev) => prev.filter((x) => x.id !== item.id))}
                        title="Remove shortcut"
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Custom Shortcut"
        size="sm"
      >
        <form onSubmit={handleAddCustom} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Input
            label="Shortcut Name"
            placeholder="Enter shortcut label"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            required
          />
          <Input
            label="URL"
            placeholder="Enter route or URL"
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            required
          />
          <Input
            label="Note (optional)"
            placeholder="Quick description"
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Shortcut
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
export default ShortcutsPage;
