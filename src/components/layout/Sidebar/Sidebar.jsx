import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  LayoutGrid,
  LayoutDashboard,
  Package,
  CheckSquare,
  ListChecks,
  FileCheck2,
  ClipboardCheck,
  ClipboardList,
  Layers,
  HardDrive,
  BookUser,
  ContactRound,
  StickyNote,
  Bookmark,
  Zap,
  Users,
  CreditCard,
  TrendingUp,
  Settings2,
  MessageSquare,
  ChevronRight,
  X,
  HelpCircle,
  FolderKanban,
  Building2,
  ListTodo,
  Contact,
  BarChart3,
  BookOpen,
  Ticket,
  LifeBuoy,
  Bot,
  MapPin,
  CalendarDays,
  UserPlus,
  Wallet,
  Briefcase,
  Plug
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { MayurMehtaLogo } from '../../common/MayurMehtaLogo/MayurMehtaLogo';
import { ROUTES } from '../../../constants/routes';
import { APP_NAVIGATION } from '../../../constants/navigation';
import { taskService, taskAdvancedService } from '../../../services/taskService';
import { approvalService } from '../../../services/approvalService';
import './Sidebar.css';

// Unified Studio Outline Icons
const ICON_MAP = {
  // Primary Studio Navigation Icons
  LayoutDashboard,
  Bot,
  MapPin,
  CalendarDays,
  UserPlus,
  Wallet,
  Briefcase,
  Plug,
  Building2,
  ClipboardCheck,
  ListChecks,
  StickyNote,
  Zap,
  ContactRound,
  Layers,
  BarChart3,
  LifeBuoy,
  Users,
  CreditCard,
  Settings2,

  // Legacy Keys & Aliases (mapped cleanly to upgraded icons)
  Home: LayoutDashboard,
  LayoutGrid: LayoutDashboard,
  FolderKanban: Building2,
  FileCheck2: ClipboardCheck,
  CheckSquare: ListChecks,
  ListTodo: ListChecks,
  Bookmark: Zap,
  BookUser: ContactRound,
  Contact: ContactRound,
  TrendingUp: BarChart3,
  Ticket: LifeBuoy,
  Package,
  ClipboardList,
  HardDrive,
  BookOpen,
  MessageSquare,
  Settings: Settings2,
  HelpCircle
};

// Scoped in-memory cache (keyed by userId:companyId) to prevent rate-limiting while isolating sessions
const EMPTY_COUNTS = { userTasks: 0, teamTasks: 0, approvals: 0, revisions: 0 };
const COUNTS_CACHE_TTL_MS = 10000;
const countsCacheByScope = new Map();

