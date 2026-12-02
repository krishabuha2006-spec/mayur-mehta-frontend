import React, { useState, useEffect } from 'react';
import { Layers, FolderKanban } from 'lucide-react';
import { projectService } from '../../services/projectService';
import { DrawingsWorkbench } from './DrawingsWorkbench';
import './DrawingsWorkbench.css';

export function DrawingsPage() {
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  useEffect(() => {
    let active = true;
    setProjectsLoading(true);
    projectService
      .getProjects({ limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.data || res?.projects || [];
        setProjects(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProject = projects.find((p) => (p._id || p.id) === selectedProjectId) || null;

  return (
    <div className="dwg-page">
      <div className="dwg-page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Layers size={18} color="#7B6F62" />
            <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#7B6F62' }}>
              Architectural Documentation & Release Control
            </span>
          </div>
          <h1 className="dwg-page-title">Drawings &amp; GFC Register</h1>
          <p className="dwg-page-sub">
            Manage drawing sheets, revision uploads, version comparisons, Good-for-Construction transmittals, and contractor acknowledgements.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '10px', padding: '6px 12px' }}>
            <FolderKanban size={15} color="#7B6F62" />
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#6B5F53' }}>Project Scope:</span>
            <select
              className="dwg-select"
              style={{ border: 'none', padding: '2px 4px', width: 'auto', minWidth: '200px', background: 'transparent', fontWeight: 600 }}
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              <option value="">
                {projectsLoading ? 'Loading projects...' : 'All Accessible Projects'}
              </option>
              {projects.map((p) => (
                <option key={p._id || p.id} value={p._id || p.id}>
                  {p.name || p.code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <DrawingsWorkbench
        projectId={selectedProjectId || null}
        projectName={selectedProject?.name || ''}
        projectsList={projects}
        onSelectProject={(pid) => setSelectedProjectId(pid || '')}
      />
    </div>
  );
}

export default DrawingsPage;
