import { ROUTES } from './routes';

export const APP_NAVIGATION = [
  {
    id: 'nav-1',
    label: 'Dashboard',
    iconKey: 'LayoutDashboard',
    route: ROUTES.DASHBOARD,
    order: 1,
    permission: null
  },
  {
    id: 'nav-2',
    label: 'Projects',
    iconKey: 'Building2',
    route: ROUTES.PROJECTS,
    order: 2,
    permission: null,
    children: [
      { id: 'nav-2-1', label: 'List', route: `${ROUTES.PROJECTS}?view=list` },
      { id: 'nav-2-2', label: 'Visit Logs', route: `${ROUTES.PROJECTS}?view=visit-logs` },
      { id: 'nav-2-3', label: 'Photos', route: `${ROUTES.PROJECTS}?view=photos` }
    ]
  },
  // Newly integrated module pages kept hidden from sidebar for now (services & routes stay active):
  // nav-site-mgmt (/site-management), nav-meetings (/meetings), nav-leads (/leads),
  // nav-finance (/finance), nav-hr (/hr-payroll), nav-integrations (/integrations), nav-analytics (/analytics)
  {
    id: 'nav-4',
    label: 'Pending Request',
    iconKey: 'ClipboardCheck',
    route: ROUTES.APPROVALS,
    order: 3,
    permission: null,
    children: [
      { id: 'nav-4-1', label: 'Approval', route: `${ROUTES.APPROVALS}?tab=pending` },
      { id: 'nav-4-2', label: 'Revision', route: `${ROUTES.APPROVALS}?tab=revisions` }
    ]
  },
  {
    id: 'nav-3',
    label: 'Master Task',
    iconKey: 'ListChecks',
    route: ROUTES.TASKS,
    order: 4,
    permission: null,
    children: [
      { id: 'nav-3-1', label: 'User - Task', route: `${ROUTES.TASKS}?tab=my` },
      { id: 'nav-3-2', label: 'Team - Task', route: `${ROUTES.TASKS}?tab=all` },
      { id: 'nav-3-3', label: 'Templates', route: `${ROUTES.TASKS}?tab=templates` }
    ]
  },
  {
    id: 'nav-sticky-notes',
    label: 'Sticky Notes',
    iconKey: 'StickyNote',
    route: ROUTES.STICKY_NOTES,
    order: 5,
    permission: null
  },
  {
    id: 'nav-shortcuts',
    label: 'Shortcuts',
    iconKey: 'Zap',
    route: ROUTES.SHORTCUTS,
    order: 6,
    permission: null
  },
  {
    id: 'nav-8',
    label: 'Directory',
    iconKey: 'ContactRound',
    route: ROUTES.DIRECTORY,
    order: 7,
    permission: null,
    children: [
      { id: 'nav-8-1', label: 'ACVC', route: `${ROUTES.DIRECTORY}?tab=partners` }
    ]
  },
  {
    id: 'nav-6',
    label: 'Library',
    iconKey: 'Layers',
    route: ROUTES.LIBRARY,
    order: 8,
    permission: null,
    children: [
      { id: 'nav-6-1', label: 'Reference', route: `${ROUTES.LIBRARY}?tab=reference` },
      { id: 'nav-6-2', label: 'BOQ', route: `${ROUTES.LIBRARY}?tab=boq` },
      { id: 'nav-6-3', label: 'Material', route: `${ROUTES.LIBRARY}?tab=material` }
    ]
  },
  {
    id: 'nav-reports',
    label: 'Reports',
    iconKey: 'BarChart3',
    route: ROUTES.REPORTS,
    order: 9,
    permission: null,
    children: [
      { id: 'nav-rep-1', label: 'Task', route: `${ROUTES.REPORTS}?tab=task` },
      { id: 'nav-rep-2', label: 'Time Logs', route: `${ROUTES.REPORTS}?tab=time-logs` },
      { id: 'nav-rep-3', label: 'Storage', route: `${ROUTES.REPORTS}?tab=storage` },
      { id: 'nav-rep-4', label: 'Consolidate Task', route: `${ROUTES.REPORTS}?tab=consolidate-task` },
      { id: 'nav-rep-5', label: 'Consolidate Time', route: `${ROUTES.REPORTS}?tab=consolidate-time` }
    ]
  },
  // {
  //   id: 'nav-knowledge-base',
  //   label: 'Knowledge Base',
  //   iconKey: 'BookOpen',
  //   route: ROUTES.KNOWLEDGE_BASE,
  //   order: 10,
  //   permission: null
  // },
  {
    id: 'nav-support-ticket',
    label: 'Support Ticket',
    iconKey: 'LifeBuoy',
    route: ROUTES.SUPPORT,
    order: 11,
    permission: null
  },
  {
    id: 'nav-agent',
    label: 'AI Voice Assistant',
    iconKey: 'Bot',
    route: ROUTES.AGENT,
    order: 11.5,
    permission: null
  },
  {
    id: 'nav-9',
    label: 'Team',
    iconKey: 'Users',
    route: ROUTES.TEAM,
    order: 12,
    permission: null
  },
  {
    id: 'nav-10',
    label: 'Billing',
    iconKey: 'CreditCard',
    route: ROUTES.BILLING,
    order: 13,
    permission: null
  },
  {
    id: 'nav-12',
    label: 'Settings',
    iconKey: 'Settings2',
    route: ROUTES.SETTINGS,
    order: 14,
    permission: null
  }
];
