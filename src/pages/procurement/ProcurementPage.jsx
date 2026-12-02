import React, { useState, useEffect } from 'react';
import { ClipboardList, FolderKanban } from 'lucide-react';
import { projectService } from '../../services/projectService';
import { ProcurementWorkbench } from './ProcurementWorkbench';
import './ProcurementWorkbench.css';

export function ProcurementPage() {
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

  return (
    <div className="rfq-page">
      <div className="rfq-page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <ClipboardList size={18} color="#7B6F62" />
            <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#7B6F62' }}>
              Vendor Tendering &amp; BOQ Bidding
            </span>
          </div>
          <h1 className="rfq-page-title">Procurement &amp; RFQs</h1>
          <p className="rfq-page-sub">
            Draft tender packages, manage BOQ items via line-entry or CSV import, invite ACVC vendors, and control sealed bidding gates.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '10px', padding: '6px 12px' }}>
          <FolderKanban size={15} color="#7B6F62" />
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#6B5F53' }}>Project Filter:</span>
          <select
            className="rfq-select"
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

      <ProcurementWorkbench
        projectId={selectedProjectId || null}
        projectsList={projects}
      />
    </div>
  );
}

export default ProcurementPage;