export function Sidebar({
  expanded = true,
  onToggleExpand,
  mobileOpen = false,
  onCloseMobile
}) {
  const { user, company, navigation, hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [hoveredTooltip, setHoveredTooltip] = useState(null);
  const [openDropdowns, setOpenDropdowns] = useState({});
  const [activeFlyout, setActiveFlyout] = useState(null);

  // Dynamic live counters from backend records
  const [dynamicCounts, setDynamicCounts] = useState(EMPTY_COUNTS);

  const userId = user?.id || user?._id || '';
  const companyId = company?._id || company?.id || '';
  const scopeKey = userId ? `${userId}:${companyId}` : '';

  useEffect(() => {
    if (!scopeKey) {
      setDynamicCounts(EMPTY_COUNTS);
      return;
    }

    let isMounted = true;

    async function loadDynamicCounts(forceRefresh = false) {
      const cached = countsCacheByScope.get(scopeKey);
      if (!forceRefresh && cached && (Date.now() - cached.timestamp < COUNTS_CACHE_TTL_MS)) {
        if (isMounted) setDynamicCounts(cached.data);
        return;
      }

      try {
        let uCount = 0;
        let tCount = 0;
        let appCount = 0;
        let revCount = 0;

        // 1. Fetch live task summary directly from backend endpoint GET /tasks/summary
        const summary = await taskService.getTasksSummary().catch(() => null);

        if (summary && summary.totalTasks !== undefined) {
          const byStatus = summary.byStatus || {};
          const openCount =
            (byStatus.TODO || 0) +
            (byStatus.IN_PROGRESS || 0) +
            (byStatus.IN_REVIEW || 0);

          tCount = openCount;
          uCount = summary.assignedToMeOpen ?? 0;
        }

        // 2. Fetch live Client Approval summary directly from GET /approvals/summary
        try {
          const appSummary = await approvalService.getSummary();
          if (appSummary && typeof appSummary === 'object') {
            appCount = Number(appSummary.pending ?? appSummary.pendingCount ?? 0) || 0;
            revCount = Number(
              appSummary.changesRequested ??
                appSummary.changesRequestedCount ??
                appSummary.rejected ??
                appSummary.rejectedCount ??
                0
            ) || 0;
          } else {
            const pendingRev = await taskAdvancedService.getPendingReviewCount();
            if (typeof pendingRev === 'number' && pendingRev >= 0) {
              appCount = pendingRev;
            }
          }
        } catch {
          // Leave approval/revision counts at 0 on error rather than mixing task review counts
        }

        if (isMounted) {
          const fresh = {
            userTasks: uCount,
            teamTasks: tCount,
            approvals: appCount,
            revisions: revCount
          };
          countsCacheByScope.set(scopeKey, { data: fresh, timestamp: Date.now() });
          setDynamicCounts(fresh);
        }
      } catch (err) {
        console.warn('Sidebar dynamic count fetch notice:', err);
      }
    }

    loadDynamicCounts(false);

    const handleCountsRefresh = () => {
      countsCacheByScope.delete(scopeKey);
      loadDynamicCounts(true);
    };

    const handleLogoutReset = () => {
      countsCacheByScope.clear();
      if (isMounted) setDynamicCounts(EMPTY_COUNTS);
    };

    window.addEventListener('mm:entity-created', handleCountsRefresh);
    window.addEventListener('mm:counts-updated', handleCountsRefresh);
    window.addEventListener('auth:logout', handleLogoutReset);
    return () => {
      isMounted = false;
      window.removeEventListener('mm:entity-created', handleCountsRefresh);
      window.removeEventListener('mm:counts-updated', handleCountsRefresh);
      window.removeEventListener('auth:logout', handleLogoutReset);
    };
  }, [scopeKey, location.pathname]);

  // Merge navigation with default APP_NAVIGATION to guarantee sub-items, clean 7-item structure, and dynamic badges
  const REMOVED_PROJECT_SIDEBAR_ROUTES = new Set([
    ROUTES.LOGS,
    ROUTES.STORAGE,
    ROUTES.CHAT
  ]);
  const backendNav = (navigation && navigation.length > 0) ? navigation : [];
  const baseNav = APP_NAVIGATION.map((defItem) => {
    const matched = backendNav.find(
      (b) => b.id === defItem.id || b.route === defItem.route || b.label === defItem.label
    );
    return matched
      ? { ...matched, ...defItem, permission: matched.permission ?? defItem.permission }
      : defItem;
  });
  const mergedNav = baseNav.map((item) => {
    const defaultItem = APP_NAVIGATION.find(
      (d) => d.id === item.id || d.route === item.route || d.label === item.label
    );
    const children = defaultItem?.children || item.children || null;

    // Dynamically assign real badge counts to child sub-items
    const dynamicChildren = children
      ? children.map((c) => {
          let badge = null;
          if (c.id === 'nav-3-1' || c.label === 'User - Task') {
            badge = dynamicCounts.userTasks > 0 ? { count: String(dynamicCounts.userTasks), variant: 'peach' } : null;
          } else if (c.id === 'nav-3-2' || c.label === 'Team - Task') {
            badge = dynamicCounts.teamTasks > 0 ? { count: String(dynamicCounts.teamTasks), variant: 'mint' } : null;
          } else if (c.id === 'nav-4-1' || c.label === 'Approval' || c.label === 'Approvals') {
            badge = dynamicCounts.approvals > 0 ? { count: String(dynamicCounts.approvals), variant: 'peach' } : null;
          } else if (c.id === 'nav-4-2' || c.label === 'Revision' || c.label === 'Revisions') {
            badge = dynamicCounts.revisions > 0 ? { count: String(dynamicCounts.revisions), variant: 'mint' } : null;
          }
          return { ...c, badge };
        })
      : null;

    // Parent badge when collapsed or overall indicator
    let parentBadge = null;
    if (item.id === 'nav-3' || item.label === 'Master Task') {
      parentBadge = dynamicCounts.teamTasks > 0 ? { count: String(dynamicCounts.teamTasks), variant: 'mint' } : null;
    } else if (item.id === 'nav-4' || item.label === 'Pending Request') {
      const totalPending = dynamicCounts.approvals + dynamicCounts.revisions;
      parentBadge = totalPending > 0 ? { count: String(totalPending), variant: 'peach' } : null;
    }

    return {
      ...item,
      label: defaultItem?.label || item.label,
      iconKey: defaultItem?.iconKey || item.iconKey,
      badge: parentBadge,
      children: dynamicChildren
    };
  });

  // Filter navigation items by role/permission and sort by order
  const filteredNav = mergedNav
    .filter((item) => hasPermission(item.permission))
    .filter((item) => !REMOVED_PROJECT_SIDEBAR_ROUTES.has(item.route))
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  // Separate 7 core workflow items from bottom studio utilities (Team, Billing, Settings)
  const BOTTOM_UTIL_ROUTES = new Set([ROUTES.TEAM, ROUTES.BILLING, ROUTES.SETTINGS]);
  const mainNav = filteredNav.filter((item) => !BOTTOM_UTIL_ROUTES.has(item.route));
  const bottomNav = filteredNav.filter((item) => BOTTOM_UTIL_ROUTES.has(item.route));

  // Auto-expand only the currently active section based on current route (Strict Accordion behavior)
  useEffect(() => {
    const currentPath = location.pathname + location.search;
    let matchedParentId = null;

    filteredNav.forEach((item) => {
      if (item.children && item.children.length > 0) {
        const matchesChild = item.children.some(
          (child) => currentPath === child.route || location.pathname === child.route.split('?')[0]
        );
        if (matchesChild) {
          matchedParentId = item.id;
        }
      }
    });

    if (matchedParentId) {
      setOpenDropdowns({ [matchedParentId]: true });
    } else {
      setOpenDropdowns({});
    }
  }, [location.pathname, location.search, navigation?.length]);

  // Accordion toggle: close all other dropdowns, toggle this one
  const toggleDropdown = (itemId, isCurrentlyOpen, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isCurrentlyOpen) {
      setOpenDropdowns({});
    } else {
      setOpenDropdowns({ [itemId]: true });
    }
  };

  const handleParentNavClick = (item, isCurrentlyOpen, e) => {
    // If not on any child of this parent, navigate to the first child and expand
    const isChildActive = item.children?.some(
      (c) => location.pathname === c.route.split('?')[0]
    );

    if (!isChildActive && item.children && item.children.length > 0) {
      navigate(item.children[0].route);
      setOpenDropdowns({ [item.id]: true });
    } else {
      // Toggle dropdown open/close (accordion)
      if (isCurrentlyOpen) {
        setOpenDropdowns({});
      } else {
        setOpenDropdowns({ [item.id]: true });
      }
    }
  };

  const handleMouseEnter = (item, e) => {
    if (expanded) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (item.children && item.children.length > 0) {
      setActiveFlyout({
        item,
        top: rect.top
      });
      setHoveredTooltip(null);
    } else {
      setActiveFlyout(null);
      setHoveredTooltip({
        label: item.label,
        top: rect.top + rect.height / 2
      });
    }
  };

  const handleMouseLeave = () => {
    setHoveredTooltip(null);
  };

  const handleFlyoutMouseLeave = () => {
    setActiveFlyout(null);
  };

  const renderBadge = (badge) => {
    if (!badge || !badge.count) return null;
    const variantClass = `badge-${badge.variant || 'attention'}`;
    return (
      <span className={`sidebar-badge ${variantClass}`}>
        {badge.count}
      </span>
    );
  };

  const renderNavItem = (item) => {
    const IconComponent = ICON_MAP[item.iconKey] || HelpCircle;
    const hasChildren = item.children && item.children.length > 0;
    const currentFullUrl = location.pathname + location.search;

    const isCurrentActive =
      location.pathname === item.route ||
      (hasChildren &&
        item.children.some((c) => currentFullUrl === c.route || location.pathname === c.route.split('?')[0]));

    const isOpen = Boolean(openDropdowns[item.id]);

    if (hasChildren && (expanded || mobileOpen)) {
      return (
        <li
          key={item.id || item.route}
          className={`sidebar-nav-item sidebar-has-dropdown ${isOpen ? 'dropdown-open' : ''} ${isCurrentActive ? 'parent-active' : ''}`}
        >
          {/* Top-Level Expandable Row */}
          <div
            className={`sidebar-nav-link sidebar-dropdown-toggle ${isCurrentActive && !isOpen ? 'parent-standalone-active' : ''}`}
            onClick={(e) => handleParentNavClick(item, isOpen, e)}
            role="button"
            tabIndex={0}
            aria-expanded={isOpen}
          >
            <span className="sidebar-icon-box" aria-hidden="true">
              <IconComponent
                size={18}
                strokeWidth={1.75}
                className="sidebar-nav-icon"
              />
            </span>
            <span className="sidebar-nav-label">{item.label}</span>

            {/* Show aggregate badge on parent only when submenu is collapsed */}
            {!isOpen && renderBadge(item.badge)}

            <span
              className="sidebar-chevron-wrap"
              onClick={(e) => toggleDropdown(item.id, isOpen, e)}
              role="button"
              tabIndex={0}
              aria-label={`Toggle ${item.label} submenu`}
            >
              <ChevronRight
                size={14}
                strokeWidth={1.9}
                className={`sidebar-dropdown-chevron ${isOpen ? 'chevron-rotated' : ''}`}
              />
            </span>
          </div>

          {/* Submenu Tree with 1.5px vertical line & curved elbow connectors */}
          {isOpen && (
            <ul className="sidebar-submenu-list">
              {item.children.map((child) => {
                const isChildActive =
                  currentFullUrl === child.route ||
                  (location.search === '' && child.route.endsWith('?view=list') && location.pathname === item.route) ||
                  (location.search === '' && child.route.endsWith('?tab=my') && location.pathname === item.route) ||
                  (location.search === '' && child.route.endsWith('?tab=all') && location.pathname === item.route) ||
                  (location.search === '' && child.route.endsWith('?tab=pending') && location.pathname === item.route) ||
                  (location.search === '' && child.route.endsWith('?tab=task') && location.pathname === item.route) ||
                  (location.search === '' && child.route.endsWith('?tab=partners') && location.pathname === item.route);

                return (
                  <li key={child.id || child.route} className="sidebar-submenu-item">
                    <NavLink
                      to={child.route}
                      onClick={() => {
                        if (onCloseMobile) onCloseMobile();
                      }}
                      className={`sidebar-submenu-link ${isChildActive ? 'sub-active' : ''}`}
                    >
                      <span className="submenu-label">{child.label}</span>
                      {renderBadge(child.badge)}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          )}
        </li>
      );
    }

    // Top-level standalone item without children OR item in collapsed rail mode
    return (
      <li
        key={item.id || item.route}
        className={`sidebar-nav-item ${isCurrentActive ? 'parent-active' : ''}`}
        onMouseEnter={(e) => handleMouseEnter(item, e)}
        onMouseLeave={handleMouseLeave}
      >
        <NavLink
          to={hasChildren ? (item.children[0]?.route || item.route) : item.route}
          onClick={() => {
            handleMouseLeave();
            if (onCloseMobile) onCloseMobile();
          }}
          className={({ isActive }) =>
            `sidebar-nav-link ${isActive || isCurrentActive ? 'active' : ''}`
          }
          aria-label={item.label}
        >
          <span className="sidebar-icon-box" aria-hidden="true">
            <IconComponent
              size={18}
              strokeWidth={1.75}
              className={`sidebar-nav-icon ${item.iconKey === 'BookOpen' ? 'is-knowledge' : ''}`}
            />
          </span>
          {expanded && <span className="sidebar-nav-label">{item.label}</span>}
          {expanded && renderBadge(item.badge)}
        </NavLink>
      </li>
    );
  };

  return (
    <>
      {mobileOpen && <div className="sidebar-mobile-backdrop" onClick={onCloseMobile} />}

      <aside className={`app-sidebar ${expanded ? 'sidebar-expanded' : ''} ${mobileOpen ? 'sidebar-mobile-open' : ''}`}>
        {/* Top Product Logo: Official Mayur Mehta Design Hallmark - Click toggles expand/collapse */}
        <div
          className={`sidebar-logo-container ${expanded ? 'sidebar-logo-expanded' : ''}`}
          onClick={onToggleExpand}
          role="button"
          tabIndex={0}
          title={expanded ? 'Click logo to collapse sidebar (icons only)' : 'Click logo to expand sidebar'}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse sidebar menu' : 'Expand sidebar menu'}
        >
          {expanded ? (
            <div className="sidebar-logo-full" title="Click to collapse sidebar">
              <MayurMehtaLogo size="sidebar" color="charcoal" />
            </div>
          ) : (
            <div className="sidebar-brand-mark" title="Click to expand sidebar">
              <MayurMehtaLogo variant="symbol" size={32} color="charcoal" />
            </div>
          )}

          {mobileOpen && (
            <button
              type="button"
              className="sidebar-mobile-close"
              onClick={(e) => {
                e.stopPropagation();
                if (onCloseMobile) onCloseMobile();
              }}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Dynamic Navigation Items */}
        <nav
          className="sidebar-nav"
          aria-label="Main Navigation"
          onMouseLeave={() => {
            setHoveredTooltip(null);
            setActiveFlyout(null);
          }}
        >
          {expanded && <div className="sidebar-section-heading">WORKSPACE</div>}
          <ul className="sidebar-nav-list primary-nav-list">
            {mainNav.map(renderNavItem)}
          </ul>

          {bottomNav.length > 0 && (
            <div className="sidebar-bottom-section">
              <div className="sidebar-divider" aria-hidden="true" />
              {expanded && <div className="sidebar-section-heading">STUDIO ADMIN</div>}
              <ul className="sidebar-nav-list bottom-nav-list">
                {bottomNav.map(renderNavItem)}
              </ul>
            </div>
          )}
        </nav>
      </aside>

      {/* Floating High-Z-Index Tooltip (Standard rail hover) */}
      {!expanded && hoveredTooltip && (
        <div
          className="sidebar-floating-tooltip"
          style={{ top: `${hoveredTooltip.top}px` }}
          role="tooltip"
          aria-hidden="true"
        >
          <span className="tooltip-arrow" aria-hidden="true" />
          <span className="tooltip-text">{hoveredTooltip.label}</span>
        </div>
      )}

      {/* Floating Flyout Popover for Dropdowns when Sidebar is Collapsed on Desktop */}
      {!expanded && activeFlyout && (
        <div
          className="sidebar-rail-flyout"
          style={{
            top: `${Math.min(
              Math.max(12, activeFlyout.top - 6),
              typeof window !== 'undefined' ? Math.max(12, window.innerHeight - 240) : activeFlyout.top
            )}px`
          }}
          onMouseLeave={handleFlyoutMouseLeave}
        >
          <div className="flyout-header">
            <span className="flyout-title">{activeFlyout.item.label}</span>
          </div>
          <ul className="flyout-submenu-list">
            {(activeFlyout.item.children || []).map((child) => (
              <li key={child.id || child.route} className="flyout-item">
                <NavLink
                  to={child.route}
                  onClick={() => setActiveFlyout(null)}
                  className={({ isActive }) =>
                    `flyout-link ${isActive ? 'active' : ''}`
                  }
                >
                  <span>{child.label}</span>
                  {renderBadge(child.badge)}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export default Sidebar;
