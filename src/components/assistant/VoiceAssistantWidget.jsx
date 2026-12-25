import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  X,
  Send,
  Volume2,
  VolumeX,
  Check,
  AlertCircle,
  RotateCcw,
  Trash2,
  ExternalLink,
  ShieldCheck,
  Loader2,
  Maximize2,
  Minimize2,
  CheckSquare,
  FolderKanban,
  StickyNote,
  Users,
  Compass,
  Play,
  ArrowUp,
  ArrowUpRight,
  LayoutGrid,
  BookOpen,
  Activity,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useVoiceRecognition, speakText } from '../../hooks/useVoiceRecognition';
import { parseVoiceCommand, getTodayKolkataYmd } from '../../utils/voiceCommandParser';
import { taskService } from '../../services/taskService';
import { projectService } from '../../services/projectService';
import { directoryService } from '../../services/directoryService';
import { teamService } from '../../services/teamService';
import { agentBackendService } from '../../services/agentService';
import { ROUTES } from '../../constants/routes';
import { extractErrorMessage } from '../../utils/errorHandler';
import './VoiceAssistantWidget.css';

const CAPABILITY_GROUPS = [
  {
    id: 'tasks',
    icon: CheckSquare,
    title: 'Tasks & Deadlines',
    desc: 'Read, create, update, or soft-delete tasks with preview confirm.',
    commands: ['Show my tasks today', 'Create task site visit for tomorrow']
  },
  {
    id: 'projects',
    icon: FolderKanban,
    title: 'Projects & Status',
    desc: 'Filter active, pending, or completed studio projects live.',
    commands: ['Show pending projects', 'Open projects']
  },
  {
    id: 'notes',
    icon: StickyNote,
    title: 'Notes & Navigation',
    desc: 'Add sticky notes or jump straight to any Studio page.',
    commands: ['Create sticky note call client', 'Open dashboard']
  },
  {
    id: 'team',
    icon: Users,
    title: 'Directory & Team',
    desc: 'Check seat usage, contacts, vendors, and team members.',
    commands: ['How many seats left', 'Show contacts']
  }
];

const COMMAND_GUIDE = [
  {
    category: 'Navigation (Instant)',
    items: [
      { label: 'Open Dashboard', cmd: 'Open dashboard', note: 'EN / GU: dashboard kholo' },
      { label: 'Open Projects', cmd: 'Open projects', note: 'EN / GU: projects kholo' },
      { label: 'Open Master Task', cmd: 'Open tasks', note: 'EN / GU: tasks kholo' },
      { label: 'Open Team & Seats', cmd: 'Open teams', note: 'Plural & singular supported' },
      { label: 'Open Sticky Notes', cmd: 'Open sticky notes', note: 'Jump to personal/project notes' },
      { label: 'Open Directory', cmd: 'Open directory', note: 'Clients, vendors & partners' },
      { label: 'Open Drawings / RFQ', cmd: 'Open drawings', note: 'Also: open procurement, open settings' }
    ]
  },
  {
    category: 'Tasks (Read & Mutate)',
    items: [
      { label: 'Today’s Tasks', cmd: 'Show my tasks today', note: 'Asia/Kolkata date aware' },
      { label: 'Create Task', cmd: 'Create task site visit for tomorrow', note: 'Editable preview before save' },
      { label: 'Update Status', cmd: 'Mark site visit completed', note: 'Old vs New diff + Undo' }
    ]
  },
  {
    category: 'Sticky Notes (Live Sync)',
    items: [
      { label: 'Quick Note', cmd: 'Add one sticky notes', note: 'Opens editable note preview' },
      { label: 'Titled Note', cmd: 'Create sticky note review marble quote', note: 'Saves straight to Sticky Notes' }
    ]
  },
  {
    category: 'Studio Data & Team',
    items: [
      { label: 'Pending Projects', cmd: 'Show pending projects', note: 'Searches live project list' },
      { label: 'Seat Capacity', cmd: 'How many seats left', note: 'Shows Used / Limit / Available' },
      { label: 'Contacts Lookup', cmd: 'Show contacts', note: 'Searches clients & partners' },
      { label: 'Team List', cmd: 'List team members', note: 'Owner / Admin only' }
    ]
  }
];

const MODE_HINTS = {
  chat: 'Chat mode: read-only data lookup & Q&A. Changes are paused.',
  plan: 'Plan mode: generates a step-by-step plan without saving changes.',
  agent: 'Agent mode: runs live reads and opens Confirm previews for writes.'
};

const getItemId = (item) => item?._id || item?.id || '';

function formatStatus(val) {
  return String(val || 'TODO').replace(/_/g, ' ');
}

/**
 * Safe inline Markdown renderer (**bold**, `code`) — zero dangerouslySetInnerHTML.
 */
