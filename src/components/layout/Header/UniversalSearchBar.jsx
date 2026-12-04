import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Building2,
  CheckCircle2,
  Users,
  FolderArchive,
  CreditCard,
  Settings,
  Compass,
  X,
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  Layers,
  Loader2
} from 'lucide-react';
import { ROUTES } from '../../../constants/routes';
import { useAuth } from '../../../hooks/useAuth';
import { projectService } from '../../../services/projectService';
import { taskService } from '../../../services/taskService';
import { teamService } from '../../../services/teamService';
import { directoryService } from '../../../services/directoryService';
import { drawingService } from '../../../services/drawingService';
import { rfqService } from '../../../services/rfqService';
import { driveService } from '../../../services/driveService';
import './UniversalSearchBar.css';

const QUICK_PAGES = [
  { id: 'p_dash', title: 'Dashboard', category: 'Page', route: ROUTES.DASHBOARD, icon: Compass, sub: 'Studio overview & statistics' },
  { id: 'p_proj', title: 'Projects', category: 'Page', route: ROUTES.PROJECTS, icon: Building2, sub: 'Active & archived projects' },
  { id: 'p_tasks', title: 'Master Task', category: 'Page', route: ROUTES.TASKS, icon: CheckCircle2, sub: 'Deliverables, user & team tasks' },
  { id: 'p_appr', title: 'Pending Request', category: 'Page', route: ROUTES.APPROVALS, icon: Layers, sub: 'Client approvals & revisions' },
  { id: 'p_dir', title: 'Directory & CRM', category: 'Page', route: ROUTES.DIRECTORY, icon: BookOpen, sub: 'Clients, ACVC partners & employees' },
  { id: 'p_draw', title: 'Drawings & GFC', category: 'Page', route: ROUTES.DRAWINGS, icon: FolderArchive, sub: 'Drawing register & GFC issuances' },
  { id: 'p_rfq', title: 'Procurement & RFQs', category: 'Page', route: ROUTES.PROCUREMENT, icon: FileSpreadsheet, sub: 'Vendor tenders & quotes' },
  { id: 'p_team', title: 'Studio Team', category: 'Page', route: ROUTES.TEAM, icon: Users, sub: 'Team members & seats' },
  { id: 'p_bill', title: 'Billing & Invoices', category: 'Page', route: ROUTES.BILLING, icon: CreditCard, sub: 'Invoices & subscription' },
  { id: 'p_sett', title: 'Settings', category: 'Page', route: ROUTES.SETTINGS, icon: Settings, sub: 'Company & master categories' }
];

const mergeUniqueById = (fresh = [], prev = []) => {
  const map = new Map();
  [...fresh, ...prev].forEach((item) => {
    const id = item?._id || item?.id || (item?.kind && item?.name ? `${item.kind}_${item.name}` : null);
    if (id && !map.has(id)) map.set(id, item);
  });
  return Array.from(map.values());
};

