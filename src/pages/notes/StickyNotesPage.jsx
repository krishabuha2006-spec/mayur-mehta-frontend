import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  StickyNote,
  Plus,
  Pin,
  Trash2,
  Edit2,
  Search,
  User,
  FolderKanban
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { projectService } from '../../services/projectService';
import { Button } from '../../components/common/Button/Button';
import { Modal } from '../../components/common/Modal/Modal';
import { Input } from '../../components/common/Input/Input';
import { Select } from '../../components/common/Select/Select';
import { ROUTES } from '../../constants/routes';
import './StickyNotesPage.css';

const NOTE_COLORS = [
  { id: 'ivory', bg: '#FFFDF7', label: 'Warm Ivory' },
  { id: 'sand', bg: '#FDF4E3', label: 'Architectural Sand' },
  { id: 'sage', bg: '#EFF5F0', label: 'Studio Sage' },
  { id: 'sky', bg: '#EEF4FA', label: 'Blueprint Blue' },
  { id: 'blush', bg: '#FCF0EE', label: 'Terracotta Tint' }
];

export function StickyNotesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const storageKey = `mm_sticky_notes_${user?.id || user?._id || 'studio'}`;

  const [scopeTab, setScopeTab] = useState('personal'); // 'personal' | 'project'
  const [notes, setNotes] = useState(() => {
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
    const reload = () => {
      try {
        const saved = localStorage.getItem(storageKey);
        setNotes(saved ? JSON.parse(saved) : []);
      } catch {
        setNotes([]);
      }
    };
    reload();
    window.addEventListener('mm_sticky_notes_updated', reload);
    return () => window.removeEventListener('mm_sticky_notes_updated', reload);
  }, [storageKey]);
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [form, setForm] = useState({
    title: '',
    content: '',
    scope: 'personal',
    projectId: '',
    color: NOTE_COLORS[1].bg,
    pinned: false
  });

  useEffect(() => {
    projectService
      .getProjects({ limit: 100 })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        setProjects(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(notes));
    } catch {}
  }, [notes, storageKey]);

  const projectMap = useMemo(() => {
    const map = {};
    projects.forEach((p) => {
      map[p._id || p.id] = p;
    });
    return map;
  }, [projects]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => n.scope === scopeTab)
      .filter((n) => (scopeTab === 'project' && selectedProjectId !== 'ALL' ? n.projectId === selectedProjectId : true))
      .filter((n) => {
        if (!q) return true;
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });
  }, [notes, scopeTab, selectedProjectId, searchQuery]);

  const openCreateModal = () => {
    setEditingNote(null);
    setForm({
      title: '',
      content: '',
      scope: scopeTab,
      projectId: scopeTab === 'project' && selectedProjectId !== 'ALL' ? selectedProjectId : (projects[0]?._id || projects[0]?.id || ''),
      color: NOTE_COLORS[1].bg,
      pinned: false
    });
    setModalOpen(true);
  };

  const openEditModal = (note) => {
    setEditingNote(note);
    setForm({
      title: note.title || '',
      content: note.content || '',
      scope: note.scope || 'personal',
      projectId: note.projectId || '',
      color: note.color || NOTE_COLORS[1].bg,
      pinned: Boolean(note.pinned)
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.title.trim() && !form.content.trim()) return;

    const now = new Date().toISOString();
    if (editingNote) {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === editingNote.id
            ? {
                ...n,
                title: form.title.trim() || 'Untitled Note',
                content: form.content.trim(),
                scope: form.scope,
                projectId: form.scope === 'project' ? form.projectId : '',
                color: form.color,
                pinned: form.pinned,
                updatedAt: now
              }
            : n
        )
      );
    } else {
      const newNote = {
        id: `sn-${Date.now()}`,
        title: form.title.trim() || 'Untitled Note',
        content: form.content.trim(),
        scope: form.scope,
        projectId: form.scope === 'project' ? form.projectId : '',
        color: form.color,
        pinned: form.pinned,
        createdAt: now,
        updatedAt: now
      };
      setNotes((prev) => [newNote, ...prev]);
    }
    setScopeTab(form.scope);
    setModalOpen(false);
  };

  const togglePin = (id) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)));
  };

  const deleteNote = (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <div className="sn-page">
      <div className="sn-header">
        <div className="sn-title-wrap">
          <h1>Sticky Notes</h1>
          <p>Capture quick personal reminders and project-specific site or drawing notes.</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={openCreateModal}>
          New Sticky Note
        </Button>
      </div>

      <div className="sn-toolbar">
        <div className="sn-tabs">
          <button
            type="button"
            className={`sn-tab ${scopeTab === 'personal' ? 'is-active' : ''}`}
            onClick={() => setScopeTab('personal')}
          >
            <User size={14} /> Personal ({notes.filter((n) => n.scope === 'personal').length})
          </button>
          <button
            type="button"
            className={`sn-tab ${scopeTab === 'project' ? 'is-active' : ''}`}
            onClick={() => setScopeTab('project')}
          >
            <FolderKanban size={14} /> Project ({notes.filter((n) => n.scope === 'project').length})
          </button>
        </div>

        <div className="sn-filters">
          {scopeTab === 'project' && (
            <div style={{ minWidth: '200px' }}>
              <Select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Projects' },
                  ...projects.map((p) => ({ value: p._id || p.id, label: p.name }))
                ]}
              />
            </div>
          )}
          <div className="sn-search">
            <Search size={14} color="#7B6F62" />
            <input
              type="text"
              className="sn-search-input"
              placeholder="Search notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="sn-empty">
          <StickyNote size={28} color="#B89A74" style={{ marginBottom: '8px' }} />
          <div>No {scopeTab} sticky notes yet. Click &ldquo;New Sticky Note&rdquo; to add one.</div>
        </div>
      ) : (
        <div className="sn-grid">
          {filteredNotes.map((note) => {
            const proj = note.projectId ? projectMap[note.projectId] : null;
            return (
              <div key={note.id} className="sn-card" style={{ background: note.color || '#FFFDF7' }}>
                <div className="sn-card-head">
                  <h3 className="sn-card-title">{note.title}</h3>
                  <div className="sn-card-actions">
                    <button
                      type="button"
                      className={`sn-icon-btn ${note.pinned ? 'is-pinned' : ''}`}
                      title={note.pinned ? 'Unpin' : 'Pin'}
                      onClick={() => togglePin(note.id)}
                    >
                      <Pin size={13} />
                    </button>
                    <button
                      type="button"
                      className="sn-icon-btn"
                      title="Edit"
                      onClick={() => openEditModal(note)}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="sn-icon-btn"
                      title="Delete"
                      onClick={() => deleteNote(note.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <p className="sn-card-body">{note.content || '—'}</p>
                <div className="sn-card-foot">
                  {proj ? (
                    <span
                      className="sn-project-pill"
                      onClick={() => navigate(`${ROUTES.PROJECTS}/${proj._id || proj.id}`)}
                    >
                      {proj.name}
                    </span>
                  ) : (
                    <span>Personal</span>
                  )}
                  <span>{new Date(note.updatedAt || note.createdAt).toLocaleDateString('en-IN')}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNote ? 'Edit Sticky Note' : 'New Sticky Note'}
        size="md"
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className={`sn-tab ${form.scope === 'personal' ? 'is-active' : ''}`}
              style={{ border: '1px solid #E8E3DB' }}
              onClick={() => setForm((f) => ({ ...f, scope: 'personal' }))}
            >
              Personal
            </button>
            <button
              type="button"
              className={`sn-tab ${form.scope === 'project' ? 'is-active' : ''}`}
              style={{ border: '1px solid #E8E3DB' }}
              onClick={() => setForm((f) => ({ ...f, scope: 'project' }))}
            >
              Project
            </button>
          </div>

          {form.scope === 'project' && (
            <Select
              label="Select Project"
              value={form.projectId}
              onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
              placeholder="Choose a project..."
              options={projects.map((p) => ({ value: p._id || p.id, label: p.name }))}
              required
            />
          )}

          <Input
            label="Title"
            placeholder="Enter note title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>
              Note Content
            </label>
            <textarea
              rows={4}
              placeholder="Write your note..."
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              style={{
                width: '100%',
                border: '1px solid #E8E3DB',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '13.5px',
                color: '#1E1A17',
                background: '#FAF8F5',
                resize: 'vertical'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#5A524A', marginBottom: '4px' }}>
              Card Color
            </label>
            <div className="sn-color-row">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  className={`sn-color-dot ${form.color === c.bg ? 'is-selected' : ''}`}
                  style={{ background: c.bg }}
                  onClick={() => setForm((f) => ({ ...f, color: c.bg }))}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingNote ? 'Save Note' : 'Create Note'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
export default StickyNotesPage;