function renderInline(text, keyPrefix = 'i') {
  const tokens = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={`${keyPrefix}-c-${idx}`} className="va-inline-code">{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

/**
 * Safe structured Markdown block renderer for professional agent replies.
 * Handles headings, numbered lists (even when compacted inline like "1. ... 2. ..."),
 * bullet lists, bold, inline code, and clean paragraph spacing.
 */
function RichAgentMessage({ text }) {
  // Normalize inline numbered lists ("text 1. **A** ... 2. **B** ...") onto separate lines
  const normalized = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/([.:!?])\s+(\d+\.\s+(?=\*\*|[A-Z]))/g, '$1\n$2')
    .trim();

  const lines = normalized.split('\n');
  const blocks = [];
  let listType = null;
  let listItems = [];

  const flushList = () => {
    if (!listItems.length) return;
    if (listType === 'ol') {
      blocks.push({ type: 'ol', items: listItems });
    } else {
      blocks.push({ type: 'ul', items: listItems });
    }
    listType = null;
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    const hMatch = line.match(/^#{1,4}\s+(.*)$/);

    if (olMatch) {
      if (listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(olMatch[1]);
    } else if (ulMatch) {
      if (listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(ulMatch[1]);
    } else if (hMatch) {
      flushList();
      blocks.push({ type: 'h', content: hMatch[1] });
    } else {
      flushList();
      blocks.push({ type: 'p', content: line });
    }
  }
  flushList();

  return (
    <div className="va-rich-body">
      {blocks.map((block, bIdx) => {
        if (block.type === 'h') {
          return <h4 key={bIdx} className="va-rich-heading">{renderInline(block.content, `h-${bIdx}`)}</h4>;
        }
        if (block.type === 'ol') {
          return (
            <ol key={bIdx} className="va-rich-ol">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInline(item, `ol-${bIdx}-${iIdx}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={bIdx} className="va-rich-ul">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInline(item, `ul-${bIdx}-${iIdx}`)}</li>
              ))}
            </ul>
          );
        }
        return <p key={bIdx} className="va-rich-p">{renderInline(block.content, `p-${bIdx}`)}</p>;
      })}
    </div>
  );
}

export function VoiceAssistantWidget() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [agentMode, setAgentMode] = useState('agent'); // 'chat' | 'plan' | 'agent'
  const [activeView, setActiveView] = useState('chat'); // 'chat' | 'guide' | 'activity'
  const [activityLog, setActivityLog] = useState([]);
  const [lang, setLang] = useState('en-IN'); // 'en-IN' | 'gu-IN'
  const [ttsEnabled, setTtsEnabled] = useState(false); // OFF by default per spec
  const [privacyAccepted, setPrivacyAccepted] = useState(() => {
    try {
      return localStorage.getItem('mm_voice_privacy_ok') === '1';
    } catch {
      return false;
    }
  });

  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const [pendingAction, setPendingAction] = useState(null);
  const [lastUndo, setLastUndo] = useState(null);
  const [projectsCache, setProjectsCache] = useState([]);
  const [backendStatus, setBackendStatus] = useState('checking'); // 'online' | 'offline' | 'checking'
  const [killSwitchActive, setKillSwitchActive] = useState(false);
  const [auditValid, setAuditValid] = useState(null);
  const [navNotice, setNavNotice] = useState('');
  const navNoticeTimerRef = useRef(null);

  const showNavNotice = useCallback((label) => {
    setNavNotice(label);
    if (navNoticeTimerRef.current) window.clearTimeout(navNoticeTimerRef.current);
    navNoticeTimerRef.current = window.setTimeout(() => {
      setNavNotice('');
    }, 4000);
  }, []);

  const bodyEndRef = useRef(null);
  const inputRef = useRef(null);
  const role = String(user?.role || 'MEMBER').toUpperCase();
  const isOwnerOrAdmin = role === 'OWNER' || role === 'ADMIN';

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => {
      bodyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 40);
  }, []);

  const pushMessage = useCallback((msg) => {
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...msg }
    ]);
    scrollToBottom();
  }, [scrollToBottom]);

  const logActivity = useCallback((tool, status, detail = '') => {
    setActivityLog((prev) => [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        tool,
        status,
        detail
      },
      ...prev.slice(0, 29)
    ]);
  }, []);

  const reply = useCallback((text, extra = {}) => {
    pushMessage({ from: 'assistant', text, ...extra });
    if (ttsEnabled && text) {
      agentBackendService
        .synthesizeSpeech({ text, language: lang, user })
        .then((res) => {
          if (res?.audio) {
            new Audio(`data:audio/wav;base64,${res.audio}`).play().catch(() => speakText(text, lang));
          } else {
            speakText(text, lang);
          }
        })
        .catch(() => speakText(text, lang));
    }
  }, [pushMessage, ttsEnabled, lang, user]);

  // Execute parsed tool command via standalone agent-backend (with local fallback)
  const executeCommand = useCallback(async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;

    pushMessage({ from: 'user', text: clean });
    setInputText('');

    let parsed = null;
    let backendActionId = null;

    // 1. Try standalone AI Agent backend (port 5055) first
    try {
      const backendRes = await agentBackendService.sendText({
        text: clean,
        mode: agentMode,
        language: lang,
        user
      });
      setBackendStatus('online');

      if (backendRes.type === 'error') {
        logActivity(backendRes.tool || 'agent-api', 'BLOCKED', backendRes.message);
        reply(backendRes.message, { tone: 'warning' });
        return;
      }

      if (backendRes.type === 'done') {
        setPendingAction(null);
        logActivity('cancel', 'DONE', backendRes.message);
        reply(backendRes.message);
        return;
      }

      if (backendRes.tool === 'greeting' || backendRes.tool === 'ai_reply' || backendRes.tool === 'unknown') {
        logActivity(backendRes.tool, backendRes.tool === 'unknown' ? 'UNMATCHED' : 'OK', clean);
        reply(backendRes.message);
        return;
      }

      if (backendRes.kind === 'plan' && Array.isArray(backendRes.steps)) {
        logActivity(backendRes.tool, 'PLANNED', 'From agent-backend');
        reply(backendRes.message, { kind: 'plan', steps: backendRes.steps });
        return;
      }

      if (backendRes.kind === 'calculation' && backendRes.params?.breakdown) {
        logActivity('calculate', 'OK', backendRes.params.expression || clean);
        reply(backendRes.message, {
          kind: 'stats',
          stats: backendRes.params.breakdown
        });
        return;
      }

      if (backendRes.type === 'preview') {
        backendActionId = backendRes.actionId || null;
      }

      parsed = { tool: backendRes.tool, params: backendRes.params || {} };
    } catch {
      // Seamless fallback to local rule parser if agent-backend is not running
      setBackendStatus('offline');
      parsed = parseVoiceCommand(clean);
    }

    if (parsed.tool === 'cancel') {
      setPendingAction(null);
      reply('Cancelled. Nothing was changed.');
      return;
    }

    if (parsed.tool === 'blocked') {
      reply(parsed.reason, { tone: 'warning' });
      return;
    }

    if (parsed.tool === 'empty' || parsed.tool === 'unknown') {
      if (/^(hi+|hello+|hey+|hlo+|namaste|kem\s*cho|help)\b/i.test(clean)) {
        logActivity('greeting', 'OK', clean);
        reply('Hi! I am your Studio Agent. Ask me: "Show my tasks today", "Show pending projects", "How many seats left", or "Create task site visit for tomorrow".');
        return;
      }
      logActivity('parser', 'UNMATCHED', clean);
      reply('I did not recognize that command. Try one of the quick commands below or type a clear action like "Show my tasks today" or "How many seats left".');
      return;
    }

    const isMutatingTool = ['create_task', 'update_task', 'delete_task'].includes(parsed.tool);

    // JARVIS Chat Mode: block mutating actions
    if (agentMode === 'chat' && isMutatingTool) {
      logActivity(parsed.tool, 'BLOCKED', 'Chat mode is read-only');
      reply('Mutating actions are paused in Chat mode. Switch to Agent mode above to create, update, or delete.', { tone: 'warning' });
      return;
    }

    // JARVIS Plan Mode: show structured plan without touching DB
    if (agentMode === 'plan' && isMutatingTool) {
      logActivity(parsed.tool, 'PLANNED', 'Read-only plan generated');
      const steps =
        parsed.tool === 'create_task'
          ? [
            `Check permission for role: ${role}`,
            `Match project "${parsed.params?.projectHint || 'selected project'}" in company scope`,
            `Show editable preview for task "${parsed.params?.title || 'New task'}"`,
            'Wait for user Confirm click before saving to database'
          ]
          : parsed.tool === 'update_task'
            ? [
              `Check update permission for role: ${role}`,
              `Find task matching "${parsed.params?.query || 'task'}"`,
              'Display old vs new value diff card',
              'Apply update on Confirm and enable Undo'
            ]
            : [
              `Verify Owner/Admin permission (current: ${role})`,
              `Locate task matching "${parsed.params?.query || 'task'}"`,
              'Require explicit red Delete button click (spoken yes blocked)'
            ];
      reply(`Plan for ${parsed.tool.replace('_', ' ')} (no changes made):`, {
        kind: 'plan',
        steps
      });
      return;
    }

    logActivity(parsed.tool, 'START', clean);
    setBusy(true);
    try {
      // 0. Instant Page Navigation — minimize agent so the opened page is clearly visible!
      if (parsed.tool === 'navigate_page' && parsed.params?.path) {
        const label = parsed.params.label || parsed.params.path;
        navigate(parsed.params.path);
        logActivity('navigate_page', 'DONE', label);
        reply(`Opened ${label}.`, {
          link: { label: `Go to ${label}`, to: parsed.params.path }
        });
        setIsOpen(false);
        showNavNotice(`Opened ${label}`);
        return;
      }

      // 0b. Create Sticky Note -> Editable Preview Card
      if (parsed.tool === 'create_note') {
        setPendingAction({
          type: 'create_note',
          backendActionId,
          createdAt: Date.now(),
          fields: {
            title: parsed.params?.title || 'Studio Note',
            content: parsed.params?.content || '',
            color: parsed.params?.color || '#FDF4E3'
          }
        });
        reply('Please review the sticky note preview below and press Confirm to save.');
        return;
      }

      // 0c. Live Morning Briefing / Studio Summary (templates, zero data sent to AI!)
      if (parsed.tool === 'get_summary') {
        const [projRes, taskRes, seatsRes] = await Promise.all([
          projectService.getProjects({ limit: 50 }).catch(() => []),
          taskService.getTasks({ limit: 50 }).catch(() => []),
          teamService.getSeats().catch(() => null)
        ]);
        const projects = Array.isArray(projRes) ? projRes : (projRes?.projects || projRes?.data || projRes?.items || []);
        const tasks = Array.isArray(taskRes) ? taskRes : (taskRes?.tasks || taskRes?.data || taskRes?.items || []);
        const today = getTodayKolkataYmd();
        const activeProjects = projects.filter((p) => String(p.status || '').toUpperCase().includes('PROGRESS')).length;
        const pendingTasks = tasks.filter((t) => !['DONE', 'COMPLETED'].includes(String(t.status || '').toUpperCase())).length;
        const dueToday = tasks.filter((t) => t.dueDate && String(t.dueDate).slice(0, 10) === today).length;
        const seatsUsed = seatsRes?.used ?? seatsRes?.seatsUsed ?? seatsRes?.activeCount ?? 0;
        const seatsLimit = seatsRes?.limit ?? seatsRes?.seatLimit ?? 10;

        logActivity('get_summary', 'OK', `${projects.length} projects · ${pendingTasks} pending tasks`);
        reply(`Studio briefing ready: ${projects.length} total projects (${activeProjects} in progress), ${pendingTasks} pending tasks (${dueToday} due today), and ${Math.max(0, seatsLimit - seatsUsed)} seats available.`, {
          kind: 'stats',
          stats: [
            { label: 'Projects', value: projects.length },
            { label: 'Pending Tasks', value: pendingTasks },
            { label: 'Seats Free', value: Math.max(0, seatsLimit - seatsUsed) }
          ],
          link: { label: 'Open Dashboard', to: ROUTES.DASHBOARD }
        });
        return;
      }

      // 1. Seats / Plan Status
      if (parsed.tool === 'seat_status') {
        const seats = await teamService.getSeats();
        const used = seats?.used ?? seats?.seatsUsed ?? seats?.activeCount ?? 0;
        const limit = seats?.limit ?? seats?.seatLimit ?? 10;
        const remaining = Math.max(0, limit - used);
        reply(`${used} of ${limit} seats used. ${remaining} seat${remaining === 1 ? '' : 's'} remaining.`, {
          kind: 'stats',
          stats: [
            { label: 'Used', value: used },
            { label: 'Limit', value: limit },
            { label: 'Available', value: remaining }
          ],
          link: { label: 'Open Team & Seats', to: ROUTES.TEAM }
        });
        return;
      }

      // 2. Team / Users List (Owner/Admin only)
      if (parsed.tool === 'list_users') {
        if (!isOwnerOrAdmin) {
          reply('Only Owners and Admins can list all team users.', { tone: 'warning' });
          return;
        }
        const res = await teamService.getUsers({ limit: 20 });
        const list = res?.users || [];
        reply(`Found ${list.length} team member${list.length === 1 ? '' : 's'} in your studio.`, {
          kind: 'list',
          heading: 'Team Members',
          countLabel: `${list.length} total`,
          items: list.slice(0, 12).map((u) => ({
            id: getItemId(u),
            title: u.name || u.email,
            meta: u.email && u.name ? u.email : 'Workspace member',
            badge: String(u.role || 'MEMBER').toUpperCase(),
            badgeTone: String(u.role || '').toUpperCase() === 'OWNER' ? 'active' : 'neutral',
            to: ROUTES.TEAM
          })),
          link: { label: 'Open Team', to: ROUTES.TEAM }
        });
        return;
      }

      // 3. Projects Search / Status
      if (parsed.tool === 'find_projects') {
        const res = await projectService.getProjects({ limit: 30 });
        const all = Array.isArray(res) ? res : (res?.projects || res?.data || res?.items || []);
        setProjectsCache(all);

        const q = (parsed.params?.query || '').toLowerCase();
        const filtered = all.filter((p) => {
          const name = String(p.name || p.title || '').toLowerCase();
          const code = String(p.code || '').toLowerCase();
          const status = String(p.status || '').toUpperCase();
          const matchText = !q || name.includes(q) || code.includes(q);
          const matchStatus = !parsed.params?.status ||
            (parsed.params.status === 'TODO' ? status === 'NOT_STARTED' : status.includes(parsed.params.status));
          return matchText && matchStatus;
        });

        const statusTone = (st) => {
          const s = String(st || '').toUpperCase();
          if (s.includes('COMPLETE') || s === 'DONE') return 'success';
          if (s.includes('PROGRESS') || s.includes('ACTIVE')) return 'active';
          if (s.includes('HOLD') || s.includes('REVIEW')) return 'warning';
          return 'neutral';
        };

        reply(`You have ${filtered.length} matching project${filtered.length === 1 ? '' : 's'} in your studio.`, {
          kind: 'list',
          heading: 'Projects',
          countLabel: `${filtered.length} total`,
          items: filtered.slice(0, 10).map((p) => ({
            id: getItemId(p),
            title: p.name || p.title,
            meta: p.code || 'PRJ',
            badge: formatStatus(p.status),
            badgeTone: statusTone(p.status),
            to: `${ROUTES.PROJECTS}/${getItemId(p)}`
          })),
          link: { label: 'Open Projects', to: ROUTES.PROJECTS }
        });
        return;
      }

      // 4. Contacts Lookup
      if (parsed.tool === 'find_contact') {
        const [clientsRes, partnersRes] = await Promise.all([
          directoryService.getClients({ limit: 30 }).catch(() => ({ clients: [] })),
          directoryService.getPartners({ limit: 30 }).catch(() => ({ partners: [] }))
        ]);
        const clients = Array.isArray(clientsRes) ? clientsRes : (clientsRes?.clients || clientsRes?.data || clientsRes?.items || []);
        const partners = Array.isArray(partnersRes) ? partnersRes : (partnersRes?.partners || partnersRes?.data || partnersRes?.items || []);
        const merged = [
          ...clients.map((c) => ({ ...c, _kind: 'Client' })),
          ...partners.map((p) => ({ ...p, _kind: p.category || 'Partner' }))
        ];
        const q = (parsed.params?.query || '').toLowerCase();
        const filtered = merged.filter((item) => {
          if (!q) return true;
          const hay = `${item.name || ''} ${item.companyName || ''} ${item.phone || ''} ${item.email || ''}`.toLowerCase();
          return hay.includes(q);
        });

        reply(`You have ${filtered.length} contact${filtered.length === 1 ? '' : 's'} in your directory.`, {
          kind: 'list',
          heading: 'Contacts',
          countLabel: `${filtered.length} total`,
          items: filtered.slice(0, 10).map((c) => ({
            id: getItemId(c),
            title: c.name || c.companyName || 'Contact',
            meta: c.phone || c.mobile || c.email || 'No contact info added',
            badge: c._kind,
            badgeTone: c._kind === 'Client' ? 'active' : 'neutral',
            to: ROUTES.DIRECTORY
          })),
          link: { label: 'Open Directory', to: ROUTES.DIRECTORY }
        });
        return;
      }

      // 5. Read Tasks
      if (parsed.tool === 'find_tasks') {
        const res = parsed.params?.onlyMine
          ? await taskService.getMyTasks({ limit: 30 })
          : await taskService.getTasks({ limit: 30 });
        const all = Array.isArray(res) ? res : (res?.tasks || res?.data || res?.items || []);
        const today = getTodayKolkataYmd();

        const filtered = all.filter((t) => {
          const st = String(t.status || '').toUpperCase();
          const pr = String(t.priority || '').toUpperCase();
          const dueStr = t.dueDate ? String(t.dueDate).slice(0, 10) : '';
          if (parsed.params?.status === 'TODO' && (st === 'DONE' || st === 'COMPLETED')) return false;
          if (parsed.params?.status === 'DONE' && st !== 'DONE' && st !== 'COMPLETED') return false;
          if (parsed.params?.status === 'IN_PROGRESS' && st !== 'IN_PROGRESS') return false;
          if (parsed.params?.priority && pr !== parsed.params.priority) return false;
          if (parsed.params?.dueYmd && dueStr !== parsed.params.dueYmd) return false;
          return true;
        });

        const dueToday = filtered.filter((t) => t.dueDate && String(t.dueDate).slice(0, 10) === today).length;
        const summary = `${filtered.length} task${filtered.length === 1 ? '' : 's'} found${dueToday > 0 ? ` (${dueToday} due today)` : ''}.`;
        reply(summary, {
          kind: 'list',
          heading: 'Tasks',
          countLabel: `${filtered.length} total`,
          items: filtered.slice(0, 10).map((t) => ({
            id: getItemId(t),
            title: t.title || t.name || 'Untitled task',
            meta: `${t.priority || 'MEDIUM'}${t.dueDate ? ` · Due ${String(t.dueDate).slice(0, 10)}` : ''}`,
            badge: formatStatus(t.status),
            badgeTone: String(t.status || '').toUpperCase().includes('DONE') || String(t.status || '').toUpperCase().includes('COMPLETE')
              ? 'success'
              : String(t.status || '').toUpperCase().includes('PROGRESS')
                ? 'active'
                : 'neutral',
            to: ROUTES.TASKS
          })),
          link: { label: 'Open Master Tasks', to: ROUTES.TASKS }
        });
        return;
      }

      // 6. Create Task -> Preview Card (NEVER auto-saves!)
      if (parsed.tool === 'create_task') {
        const res = await projectService.getProjects({ limit: 50 }).catch(() => []);
        const projs = Array.isArray(res) ? res : (res?.projects || res?.data || res?.items || []);
        setProjectsCache(projs);

        const hint = (parsed.params?.projectHint || '').toLowerCase();
        const matchedProj = hint
          ? projs.find((p) => String(p.name || p.title || '').toLowerCase().includes(hint))
          : projs[0];

        setPendingAction({
          type: 'create_task',
          backendActionId,
          createdAt: Date.now(),
          fields: {
            title: parsed.params?.title || '',
            projectId: getItemId(matchedProj) || '',
            priority: parsed.params?.priority || 'MEDIUM',
            dueDate: parsed.params?.dueDate || ''
          }
        });
        reply('Please review the preview card below and press Confirm to create this task.');
        return;
      }

      // 7. Update Task -> Preview old vs new
      if (parsed.tool === 'update_task') {
        const res = await taskService.getTasks({ limit: 50 });
        const all = Array.isArray(res) ? res : (res?.tasks || res?.data || res?.items || []);
        const q = (parsed.params?.query || '').toLowerCase();
        const match = all.find((t) => String(t.title || t.name || '').toLowerCase().includes(q));
        if (!match) {
          reply(`No task matched "${parsed.params?.query}". Please try a more specific task name.`);
          return;
        }
        setPendingAction({
          type: 'update_task',
          backendActionId,
          createdAt: Date.now(),
          task: match,
          changes: {
            ...(parsed.params?.status ? { status: parsed.params.status } : {}),
            ...(parsed.params?.priority ? { priority: parsed.params.priority } : {})
          },
          previous: {
            status: match.status,
            priority: match.priority
          }
        });
        reply(`Ready to update "${match.title || match.name}". Please confirm the change.`);
        return;
      }

      // 8. Delete Task -> Button-only confirmation (no spoken "yes")
      if (parsed.tool === 'delete_task') {
        if (!isOwnerOrAdmin) {
          reply('Only Owners and Admins can delete tasks via Voice Assistant.', { tone: 'warning' });
          return;
        }
        const res = await taskService.getTasks({ limit: 50 });
        const all = Array.isArray(res) ? res : (res?.tasks || res?.data || res?.items || []);
        const q = (parsed.params?.query || '').toLowerCase();
        const match = all.find((t) => String(t.title || t.name || '').toLowerCase().includes(q));
        if (!match) {
          reply(`No task matched "${parsed.params?.query}".`);
          return;
        }
        setPendingAction({
          type: 'delete_task',
          backendActionId,
          createdAt: Date.now(),
          task: match
        });
        reply('Delete requires pressing the red Delete button below. Spoken confirmation is disabled for safety.', {
          tone: 'warning'
        });
      }
    } catch (err) {
      reply(extractErrorMessage(err, 'Something went wrong while running that command.'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [agentMode, isOwnerOrAdmin, lang, logActivity, navigate, pushMessage, reply, role, showNavNotice, user]);

  const {
    isSupported,
    isListening,
    isTranscribing,
    interimTranscript,
    elapsedSec,
    error: micError,
    setError: setMicError,
    startListening,
    stopListening
  } = useVoiceRecognition({
    lang,
    useSarvam: backendStatus === 'online',
    user,
    onFinalTranscript: (transcript) => {
      setInputText(transcript);
      inputRef.current?.focus();
    }
  });

  // Confirm Pending Action (Create / Update / Delete button-only)
  const handleConfirmPending = async () => {
    if (!pendingAction) return;
    // Enforce 5-minute expiry rule (Section 9.6)
    if (Date.now() - pendingAction.createdAt > 5 * 60 * 1000) {
      setPendingAction(null);
      reply('That preview expired after 5 minutes. Please run the command again.', { tone: 'warning' });
      return;
    }

    setBusy(true);
    try {
      // Verify single-use PendingAction & role permission on agent-backend if created there
      if (pendingAction.backendActionId) {
        await agentBackendService.confirmAction({
          actionId: pendingAction.backendActionId,
          params: pendingAction.type === 'create_task' ? pendingAction.fields : pendingAction.changes,
          user
        });
      }

      if (pendingAction.type === 'create_note') {
        const { title, content, color } = pendingAction.fields;
        if (!title.trim() && !content.trim()) {
          reply('Please enter a note title or content.', { tone: 'warning' });
          setBusy(false);
          return;
        }
        const storageKey = `mm_sticky_notes_${user?.id || user?._id || 'studio'}`;
        let existing = [];
        try {
          existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
          if (!Array.isArray(existing)) existing = [];
        } catch {
          existing = [];
        }
        const newNote = {
          id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: (title || 'Studio Note').trim(),
          content: (content || '').trim(),
          scope: 'personal',
          projectId: '',
          color: color || '#FDF4E3',
          pinned: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        localStorage.setItem(storageKey, JSON.stringify([newNote, ...existing]));
        window.dispatchEvent(new Event('mm_sticky_notes_updated'));
        logActivity('create_note', 'COMPLETE', newNote.title);
        setPendingAction(null);
        reply(`Sticky note "${newNote.title}" added successfully.`, {
          link: { label: 'Open Sticky Notes', to: ROUTES.STICKY_NOTES }
        });
      } else if (pendingAction.type === 'create_task') {
        const { title, projectId, priority, dueDate } = pendingAction.fields;
        if (!title.trim() || !projectId) {
          reply('Task title and project are both required.', { tone: 'warning' });
          setBusy(false);
          return;
        }
        const created = await taskService.createTask({
          title: title.trim(),
          projectId,
          priority,
          dueDate: dueDate || undefined
        });
        setPendingAction(null);
        reply(`Task "${created?.title || title}" created successfully.`, {
          link: { label: 'View in Master Tasks', to: ROUTES.TASKS }
        });
      } else if (pendingAction.type === 'update_task') {
        const tid = getItemId(pendingAction.task);
        if (pendingAction.changes.status) {
          await taskService.updateTaskStatus(tid, pendingAction.changes.status);
        }
        if (pendingAction.changes.priority) {
          await taskService.updateTask(tid, { priority: pendingAction.changes.priority });
        }
        setLastUndo({
          backendActionId: pendingAction.backendActionId || null,
          taskId: tid,
          title: pendingAction.task.title || pendingAction.task.name,
          previous: pendingAction.previous
        });
        setPendingAction(null);
        reply(`Updated "${pendingAction.task.title || pendingAction.task.name}". You can undo below.`, {
          link: { label: 'Open Master Tasks', to: ROUTES.TASKS }
        });
      } else if (pendingAction.type === 'delete_task') {
        const tid = getItemId(pendingAction.task);
        await taskService.deleteTask(tid);
        logActivity('delete_task', 'COMPLETE', pendingAction.task.title || pendingAction.task.name);
        setPendingAction(null);
        reply(`Task "${pendingAction.task.title || pendingAction.task.name}" deleted.`);
      }
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not complete action.'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!lastUndo) return;
    setBusy(true);
    try {
      if (lastUndo.backendActionId) {
        await agentBackendService.undoAction({
          actionId: lastUndo.backendActionId,
          user
        }).catch(() => { });
      }
      if (lastUndo.previous?.status) {
        await taskService.updateTaskStatus(lastUndo.taskId, lastUndo.previous.status);
      }
      if (lastUndo.previous?.priority) {
        await taskService.updateTask(lastUndo.taskId, { priority: lastUndo.previous.priority });
      }
      reply(`Undid changes to "${lastUndo.title}".`);
      setLastUndo(null);
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not undo last change.'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleClearChat = useCallback(() => {
    setMessages([]);
    setPendingAction(null);
    setLastUndo(null);
    setMicError('');
    agentBackendService.clearChatHistory({ user }).catch(() => { });
  }, [setMicError, user]);

  const handleAcceptPrivacy = () => {
    setPrivacyAccepted(true);
    try {
      localStorage.setItem('mm_voice_privacy_ok', '1');
    } catch {
      // ignore
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim() || busy) return;
    executeCommand(inputText);
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      agentBackendService
        .health()
        .then(() => {
          setBackendStatus('online');
          return agentBackendService.getGovernance({ user }).catch(() => null);
        })
        .then((gov) => {
          if (gov?.governance) {
            setKillSwitchActive(Boolean(gov.governance.killSwitchActive));
          }
          if (typeof gov?.auditIntegrity?.valid === 'boolean') {
            setAuditValid(gov.auditIntegrity.valid);
          }
        })
        .catch(() => setBackendStatus('offline'));
    }
  }, [isOpen, scrollToBottom, user]);

  const handleToggleKillSwitch = async () => {
    try {
      const next = !killSwitchActive;
      const res = await agentBackendService.setKillSwitch({
        active: next,
        reason: next ? 'Paused from Studio Agent Control Centre' : 'Resumed from Control Centre',
        user
      });
      setKillSwitchActive(Boolean(res?.governance?.killSwitchActive));
      logActivity('killswitch', next ? 'BLOCKED' : 'COMPLETE', next ? 'Writes paused' : 'Writes resumed');
      reply(next ? 'Write Kill Switch enabled. Create, update, and delete actions are paused.' : 'Write Kill Switch disabled. Actions resumed.');
    } catch (err) {
      reply(extractErrorMessage(err, 'Only OWNER or ADMIN can toggle the Kill Switch.'), { tone: 'warning' });
    }
  };

  const agentState = isListening ? 'LISTENING' : busy ? 'THINKING' : 'IDLE';
  const greetingText = (() => {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const first = String(user?.name || '').trim().split(/\s+/)[0];
    return first ? `${part}, ${first}.` : `${part}.`;
  })();

  const QUICK_ROWS = [
    { icon: CheckSquare, label: 'Show my tasks today', hint: 'Tasks', cmd: 'Show my tasks today' },
    { icon: FolderKanban, label: 'Show pending projects', hint: 'Projects', cmd: 'Show pending projects' },
    { icon: StickyNote, label: 'Add a sticky note', hint: 'Note', cmd: 'Add one sticky notes' },
    { icon: Users, label: 'How many seats left', hint: 'Team', cmd: 'How many seats left' },
    { icon: Compass, label: 'Open dashboard', hint: 'Navigate', cmd: 'Open dashboard' }
  ];

  // Hairline isometric cube mark — single 1.5px stroke, zero fills/glows
  const HairlineMark = ({ size = 18 }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
      <path d="M12 12l8-4.5" />
      <path d="M12 12v9" />
      <path d="M12 12L4 7.5" />
    </svg>
  );

  const JUMP_CHIPS = [
    { label: 'Projects', cmd: 'Open projects' },
    { label: 'Master Task', cmd: 'Open tasks' },
    { label: 'Team', cmd: 'Open teams' },
    { label: 'Directory', cmd: 'Open directory' },
    { label: 'Settings', cmd: 'Open settings' }
  ];

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        stopListening();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stopListening]);

  const [nowClock, setNowClock] = useState(() => new Date());
  useEffect(() => {
    if (!isOpen) return undefined;
    const id = window.setInterval(() => setNowClock(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const dateLabel = nowClock.toLocaleDateString('en-IN', {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });
  const timeLabel = nowClock.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });
  const userInitial = String(user?.name || user?.email || 'U').trim().charAt(0).toUpperCase();
  const activeAgentCount = 3;
  const pendingCount = pendingAction ? 1 : 0;

  const ORB_PILLS = [
    { icon: CheckSquare, label: "Today's Tasks", cmd: 'Show my tasks today' },
    { icon: FolderKanban, label: 'Pending Projects', cmd: 'Show pending projects' },
    { icon: StickyNote, label: 'Add Note', cmd: 'Add one sticky notes' },
    { icon: Users, label: 'Seat Status', cmd: 'How many seats left' },
    { icon: Compass, label: 'Dashboard', cmd: 'Open dashboard' },
    { icon: Sparkles, label: 'Team List', cmd: 'List team members' }
  ];

  const handleDeclinePending = () => {
    if (!pendingAction) return;
    if (pendingAction.backendActionId) {
      agentBackendService.cancelAction({ actionId: pendingAction.backendActionId, user }).catch(() => {});
    }
    setPendingAction(null);
    reply('Cancelled.');
  };

  return (
    <div className={`va-root ${isOpen ? 'ac-open' : ''}`}>
      {isOpen && (
        <div
          className="ac-backdrop"
          onClick={() => {
            stopListening();
            setIsOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {!isOpen && (
        <div className="va-fab-stack">
          {navNotice && (
            <div className="va-nav-toast" role="status" aria-live="polite">
              <Check size={13} />
              <span>{navNotice}</span>
            </div>
          )}
          <button
            type="button"
            className={`va-fab is-${agentState.toLowerCase()}`}
            onClick={() => {
              setNavNotice('');
              setIsOpen(true);
            }}
            title="Open Studio Agent"
            aria-label="Open Studio Agent"
          >
            <HairlineMark size={16} />
            <span className="va-fab-label">Studio Agent</span>
          </button>
        </div>
      )}

      {isOpen && (
        <section
          className="ac-shell"
          role="dialog"
          aria-modal="true"
          aria-label="Studio AI Agent Control Centre"
        >
          {/* ZONE 1: Slim Icon Rail */}
          <nav className="ac-icon-rail" aria-label="Agent navigation">
            <button
              type="button"
              className="ac-brand-dot"
              onClick={() => setActiveView('chat')}
              title="Studio Agent"
              aria-label="Studio Agent home"
            >
              <HairlineMark size={18} />
            </button>

            <div className="ac-rail-icons">
              <button
                type="button"
                className={activeView === 'chat' ? 'is-active' : ''}
                onClick={() => setActiveView('chat')}
                title="Control Centre"
                aria-label="Control Centre"
              >
                <LayoutGrid size={17} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className={activeView === 'guide' ? 'is-active' : ''}
                onClick={() => setActiveView('guide')}
                title="Commands"
                aria-label="Commands"
              >
                <BookOpen size={17} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className={activeView === 'activity' ? 'is-active' : ''}
                onClick={() => setActiveView('activity')}
                title="Activity Log"
                aria-label="Activity Log"
              >
                <Activity size={17} strokeWidth={1.6} />
              </button>
            </div>

            <div className="ac-rail-bottom">
              <button
                type="button"
                className={ttsEnabled ? 'is-active' : ''}
                onClick={() => setTtsEnabled((v) => !v)}
                title={ttsEnabled ? 'Spoken reply ON' : 'Spoken reply OFF'}
                aria-label="Toggle spoken reply"
              >
                {ttsEnabled ? <Volume2 size={16} strokeWidth={1.6} /> : <VolumeX size={16} strokeWidth={1.6} />}
              </button>
              <span className="ac-avatar" title={user?.name || 'User'}>{userInitial}</span>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setIsOpen(false);
                }}
                title="Close (Esc)"
                aria-label="Close Studio Agent"
              >
                <X size={16} strokeWidth={1.6} />
              </button>
            </div>
          </nav>

          {/* ZONE 2: Live Agent Cards Feed */}
          <aside className="ac-feed" aria-label="Active agents feed">
            {/* Live Pending Action Card */}
            {pendingAction && (
              <div className="ac-card is-pending">
                <div className="ac-card-head">
                  <span className="ac-agent-badge is-amber">
                    <CheckSquare size={15} />
                  </span>
                  <div className="ac-card-title">
                    <strong>Action Agent</strong>
                    <span>Awaiting approval</span>
                  </div>
                  <span className="ac-status-pill is-pending">Pending</span>
                </div>

                <p className="ac-card-question">
                  {pendingAction.type === 'create_note' && 'Save this sticky note?'}
                  {pendingAction.type === 'create_task' && 'Create this task?'}
                  {pendingAction.type === 'update_task' && 'Apply this task update?'}
                  {pendingAction.type === 'delete_task' && 'Delete this task?'}
                </p>

                <div className="ac-pending-preview">
                  <strong>
                    {pendingAction.type === 'create_note' && (pendingAction.fields?.title || 'Studio Note')}
                    {pendingAction.type === 'create_task' && (pendingAction.fields?.title || 'New Task')}
                    {(pendingAction.type === 'update_task' || pendingAction.type === 'delete_task') && (pendingAction.task?.title || pendingAction.task?.name || 'Task')}
                  </strong>
                  <span>
                    {pendingAction.type === 'create_note' && (pendingAction.fields?.content || 'Personal sticky note')}
                    {pendingAction.type === 'create_task' && `Priority ${pendingAction.fields?.priority || 'MEDIUM'}`}
                    {pendingAction.type === 'update_task' && 'Review diff and confirm'}
                    {pendingAction.type === 'delete_task' && 'Button confirmation required'}
                  </span>
                </div>

                <div className="ac-card-actions">
                  <button
                    type="button"
                    className={pendingAction.type === 'delete_task' ? 'ac-btn-danger' : 'ac-btn-confirm'}
                    disabled={busy}
                    onClick={handleConfirmPending}
                  >
                    {pendingAction.type === 'delete_task' ? 'Delete' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    className="ac-btn-decline"
                    disabled={busy}
                    onClick={handleDeclinePending}
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {/* Task Agent Card */}
            <div className="ac-card">
              <div className="ac-card-head">
                <span className="ac-agent-badge is-sand">
                  <CheckSquare size={15} />
                </span>
                <div className="ac-card-title">
                  <strong>Task Agent</strong>
                  <span>Deliverables & deadlines</span>
                </div>
                <span className="ac-status-pill is-ready">Ready</span>
              </div>
              <p className="ac-card-meta">Reads, creates, and updates studio tasks with preview approval.</p>
              <button type="button" className="ac-card-link" onClick={() => { setActiveView('chat'); executeCommand('Show my tasks today'); }}>
                Show today&apos;s tasks
              </button>
            </div>

            {/* Project Agent Card */}
            <div className="ac-card">
              <div className="ac-card-head">
                <span className="ac-agent-badge is-sage">
                  <FolderKanban size={15} />
                </span>
                <div className="ac-card-title">
                  <strong>Project Agent</strong>
                  <span>Portfolio & status</span>
                </div>
                <span className="ac-status-pill is-live">Active</span>
              </div>
              <p className="ac-card-meta">Filters active and pending projects across your studio.</p>
              <button type="button" className="ac-card-link" onClick={() => { setActiveView('chat'); executeCommand('Show pending projects'); }}>
                View pending projects
              </button>
            </div>

            {/* Notes & Navigation Agent Card */}
            <div className="ac-card">
              <div className="ac-card-head">
                <span className="ac-agent-badge is-taupe">
                  <StickyNote size={15} />
                </span>
                <div className="ac-card-title">
                  <strong>Notes &amp; Nav Agent</strong>
                  <span>Workspace control</span>
                </div>
                <span className="ac-status-pill is-ready">Ready</span>
              </div>
              <p className="ac-card-meta">Creates sticky notes and opens any studio route on command.</p>
              <button type="button" className="ac-card-link" onClick={() => { setActiveView('chat'); executeCommand('Add one sticky notes'); }}>
                Add sticky note
              </button>
            </div>

            {/* Live Activity Snapshot Card */}
            <div className="ac-card ac-card-compact">
              <div className="ac-card-head">
                <div className="ac-card-title">
                  <strong>Recent Activity</strong>
                  <span>{activityLog.length} logged command{activityLog.length === 1 ? '' : 's'}</span>
                </div>
                <button type="button" className="ac-mini-link" onClick={() => setActiveView('activity')}>
                  View all
                </button>
              </div>
              {activityLog.slice(0, 2).map((entry) => (
                <div key={entry.id} className="ac-feed-log-row">
                  <span>{entry.tool}</span>
                  <small>{entry.time}</small>
                </div>
              ))}
            </div>
          </aside>

          {/* ZONE 3: Spacious Right AI Stage */}
          <div className="ac-stage">
            <header className="ac-stage-top">
              <div>
                <h2 className="ac-greeting">{greetingText}</h2>
                <span className="ac-subline">
                  {activeAgentCount} agents active, {pendingCount} pending action
                </span>
              </div>
              <div className="ac-clock">
                <strong>{dateLabel}</strong>
                <span>{timeLabel}</span>
              </div>
            </header>

            <div className="ac-stage-body">

          {/* First-use Privacy Notice (Section 12.2) */}
          {!privacyAccepted && (
            <div className="va-privacy-card">
              <div className="va-privacy-head">
                <ShieldCheck size={15} />
                <strong>Privacy notice</strong>
              </div>
              <p>
                Chrome/Edge sends voice audio to the browser&apos;s speech service to convert it to text. Our server never stores audio. Do not speak passwords or bank details. Typing always works.
              </p>
              <button type="button" className="va-btn-primary" onClick={handleAcceptPrivacy}>
                I understand
              </button>
            </div>
          )}

          {/* Conversation Body, Command Guide, OR Live Activity Log */}
          {activeView === 'guide' ? (
            <div className="va-body">
              <div className="va-guide-wrap">
                {COMMAND_GUIDE.map((section) => (
                  <div key={section.category} className="va-guide-section">
                    <h4 className="va-guide-heading">{section.category}</h4>
                    <div className="va-guide-list">
                      {section.items.map((item) => (
                        <div key={item.cmd} className="va-guide-row">
                          <div className="va-guide-copy">
                            <strong>{item.label}</strong>
                            <span>&ldquo;{item.cmd}&rdquo; · {item.note}</span>
                          </div>
                          <button
                            type="button"
                            className="va-try-btn"
                            onClick={() => {
                              setActiveView('chat');
                              executeCommand(item.cmd);
                            }}
                          >
                            <Play size={11} /> Try
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : activeView === 'activity' ? (
            <div className="va-body">
              <div className="ac-gov-bar">
                <div className="ac-gov-meta">
                  <span className={`ac-gov-badge ${auditValid === false ? 'is-err' : 'is-ok'}`}>
                    <ShieldCheck size={12} />
                    {auditValid === false ? 'Audit warning' : 'Audit chain verified'}
                  </span>
                </div>
                {isOwnerOrAdmin && backendStatus === 'online' && (
                  <button
                    type="button"
                    className={`ac-kill-btn ${killSwitchActive ? 'is-active' : ''}`}
                    onClick={handleToggleKillSwitch}
                  >
                    {killSwitchActive ? 'Resume Writes' : 'Pause Writes'}
                  </button>
                )}
              </div>
              {activityLog.length === 0 ? (
                <p className="va-welcome-text">No tool activity yet. Run a command in Console to inspect live logs.</p>
              ) : (
                <div className="va-activity-list">
                  {activityLog.map((entry) => (
                    <div key={entry.id} className="va-activity-row">
                      <div className="va-activity-top">
                        <strong>{entry.tool}</strong>
                        <span className={`va-activity-status is-${entry.status.toLowerCase()}`}>{entry.status}</span>
                      </div>
                      <span className="va-activity-meta">{entry.time}{entry.detail ? ` · ${entry.detail}` : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="va-body">
              {messages.length === 0 && (
                <div className="ac-orb-hero">
                  <div className={`ac-orb ${isListening ? 'is-listening' : busy ? 'is-thinking' : ''}`} aria-hidden="true">
                    <span className="ac-orb-halo" />
                    <span className="ac-orb-ring r1" />
                    <span className="ac-orb-ring r2" />
                    <span className="ac-orb-core">
                      <span className="ac-orb-dots">
                        <i /><i /><i />
                      </span>
                    </span>
                  </div>

                  <h3 className="ac-ready-title">
                    {isListening ? 'Listening…' : isTranscribing ? 'Transcribing…' : busy ? 'Working…' : 'AI is ready'}
                  </h3>
                  <p className="ac-ready-sub">
                    Waiting for your instructions or voice command
                  </p>

                  <div className="ac-pill-grid">
                    {ORB_PILLS.map((pill) => {
                      const Icon = pill.icon;
                      return (
                        <button
                          key={pill.cmd}
                          type="button"
                          className="ac-pill-btn"
                          onClick={() => executeCommand(pill.cmd)}
                        >
                          <Icon size={13} strokeWidth={1.7} />
                          <span>{pill.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`va-msg is-${m.from} ${m.tone ? `tone-${m.tone}` : ''}`}>
                  {m.from === 'assistant' ? (
                    <RichAgentMessage text={m.text} />
                  ) : (
                    <p className="va-msg-text">{m.text}</p>
                  )}

                  {m.kind === 'plan' && Array.isArray(m.steps) && (
                    <ol className="va-plan-list">
                      {m.steps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ol>
                  )}

                  {m.kind === 'stats' && Array.isArray(m.stats) && (
                    <div className="va-stats-row">
                      {m.stats.map((s) => (
                        <div key={s.label} className="va-stat-box">
                          <span className="va-stat-label">{s.label}</span>
                          <strong className="va-stat-val">{s.value}</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.kind === 'list' && Array.isArray(m.items) && m.items.length > 0 && (
                    <div className="va-table-card">
                      <div className="va-table-head">
                        <div className="va-table-title">
                          <strong>{m.heading || 'Results'}</strong>
                          <span>{m.countLabel || `${m.items.length} items`}</span>
                        </div>
                        {m.link && (
                          <button
                            type="button"
                            className="va-table-action"
                            onClick={() => {
                              navigate(m.link.to);
                              setIsOpen(false);
                            }}
                          >
                            {m.link.label} <ExternalLink size={11} />
                          </button>
                        )}
                      </div>
                      <div className="va-table-rows">
                        {m.items.map((item, idx) => (
                          <button
                            key={item.id || item.title}
                            type="button"
                            className="va-table-row"
                            onClick={() => {
                              navigate(item.to);
                              setIsOpen(false);
                            }}
                          >
                            <span className="va-row-idx">{String(idx + 1).padStart(2, '0')}</span>
                            <div className="va-row-main">
                              <span className="va-row-title">{item.title}</span>
                              {item.meta && <span className="va-row-meta">{item.meta}</span>}
                            </div>
                            {item.badge && (
                              <span className={`va-row-badge is-${item.badgeTone || 'neutral'}`}>
                                {item.badge}
                              </span>
                            )}
                            <ArrowUpRight size={13} className="va-row-arrow" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.link && m.kind !== 'list' && (
                    <button
                      type="button"
                      className="va-link-btn"
                      onClick={() => {
                        navigate(m.link.to);
                        setIsOpen(false);
                      }}
                    >
                      {m.link.label} <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              ))}

              {/* Pending Action Preview Card */}
              {pendingAction && (
                <div className={`va-preview-card ${pendingAction.type === 'delete_task' ? 'is-danger' : ''}`}>
                  <div className="va-preview-head">
                    <strong>
                      {pendingAction.type === 'create_note' && 'Preview: Create Sticky Note'}
                      {pendingAction.type === 'create_task' && 'Preview: Create Task'}
                      {pendingAction.type === 'update_task' && 'Preview: Update Task'}
                      {pendingAction.type === 'delete_task' && 'Confirm Delete (Button Only)'}
                    </strong>
                    <span className="va-preview-exp">5 min expiry</span>
                  </div>

                  {pendingAction.type === 'create_note' && (
                    <div className="va-preview-fields">
                      <label>
                        Title
                        <input
                          type="text"
                          value={pendingAction.fields.title}
                          onChange={(e) => setPendingAction((p) => ({
                            ...p,
                            fields: { ...p.fields, title: e.target.value }
                          }))}
                        />
                      </label>
                      <label>
                        Note
                        <input
                          type="text"
                          placeholder="Write note details..."
                          value={pendingAction.fields.content}
                          onChange={(e) => setPendingAction((p) => ({
                            ...p,
                            fields: { ...p.fields, content: e.target.value }
                          }))}
                        />
                      </label>
                    </div>
                  )}

                  {pendingAction.type === 'create_task' && (
                    <div className="va-preview-fields">
                      <label>
                        Title
                        <input
                          type="text"
                          value={pendingAction.fields.title}
                          onChange={(e) => setPendingAction((p) => ({
                            ...p,
                            fields: { ...p.fields, title: e.target.value }
                          }))}
                        />
                      </label>
                      <label>
                        Project
                        <select
                          value={pendingAction.fields.projectId}
                          onChange={(e) => setPendingAction((p) => ({
                            ...p,
                            fields: { ...p.fields, projectId: e.target.value }
                          }))}
                        >
                          <option value="">Select project...</option>
                          {projectsCache.map((pr) => (
                            <option key={getItemId(pr)} value={getItemId(pr)}>
                              {pr.name || pr.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="va-preview-split">
                        <label>
                          Priority
                          <select
                            value={pendingAction.fields.priority}
                            onChange={(e) => setPendingAction((p) => ({
                              ...p,
                              fields: { ...p.fields, priority: e.target.value }
                            }))}
                          >
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                            <option value="URGENT">Urgent</option>
                          </select>
                        </label>
                        <label>
                          Due date
                          <input
                            type="date"
                            value={pendingAction.fields.dueDate}
                            onChange={(e) => setPendingAction((p) => ({
                              ...p,
                              fields: { ...p.fields, dueDate: e.target.value }
                            }))}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {pendingAction.type === 'update_task' && (
                    <div className="va-diff-list">
                      {pendingAction.changes.status && (
                        <div className="va-diff-row">
                          <span>Status</span>
                          <strong>{formatStatus(pendingAction.previous.status)} → {formatStatus(pendingAction.changes.status)}</strong>
                        </div>
                      )}
                      {pendingAction.changes.priority && (
                        <div className="va-diff-row">
                          <span>Priority</span>
                          <strong>{pendingAction.previous.priority || 'MEDIUM'} → {pendingAction.changes.priority}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {pendingAction.type === 'delete_task' && (
                    <p className="va-delete-desc">
                      Delete <strong>{pendingAction.task.title || pendingAction.task.name}</strong>? Spoken &quot;yes&quot; is disabled for safety.
                    </p>
                  )}

                  <div className="va-preview-actions">
                    <button
                      type="button"
                      className="va-btn-ghost"
                      disabled={busy}
                      onClick={() => {
                        if (pendingAction.backendActionId) {
                          agentBackendService.cancelAction({
                            actionId: pendingAction.backendActionId,
                            user
                          }).catch(() => { });
                        }
                        setPendingAction(null);
                        reply('Cancelled.');
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={pendingAction.type === 'delete_task' ? 'va-btn-danger' : 'va-btn-primary'}
                      disabled={busy}
                      onClick={handleConfirmPending}
                    >
                      {pendingAction.type === 'delete_task' ? <Trash2 size={13} /> : <Check size={13} />}
                      <span>{pendingAction.type === 'delete_task' ? 'Delete Task' : 'Confirm'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Undo banner for recent update */}
              {lastUndo && !pendingAction && (
                <div className="va-undo-bar">
                  <span>Updated &quot;{lastUndo.title}&quot;</span>
                  <button type="button" onClick={handleUndo} disabled={busy}>
                    <RotateCcw size={12} /> Undo
                  </button>
                </div>
              )}

              {busy && (
                <div className="va-busy">
                  <Loader2 size={14} className="va-spin" />
                  <span>Working...</span>
                </div>
              )}

              {micError && (
                <div className="va-error-bar">
                  <AlertCircle size={13} />
                  <span>{micError}</span>
                  <button type="button" onClick={() => setMicError('')} aria-label="Dismiss error"><X size={12} /></button>
                </div>
              )}

              <div ref={bodyEndRef} />
            </div>
          )}

              {/* Bottom Composer Card (matching Control Centre reference) */}
              <form className="ac-composer" onSubmit={handleSubmit}>
                <div className={`ac-composer-box ${isListening ? 'is-listening' : ''}`}>
                  <input
                    ref={inputRef}
                    type="text"
                    autoFocus
                    className="ac-composer-input"
                    value={isListening && interimTranscript ? interimTranscript : inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={
                      isTranscribing
                        ? 'Transcribing voice via Sarvam AI…'
                        : isListening
                          ? `Listening (${elapsedSec}s) — click mic to stop`
                          : (lang === 'gu-IN' ? 'ગુજરાતી અથવા English માં લખો...' : 'Ask AI or give instructions..')
                    }
                  />
                  <div className="ac-composer-bar">
                    <div className="ac-composer-left">
                      <span className="ac-core-pill">
                        <span className={`va-status-dot is-${backendStatus}`} aria-hidden="true" />
                        Core Intelligence
                      </span>
                      <div className="ac-mode-mini" role="group" aria-label="Agent mode">
                        {[
                          { id: 'chat', label: 'Chat' },
                          { id: 'plan', label: 'Plan' },
                          { id: 'agent', label: 'Agent' }
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className={agentMode === m.id ? 'is-active' : ''}
                            onClick={() => setAgentMode(m.id)}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ac-composer-right">
                      <button
                        type="button"
                        className="va-lang-pill"
                        onClick={() => setLang((v) => (v === 'en-IN' ? 'gu-IN' : 'en-IN'))}
                        title="Switch voice language"
                      >
                        {lang === 'en-IN' ? 'EN' : 'GU'}
                      </button>
                      {messages.length > 0 && (
                        <button
                          type="button"
                          className="va-icon-btn"
                          onClick={handleClearChat}
                          title="Reset conversation"
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`va-mic-btn ${isListening ? 'is-listening' : ''}`}
                        onClick={() => (isListening ? stopListening() : startListening())}
                        title={!isSupported ? 'Speech API unavailable' : (isListening ? 'Stop recording' : `Speak (${lang})`)}
                        aria-label={isListening ? 'Stop recording' : 'Start recording'}
                      >
                        {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                      </button>
                      <button
                        type="submit"
                        className="va-send-btn"
                        disabled={!inputText.trim() || busy || isListening}
                        aria-label="Send command"
                      >
                        <ArrowUp size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default VoiceAssistantWidget;
