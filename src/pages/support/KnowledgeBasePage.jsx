import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Search,
  FolderKanban,
  Layers,
  FileCheck2,
  CheckSquare,
  Users,
  BarChart3,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { Badge } from '../../components/common/Badge/Badge';

const KNOWLEDGE_ARTICLES = [
  {
    id: 'kb-projects',
    category: 'Projects',
    icon: FolderKanban,
    title: 'Project Workspace, Site Visits & Photo Documentation',
    summary: 'Open any project to manage its dedicated 12-tab Dashboard, Tasks, Process Drawings, GFC Releases, AOM/MOM, RFQs, Site Photos, and Client Chat.',
    route: ROUTES.PROJECTS,
    steps: [
      'Go to Projects -> List and open any project workspace.',
      'Use Process Dwg. to upload draft sheets, track studio revisions, and send sheets for approval.',
      'Use GFC Dwg. to issue Good-For-Construction packages, download the active GFC ZIP archive, and record contractor acknowledgements.',
      'Use Site Visit Logs and Site Photos directly inside the project or from Projects -> Visit Logs / Photos.'
    ]
  },
  {
    id: 'kb-drawings',
    category: 'Drawings & GFC',
    icon: ShieldCheck,
    title: 'Architectural Drawing Register, Versions & GFC Release Protocol',
    summary: 'Standard studio protocol for revision numbering (R0, R1, ...), side-by-side version comparison, voiding superseded sheets, and issuing GFC transmittals.',
    route: ROUTES.PROJECTS,
    steps: [
      'Create a drawing sheet inside Process Dwg. with Sheet Code (e.g., A-101), Discipline, Area, Sheet Size, and Scale.',
      'Upload a new version with main PDF/image sheet plus optional CAD/3D source files.',
      'Send approved versions to Client Approval directly from the Versions panel.',
      'Issue GFC from GFC Dwg. to lock transmittal records and distribute active ZIP bundles to site teams.'
    ]
  },
  {
    id: 'kb-approvals',
    category: 'Approvals',
    icon: FileCheck2,
    title: 'Pending Requests & Client Approval Audit Trail',
    summary: 'Review pending client and internal sign-offs, send manual reminders, withdraw/revise open requests, or record decisions on behalf of clients.',
    route: ROUTES.APPROVALS,
    steps: [
      'Navigate to Pending Request -> Approval or Revision.',
      'Use Inspect & Timeline on any card to review line items, add staff notes, reopen items, or inspect the chronological audit log.',
      'Send manual reminders to pending approvers or record authorized on-behalf client sign-off.'
    ]
  },
  {
    id: 'kb-tasks',
    category: 'Master Task',
    icon: CheckSquare,
    title: 'Master Task Board, User/Team Views & Task Templates',
    summary: 'Track personal assignments, full team workload, project task templates, Gantt dependencies, QA review gates, and logged hours.',
    route: ROUTES.TASKS,
    steps: [
      'Switch between User - Task, Team - Task, and Templates from the Master Task sidebar.',
      'Apply architectural workflow Templates directly to active projects.',
      'Submit completed tasks for lead QA review before closing as Done.'
    ]
  },
  {
    id: 'kb-directory',
    category: 'Directory & Procurement',
    icon: Users,
    title: 'ACVC Directory, Vendor Invites & Procurement RFQs',
    summary: 'Maintain Agencies, Contractors, Vendors, and Consultants (ACVC) alongside Clients and Employees, and invite vendors to project RFQs.',
    route: ROUTES.DIRECTORY,
    steps: [
      'Manage Clients, Partners (ACVC), Employees, and Project links inside Directory.',
      'Inside a project Quotations tab, create Draft RFQs, import BOQ items via CSV, and invite ACVC vendors.',
      'Open the RFQ submission gate for bidding and close when unsealing vendor quotes for comparison.'
    ]
  },
  {
    id: 'kb-reports',
    category: 'Reports',
    icon: BarChart3,
    title: 'Studio Analytics, Timesheets & Turnaround Reports',
    summary: 'Monitor Project Status, Team Performance, Worked Hours vs Estimated Hours, Daily Timesheet Matrix, and Approvals Turnaround with CSV/Excel exports.',
    route: ROUTES.REPORTS,
    steps: [
      'Choose any report tab from Reports in the sidebar (Overview, Projects Status, Team Performance, Worked Hours, Approvals).',
      'Filter metrics by Start Date and End Date.',
      'Click any Project or Team Member row for deep drill-down summaries, or export CSV / Excel workbooks.'
    ]
  }
];

export function KnowledgeBasePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');

  const categories = ['ALL', ...Array.from(new Set(KNOWLEDGE_ARTICLES.map((a) => a.category)))];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return KNOWLEDGE_ARTICLES.filter((a) => {
      if (activeCategory !== 'ALL' && a.category !== activeCategory) return false;
      if (!q) return true;
      return `${a.title} ${a.summary} ${a.category} ${a.steps.join(' ')}`.toLowerCase().includes(q);
    });
  }, [search, activeCategory]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingBottom: '32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <BookOpen size={18} color="#C9962B" />
            <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#7B6F62' }}>
              Studio Playbook &amp; Documentation
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#1E1A17', letterSpacing: '-0.02em' }}>
            Knowledge Base
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#7B6F62' }}>
            Standard operating procedures, architectural workflows, and quick-start guides for Archezy.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#FFFEFC', border: '1px solid #E5DFD5', borderRadius: '10px', padding: '8px 12px', minWidth: '260px' }}>
          <Search size={15} color="#7B6F62" />
          <input
            type="text"
            placeholder="Search guides, SOPs, workflows..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '13px', color: '#1E1A17' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            style={{
              padding: '6px 13px',
              borderRadius: '99px',
              border: '1px solid #E5DFD5',
              background: activeCategory === cat ? '#1E1A17' : '#FFFEFC',
              color: activeCategory === cat ? '#FFFEFC' : '#5C5248',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {cat === 'ALL' ? 'All Guides' : cat}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
        {filtered.map((art) => {
          const Icon = art.icon;
          return (
            <div
              key={art.id}
              style={{
                background: '#FFFEFC',
                border: '1px solid #E5DFD5',
                borderRadius: '14px',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <Badge variant="neutral">{art.category}</Badge>
                  <Icon size={18} color="#7B6F62" />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 700, color: '#1E1A17' }}>{art.title}</h3>
                <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#6B5F53', lineHeight: 1.5 }}>{art.summary}</p>
                <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: '#4A4036', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {art.steps.map((st, i) => (
                    <li key={i}>{st}</li>
                  ))}
                </ol>
              </div>
              <div style={{ borderTop: '1px solid #F1ECE3', paddingTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => navigate(art.route)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'none',
                    border: 'none',
                    color: '#1E1A17',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    cursor: 'pointer'
                  }}
                >
                  Open Module <ArrowRight size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default KnowledgeBasePage;