export function UniversalSearchBar() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  // Dynamic live search cache scoped to authenticated session
  const [liveProjects, setLiveProjects] = useState([]);
  const [liveTasks, setLiveTasks] = useState([]);
  const [liveMembers, setLiveMembers] = useState([]);
  const [liveDirectory, setLiveDirectory] = useState([]);
  const [liveDrawings, setLiveDrawings] = useState([]);
  const [liveRfqs, setLiveRfqs] = useState([]);
  const [liveDriveFiles, setLiveDriveFiles] = useState([]);
  const [hasLoadedData, setHasLoadedData] = useState(false);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Reset search cache whenever authenticated user changes or logs out
  useEffect(() => {
    setLiveProjects([]);
    setLiveTasks([]);
    setLiveMembers([]);
    setLiveDirectory([]);
    setLiveDrawings([]);
    setLiveRfqs([]);
    setLiveDriveFiles([]);
    setHasLoadedData(false);
    setQuery('');
    setIsOpen(false);
  }, [isAuthenticated, user?.id, user?._id]);

  // Preload initial search dataset silently on focus
  const loadDynamicSearchData = async () => {
    if (!isAuthenticated || hasLoadedData) return;
    try {
      const [projRes, taskRes, teamRes, clientRes, partnerRes, drawRes, rfqRes] = await Promise.allSettled([
        projectService.getProjects({ limit: 40 }),
        taskService.getTasks({ limit: 40 }),
        teamService.getDirectory({ limit: 40 }),
        directoryService.getClients({ limit: 30 }),
        directoryService.getPartners({ limit: 30 }),
        drawingService.getAllDrawings({ limit: 30 }),
        rfqService.getRfqs({ limit: 25 })
      ]);

      if (projRes.status === 'fulfilled' && Array.isArray(projRes.value?.data)) {
        setLiveProjects(projRes.value.data);
      }
      if (taskRes.status === 'fulfilled' && Array.isArray(taskRes.value?.data)) {
        setLiveTasks(taskRes.value.data);
      }
      if (teamRes.status === 'fulfilled' && Array.isArray(teamRes.value)) {
        setLiveMembers(teamRes.value);
      }

      const initialDirectory = [];
      if (clientRes.status === 'fulfilled' && Array.isArray(clientRes.value)) {
        clientRes.value.forEach((c) => initialDirectory.push({ ...c, kind: 'client' }));
      }
      if (partnerRes.status === 'fulfilled' && Array.isArray(partnerRes.value)) {
        partnerRes.value.forEach((p) => initialDirectory.push({ ...p, kind: 'partner' }));
      }
      if (initialDirectory.length > 0) {
        setLiveDirectory(initialDirectory);
      }

      if (drawRes.status === 'fulfilled' && Array.isArray(drawRes.value?.items)) {
        setLiveDrawings(drawRes.value.items);
      }
      if (rfqRes.status === 'fulfilled' && Array.isArray(rfqRes.value?.items)) {
        setLiveRfqs(rfqRes.value.items);
      }

      setHasLoadedData(true);
    } catch {
      // Non-blocking preload failure
    }
  };

  // Debounced live search directly against backend whenever query has text
  useEffect(() => {
    const clean = query.trim();
    if (!isAuthenticated || !clean) {
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const [projRes, taskRes, teamRes, dirLookupRes, drawRes, rfqRes, driveRes] = await Promise.allSettled([
          projectService.getProjects({ search: clean, limit: 10 }),
          taskService.getTasks({ search: clean, limit: 10 }),
          teamService.getDirectory({ search: clean, limit: 10 }),
          directoryService.lookup(clean),
          drawingService.getAllDrawings({ search: clean, limit: 8 }),
          rfqService.getRfqs({ search: clean, limit: 8 }),
          driveService.search({ q: clean, limit: 6 })
        ]);

        if (cancelled) return;

        if (projRes.status === 'fulfilled' && Array.isArray(projRes.value?.data)) {
          setLiveProjects((prev) => mergeUniqueById(projRes.value.data, prev));
        }
        if (taskRes.status === 'fulfilled' && Array.isArray(taskRes.value?.data)) {
          setLiveTasks((prev) => mergeUniqueById(taskRes.value.data, prev));
        }
        if (teamRes.status === 'fulfilled' && Array.isArray(teamRes.value)) {
          setLiveMembers((prev) => mergeUniqueById(teamRes.value, prev));
        }
        if (dirLookupRes.status === 'fulfilled' && Array.isArray(dirLookupRes.value)) {
          setLiveDirectory((prev) => mergeUniqueById(dirLookupRes.value, prev));
        }
        if (drawRes.status === 'fulfilled' && Array.isArray(drawRes.value?.items)) {
          setLiveDrawings((prev) => mergeUniqueById(drawRes.value.items, prev));
        }
        if (rfqRes.status === 'fulfilled' && Array.isArray(rfqRes.value?.items)) {
          setLiveRfqs((prev) => mergeUniqueById(rfqRes.value.items, prev));
        }
        if (driveRes.status === 'fulfilled' && Array.isArray(driveRes.value?.files)) {
          setLiveDriveFiles(driveRes.value.files);
        }
      } catch {
        // Keep cached results intact
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isAuthenticated]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const showDropdown = isOpen && hasQuery;

  // Grouped live results — ONLY computed when query is non-empty
  const groupedResults = useMemo(() => {
    const clean = trimmedQuery.toLowerCase();
    if (!clean) return [];

    const groups = [];

    // 1. Projects (deep-link directly to project workspace)
    const matchedProjects = liveProjects
      .filter((p) => {
        const name = (p.name || p.title || '').toLowerCase();
        const code = (p.projectCode || p.code || '').toLowerCase();
        const client = (p.clientName || p.client?.name || '').toLowerCase();
        return name.includes(clean) || code.includes(clean) || client.includes(clean);
      })
      .slice(0, 5)
      .map((p) => {
        const pid = p._id || p.id;
        return {
          id: `proj_${pid}`,
          title: p.name || p.title || 'Untitled Project',
          category: 'Project',
          route: pid ? `${ROUTES.PROJECTS}/${pid}` : ROUTES.PROJECTS,
          icon: Building2,
          sub: `${p.projectCode || p.code || 'Project'} • ${p.status || 'Active'}`
        };
      });

    if (matchedProjects.length > 0) {
      groups.push({ groupTitle: 'Projects', items: matchedProjects });
    }

    // 2. Tasks (deep-link directly to task detail via ?taskId=)
    const matchedTasks = liveTasks
      .filter((t) => {
        const title = (t.title || t.name || '').toLowerCase();
        const desc = (t.description || '').toLowerCase();
        return title.includes(clean) || desc.includes(clean);
      })
      .slice(0, 5)
      .map((t) => {
        const tid = t._id || t.id;
        return {
          id: `task_${tid}`,
          title: t.title || t.name || 'Untitled Task',
          category: 'Task',
          route: tid ? `${ROUTES.TASKS}?taskId=${tid}` : ROUTES.TASKS,
          icon: CheckCircle2,
          sub: `${t.priority || 'Medium'} Priority • ${t.status || 'Pending'}`
        };
      });

    if (matchedTasks.length > 0) {
      groups.push({ groupTitle: 'Tasks', items: matchedTasks });
    }

    // 3. Drawings & GFC
    const matchedDrawings = liveDrawings
      .filter((d) => {
        const title = (d.title || d.name || '').toLowerCase();
        const num = (d.drawingNumber || d.number || d.code || '').toLowerCase();
        const disc = (d.discipline || d.category || '').toLowerCase();
        return title.includes(clean) || num.includes(clean) || disc.includes(clean);
      })
      .slice(0, 4)
      .map((d) => {
        const did = d._id || d.id;
        const projId = d.projectId || d.project?._id || d.project?.id;
        return {
          id: `dwg_${did}`,
          title: d.drawingNumber ? `${d.drawingNumber} — ${d.title || 'Drawing'}` : (d.title || 'Drawing'),
          category: 'Drawing',
          route: projId ? `${ROUTES.PROJECTS}/${projId}?tab=gfc_dwg` : ROUTES.DRAWINGS,
          icon: FolderArchive,
          sub: `${d.discipline || 'Architecture'} • ${d.status || 'Draft'}`
        };
      });

    if (matchedDrawings.length > 0) {
      groups.push({ groupTitle: 'Drawings & GFC', items: matchedDrawings });
    }

    // 4. Procurement / RFQs
    const matchedRfqs = liveRfqs
      .filter((r) => {
        const title = (r.title || r.subject || '').toLowerCase();
        const num = (r.rfqNumber || r.code || '').toLowerCase();
        return title.includes(clean) || num.includes(clean);
      })
      .slice(0, 4)
      .map((r) => {
        const rid = r._id || r.id;
        return {
          id: `rfq_${rid}`,
          title: r.rfqNumber ? `${r.rfqNumber} — ${r.title || 'RFQ'}` : (r.title || 'RFQ'),
          category: 'RFQ',
          route: ROUTES.PROCUREMENT,
          icon: FileSpreadsheet,
          sub: `${r.status || 'DRAFT'}${r.projectName ? ` • ${r.projectName}` : ''}`
        };
      });

    if (matchedRfqs.length > 0) {
      groups.push({ groupTitle: 'Procurement & RFQs', items: matchedRfqs });
    }

    // 4b. Drive Files
    const matchedDriveFiles = liveDriveFiles
      .filter((f) => {
        const name = (f.name || f.originalName || f.fileName || '').toLowerCase();
        return name.includes(clean);
      })
      .slice(0, 4)
      .map((f) => {
        const fid = f._id || f.id;
        const folderId = f.folderId || f.folder?._id || f.folder?.id || '';
        return {
          id: `drv_${fid}`,
          title: f.name || f.originalName || f.fileName || 'Drive File',
          category: 'Drive',
          route: folderId ? `${ROUTES.STORAGE}?folderId=${folderId}` : ROUTES.STORAGE,
          icon: FolderArchive,
          sub: f.projectName || f.mimeType || 'Studio Drive file'
        };
      });

    if (matchedDriveFiles.length > 0) {
      groups.push({ groupTitle: 'Drive Files', items: matchedDriveFiles });
    }

    // 5. Directory (Clients, ACVC Partners, Employees) & Studio Team
    const dirItems = [];
    liveDirectory.forEach((c) => {
      const name = (c.name || c.companyName || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.phone || c.mobile || '').toLowerCase();
      const kind = (c.kind || 'client').toLowerCase();
      if (name.includes(clean) || email.includes(clean) || phone.includes(clean)) {
        const tab = kind === 'partner' ? 'partners' : kind === 'employee' ? 'employees' : 'clients';
        dirItems.push({
          id: `dir_${kind}_${c._id || c.id || name}`,
          title: c.name || c.companyName || 'Contact',
          category: kind === 'partner' ? 'ACVC' : kind === 'employee' ? 'Employee' : 'Client',
          route: `${ROUTES.DIRECTORY}?tab=${tab}`,
          icon: BookOpen,
          sub: c.email || c.phone || c.companyName || 'Directory record'
        });
      }
    });

    if (dirItems.length > 0) {
      groups.push({ groupTitle: 'Directory', items: dirItems.slice(0, 5) });
    }

    const matchedMembers = liveMembers
      .filter((m) => {
        const name = (m.name || '').toLowerCase();
        const email = (m.email || '').toLowerCase();
        const desig = (m.designation || '').toLowerCase();
        return name.includes(clean) || email.includes(clean) || desig.includes(clean);
      })
      .slice(0, 4)
      .map((m) => ({
        id: `usr_${m._id || m.id}`,
        title: m.name || 'Team Member',
        category: 'Team',
        route: ROUTES.TEAM,
        icon: Users,
        sub: `${m.designation || m.role || 'Staff'}${m.email ? ` • ${m.email}` : ''}`
      }));

    if (matchedMembers.length > 0) {
      groups.push({ groupTitle: 'Team', items: matchedMembers });
    }

    // 6. Matching Workspace Pages
    const matchedPages = QUICK_PAGES.filter(
      (p) => p.title.toLowerCase().includes(clean) || p.sub.toLowerCase().includes(clean)
    ).slice(0, 4);

    if (matchedPages.length > 0) {
      groups.push({ groupTitle: 'Pages', items: matchedPages });
    }

    return groups;
  }, [trimmedQuery, liveProjects, liveTasks, liveDrawings, liveRfqs, liveDirectory, liveMembers]);

  const flatItems = useMemo(() => groupedResults.flatMap((g) => g.items), [groupedResults]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Outside click handler
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global Ctrl+K / Cmd+K listener (focus only; results open when user types)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        if (inputRef.current?.value?.trim()) {
          setIsOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleKeyDown = (e) => {
    if (!showDropdown) {
      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(flatItems.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatItems.length) % Math.max(flatItems.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[selectedIndex];
      if (target) {
        handleSelect(target);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleSelect = (item) => {
    navigate(item.route);
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleClear = () => {
    setQuery('');
    setIsOpen(false);
    inputRef.current?.focus();
  };

  const totalResults = flatItems.length;

  return (
    <div className="header-search-center" ref={containerRef}>
      <div className={`header-search-input-wrapper ${isOpen ? 'is-focused' : ''}`}>
        {isSearching ? (
          <Loader2 size={15} className="header-search-icon header-search-spin" />
        ) : (
          <Search size={15} className="header-search-icon" />
        )}
        <input
          ref={inputRef}
          type="text"
          className="header-search-input"
          placeholder="Search projects, tasks, drawings, clients, RFQs..."
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(val.trim().length > 0);
          }}
          onFocus={() => {
            loadDynamicSearchData();
            if (query.trim().length > 0) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          aria-label="Universal Search across studio records"
          autoComplete="off"
          spellCheck="false"
        />

        {query ? (
          <button
            type="button"
            className="header-search-clear-btn"
            onClick={handleClear}
            title="Clear search"
            aria-label="Clear search query"
          >
            <X size={13} />
          </button>
        ) : (
          <kbd className="header-search-shortcut">Ctrl K</kbd>
        )}
      </div>

      {/* Results Dropdown — rendered ONLY when user has typed a search query */}
      {showDropdown && (
        <div className="header-search-dropdown" role="listbox">
          <div className="search-dropdown-scroll">
            {totalResults === 0 ? (
              isSearching ? (
                <div className="search-dropdown-empty">
                  <Loader2 size={20} className="search-empty-icon header-search-spin" />
                  <div className="search-empty-title">Searching studio records...</div>
                </div>
              ) : (
                <div className="search-dropdown-empty">
                  <Search size={22} className="search-empty-icon" />
                  <div className="search-empty-title">No matching records found for &ldquo;{trimmedQuery}&rdquo;</div>
                  <div className="search-empty-hint">Try searching for a project, task, drawing, RFQ, client, or team member</div>
                </div>
              )
            ) : (
              groupedResults.map((group) => (
                <div key={group.groupTitle} className="search-dropdown-group">
                  <div className="search-group-header">
                    <span>{group.groupTitle}</span>
                    <span className="search-group-count">{group.items.length}</span>
                  </div>

                  <div className="search-group-items">
                    {group.items.map((item) => {
                      const IconComponent = item.icon || Building2;
                      const isSelected = flatItems[selectedIndex]?.id === item.id;
                      const itemFlatIndex = flatItems.findIndex((fi) => fi.id === item.id);

                      return (
                        <div
                          key={item.id}
                          className={`search-dropdown-item ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelect(item)}
                          onMouseEnter={() => {
                            if (itemFlatIndex >= 0) setSelectedIndex(itemFlatIndex);
                          }}
                          role="option"
                          aria-selected={isSelected}
                        >
                          <div className="search-item-icon-box">
                            <IconComponent size={14} />
                          </div>

                          <div className="search-item-content">
                            <div className="search-item-title">{item.title}</div>
                            {item.sub && <div className="search-item-sub">{item.sub}</div>}
                          </div>

                          <span className="search-item-badge">{item.category}</span>
                          <ArrowRight size={13} className="search-item-arrow" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="search-dropdown-footer">
            <div className="search-footer-left">
              <span>Use <kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
              <span className="search-footer-dot">•</span>
              <span><kbd>↵</kbd> to open</span>
            </div>
            <div className="search-footer-right">
              <kbd>Esc</kbd> to close
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UniversalSearchBar;
