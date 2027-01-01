import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  X,
  Volume2,
  VolumeX,
  Check,
  AlertCircle,
  RotateCcw,
  ShieldCheck,
  CheckSquare,
  FolderKanban,
  StickyNote,
  Users,
  Compass,
  Play,
  ArrowUp,
  LayoutGrid,
  BookOpen,
  Activity,
  BarChart3,
  GitBranch,
  Upload,
  Shield,
  ArrowDown,
  Trash2,
  Plus,
  Sparkles,
  Brain,
  Sliders,
  Maximize2,
  Clock,
  FileText,
  Layers,
  CheckCircle2,
  Send,
  Pin,
  Search,
  MessageSquare,
  Download,
  MoreVertical,
  Pencil
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useVoiceRecognition, speakText, stopSpeaking, unlockTtsAudio, detectLanguageFromText } from '../../hooks/useVoiceRecognition';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import { jarvisService } from '../../services/jarvisService';
import { JarvisMessageRenderer } from './JarvisMessageRenderer';
import { JarvisCrudPreviewCard } from './JarvisCrudPreviewCard';
import { JarvisGuidedCard } from './JarvisGuidedCard';
import { JarvisRolePolicyPanel } from './JarvisRolePolicyPanel';
import { StudioAgentMascot } from './StudioAgentMascot';
import { ROUTES } from '../../constants/routes';
import { extractErrorMessage } from '../../utils/errorHandler';
import './VoiceAssistantWidget.css';

const MAX_CHARS = 3000;
const LANG_CACHE_KEY = 'mm_jarvis_lang';
const VOICE_GENDER_CACHE_KEY = 'mm_jarvis_voice_gender';
const VOICE_GENDER_OPTIONS = [
  { key: 'auto', label: 'Auto' },
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' }
];

const LANG_OPTIONS = [
  { code: 'en-IN', label: 'EN', voiceCode: 'en-IN', placeholder: 'Ask Mayur Mehta AI anything...' },
  { code: 'gu-IN', label: 'GU', voiceCode: 'gu-IN', placeholder: 'ગુજરાતી અથવા English માં લખો...' },
  { code: 'hi-IN', label: 'HI', voiceCode: 'hi-IN', placeholder: 'हिंदी या English में लिखें...' }
];

const DELETED_CHATS_CACHE_KEY = 'mm_jarvis_deleted_chats';

function polishGenericReplies(text, lang = 'en-IN') {
  const s = String(text || '').trim();
  const isGu = String(lang).startsWith('gu');
  const isHi = String(lang).startsWith('hi');

  if (/^I can help with projects,\s*tasks,\s*drawing uploads,\s*approvals/i.test(s)) {
    if (isGu) {
      return 'હું તમને પ્રોજેક્ટ્સ, ટાસ્ક્સ, ડ્રોઇંગ અપલોડ, અપ્રૂવલ્સ, ટીમ યુઝર્સ, લીડ્સ, ક્લાયન્ટ્સ, એનાલિટિક્સ ચાર્ટ્સ અને વર્કફ્લો/ER ડાયાગ્રામ્સમાં મદદ કરી શકું છું. તમે પૂછી શકો છો: "બધા પ્રોજેક્ટ્સ બતાવો", "નવો ટાસ્ક બનાવો", "ડ્રોઇંગ અપલોડ કરો", અથવા "પ્રોજેક્ટ સમરી આપો".';
    }
    if (isHi) {
      return 'मैं आपकी प्रोजेक्ट्स, टास्क, ड्राइंग अपलोड, अप्रूवल्स, टीम यूज़र्स, लीड्स, क्लाइंट्स, एनालिटिक्स चार्ट और वर्कफ़्लो/ER डायग्राम में मदद कर सकता हूँ। आप पूछ सकते हैं: "सभी प्रोजेक्ट्स दिखाओ", "नया टास्क बनाओ", या "प्रोजेक्ट समरी दो"।';
    }
  }

  const noMatch = s.match(/^No accessible (project|task|drawing|client|user|record) matched\s+"?([^".]+)"?\.?$/i);
  if (noMatch) {
    const entity = noMatch[1].toLowerCase();
    const query = noMatch[2];
    if (isGu) {
      const entityGu = { project: 'પ્રોજેક્ટ', task: 'ટાસ્ક', drawing: 'ડ્રોઇંગ', client: 'ક્લાયન્ટ', user: 'યુઝર', record: 'રેકોર્ડ' }[entity] || 'રેકોર્ડ';
      return `"${query}" નામનો કોઈ ${entityGu} મળ્યો નથી. કૃપા કરીને નામ તપાસીને ફરી પ્રયાસ કરો.`;
    }
    if (isHi) {
      const entityHi = { project: 'प्रोजेक्ट', task: 'टास्क', drawing: 'ड्राइंग', client: 'क्लाइंट', user: 'यूज़र', record: 'रिकॉर्ड' }[entity] || 'रिकॉर्ड';
      return `"${query}" नाम का कोई ${entityHi} नहीं मिला। कृपया नाम जांचकर फिर से प्रयास करें।`;
    }
  }

  if (/^Sensitive details are shown on screen\.?$/i.test(s)) {
    if (isGu) return 'સંવેદનશીલ વિગતો સુરક્ષાના કારણોસર ફક્ત સ્ક્રીન પર દર્શાવવામાં આવી છે.';
    if (isHi) return 'संवेदनशील विवरण सुरक्षा कारणों से केवल स्क्रीन पर दिखाया गया है।';
  }

  const match = s.match(/^Found\s+(\d+)\s+matching\s+record\(s\)\.?$/i);
  if (match) {
    const count = Number(match[1]);
    if (isGu) {
      return count === 0
        ? 'તમારી વિનંતી માટે કોઈ મળતો રેકોર્ડ મળ્યો નથી. કૃપા કરીને બીજું નામ કે ફિલ્ટર અજમાવો.'
        : `તમારી વિનંતી માટે ${count} રેકોર્ડ મળ્યા છે. નીચે વિગતો જોઈ શકો છો.`;
    }
    if (isHi) {
      return count === 0
        ? 'आपके अनुरोध के लिए कोई मिलता-जुलता रिकॉर्ड नहीं मिला। कृपया दूसरा नाम या फ़िल्टर आज़माएँ।'
        : `आपके अनुरोध के लिए ${count} रिकॉर्ड मिले हैं। नीचे विवरण देख सकते हैं।`;
    }
    return count === 0
      ? 'No matching records were found for your request. Try a different name or filter.'
      : `I found ${count} matching ${count === 1 ? 'record' : 'records'} for your request. You can review the details below.`;
  }
  return s;
}

function sanitizeAssistantBranding(text, lang = 'en-IN') {
  if (!text) return '';
  const branded = String(text)
    .replace(/\bNexAlliance\s+JARVIS\b/gi, 'Mayur Mehta AI Voice Assistant')
    .replace(/\bNexAlliance\b/gi, 'Mayur Mehta')
    .replace(/\bJARVIS\b/gi, 'Mayur Mehta AI');
  return polishGenericReplies(branded, lang);
}

const COMMAND_GUIDE = [
  {
    category: 'Analytics & Diagrams',
    items: [
      { label: 'Project Summary Charts', cmd: 'give me summary of all project', note: 'KPIs + Animated Charts + Excel' },
      { label: 'Project Workflow', cmd: 'give me project flow', note: 'Interactive Mermaid SVG + Zoom' },
      { label: 'Core ER Diagram', cmd: 'show ER diagram', note: 'Full Studio schema diagram' },
      { label: 'Approval Workflow', cmd: 'show approval workflow', note: 'State lifecycle diagram' }
    ]
  },
  {
    category: 'Full CRUD & Uploads (2-Pass Gemini)',
    items: [
      { label: 'Upload Drawing', cmd: 'upload a drawing', note: 'Opens project dropdown + file uploader' },
      { label: 'Create Project', cmd: 'create a project', note: 'Editable preview → Confirm' },
      { label: 'Create Task', cmd: 'create a task', note: 'Live project dropdown + Confirm' },
      { label: 'Invite Team User', cmd: 'create a user', note: 'OWNER / ADMIN only' },
      { label: 'Smart Update Match', cmd: 'task "testing demo" change priority high', note: 'Cross-entity suggestion if needed' }
    ]
  },
  {
    category: 'Reads, Math & Navigation',
    items: [
      { label: 'List All Projects', cmd: 'give me a projects', note: 'Live MongoDB projects' },
      { label: 'My Tasks Today', cmd: 'show my tasks today', note: 'Live task list' },
      { label: 'Pending Approvals', cmd: 'show pending approvals', note: 'Client approval queue' },
      { label: 'Open Dashboard', cmd: 'open dashboard', note: 'Typo-tolerant auto-minimize' },
      { label: 'GST Calculator', cmd: '18% GST on 50000', note: '₹50,000 + ₹9,000 = ₹59,000' },
      { label: 'Seat Status', cmd: 'how many seats left', note: 'Used / Limit / Available' }
    ]
  }
];

const AGENT_HINT = 'Agent mode: 2-Pass Gemini Brain with Preview + Confirm, Uploads, Charts & Diagrams.';
const AGENT_PERSONAS = [
  {
    id: 'studio',
    name: 'Studio Agent',
    subtitle: 'Architectural workflow, CRUD previews, charts, and workspace actions across your studio.',
    icon: Sparkles,
    starter: 'give me summary of all project'
  },
  {
    id: 'task',
    name: 'Task Agent',
    subtitle: 'Create, filter, and update deliverables, priorities, and deadlines with preview approval.',
    icon: CheckSquare,
    starter: 'show my tasks today'
  },
  {
    id: 'project',
    name: 'Project Agent',
    subtitle: 'Portfolio overview, project flows, timelines, and status transitions across commissions.',
    icon: FolderKanban,
    starter: 'give me a projects'
  },
  {
    id: 'analytics',
    name: 'Analytics Agent',
    subtitle: 'KPIs, animated charts, ER/workflow diagrams, and Excel exports from live studio records.',
    icon: BarChart3,
    starter: 'give me project flow'
  },
  {
    id: 'drawings',
    name: 'Drawings Agent',
    subtitle: 'Slot-filling PDF, DWG, and render uploads linked directly to active studio projects.',
    icon: Upload,
    starter: 'upload a drawing'
  }
];
const QUICK_TRIGGERS = [
  { title: "Today's pending tasks", schedule: 'Live · Master Task', cmd: 'show my tasks today', icon: CheckSquare },
  { title: 'Project summary charts', schedule: 'Live · Analytics & Excel', cmd: 'give me summary of all project', icon: BarChart3 },
  { title: 'Pending approvals queue', schedule: 'Live · Client Portal', cmd: 'show pending approvals', icon: ShieldCheck }
];
const getItemId = (item) => item?._id || item?.id || '';

function mapToolToPageLink(tool = '') {
  const t = String(tool).toLowerCase();
  if (t.includes('project')) return { label: 'Open Projects', to: ROUTES.PROJECTS };
  if (t.includes('task')) return { label: 'Open Master Tasks', to: ROUTES.TASKS };
  if (t.includes('drawing')) return { label: 'Open Drawings', to: ROUTES.DRAWINGS };
  if (t.includes('approval')) return { label: 'Open Approvals', to: ROUTES.APPROVALS };
  if (t.includes('client') || t.includes('directory') || t.includes('partner')) return { label: 'Open Directory', to: ROUTES.DIRECTORY };
  if (t.includes('team') || t.includes('seat')) return { label: 'Open Team', to: ROUTES.TEAM };
  if (t.includes('lead')) return { label: 'Open Dashboard', to: ROUTES.DASHBOARD };
  return undefined;
}

function mapToolItemsToRows(tool = '', items = []) {
  const t = String(tool).toLowerCase();
  const basePath = mapToolToPageLink(tool)?.to || ROUTES.DASHBOARD;
  // F-09: No 12-row slice limit — JarvisMessageRenderer paginates 100+ rows at 25/page!
  return items.map((row, idx) => {
    const id = getItemId(row) || `${idx}`;
    const isProj = t.includes('project');
    return {
      id,
      title: row.title || row.name || row.label || row.projectCode || row.taskNo || row.code || `Item ${idx + 1}`,
      meta: [
        row.projectCode || row.taskNo || row.code,
        row.email,
        row.role,
        row.priority,
        row.dueDate ? String(row.dueDate).slice(0, 10) : ''
      ]
        .filter(Boolean)
        .join(' · '),
      badge: row.status ? String(row.status).replace(/_/g, ' ') : '',
      badgeTone: /done|complete|active|approved/i.test(String(row.status || '')) ? 'success' : 'neutral',
      to: isProj && getItemId(row) ? `/projects/${getItemId(row)}` : basePath
    };
  });
}

function HairlineMark({ size = 18 }) {
  return (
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

function RichAgentMessage({ text }) {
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
    blocks.push({ type: listType === 'ol' ? 'ol' : 'ul', items: listItems });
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

export function VoiceAssistantWidget({ mode = 'floating' }) {
  const isPageMode = mode === 'page';
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(isPageMode);
  const [activeView, setActiveView] = useState('chat'); // 'chat' | 'guide' | 'activity' | 'policies'
  const [rightPanelTab, setRightPanelTab] = useState('agent'); // 'agent' | 'settings'
  const [activePersonaId, setActivePersonaId] = useState('studio');
  const [customInstructions, setCustomInstructions] = useState('');
  const [savingInstructions, setSavingInstructions] = useState(false);
  const [historyThreads, setHistoryThreads] = useState([]);
  const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [renamedMap, setRenamedMap] = useState({});
  const [deletedIds, setDeletedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(DELETED_CHATS_CACHE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });
  const [activeDraftId, setActiveDraftId] = useState('');
  const [parkedDrafts, setParkedDrafts] = useState([]);
  const [activeGuidedPayload, setActiveGuidedPayload] = useState(null);
  const [menuThreadId, setMenuThreadId] = useState('');
  const [renamingId, setRenamingId] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [activeThreadId, setActiveThreadId] = useState('');
  const activeThreadIdRef = useRef('');
  const [activityLog, setActivityLog] = useState([]);
  const [confirmDeleteHistoryOpen, setConfirmDeleteHistoryOpen] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [typedReveal, setTypedReveal] = useState(null); // { id, text } — voice replies only

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setSpeakingMsgId(null);
    setTypedReveal(null);
  }, []);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  const upsertThreadMessage = useCallback((threadId, msg, fallbackTitle = '') => {
    if (!threadId || !msg) return;
    const nowIso = new Date().toISOString();
    setHistoryThreads((prev) => {
      const idx = prev.findIndex((t) => t.id === threadId);
      if (idx >= 0) {
        const existing = prev[idx];
        const nextMsgs = [...(existing.messages || []), msg];
        const updated = {
          ...existing,
          updatedAt: nowIso,
          title: existing.title || fallbackTitle || 'New chat',
          messages: nextMsgs
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      }
      const titleBase = fallbackTitle || (msg.from === 'user' ? String(msg.text || '') : 'New chat');
      const created = {
        id: threadId,
        sessionKey: threadId,
        title: titleBase.length > 42 ? `${titleBase.slice(0, 42)}…` : titleBase,
        createdAt: nowIso,
        updatedAt: nowIso,
        messages: [msg]
      };
      return [created, ...prev];
    });
  }, []);
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_CACHE_KEY);
      if (LANG_OPTIONS.some((o) => o.code === saved)) return saved;
    } catch { }
    return 'en-IN';
  });
  const [voiceGender, setVoiceGender] = useState(() => {
    try {
      const saved = localStorage.getItem(VOICE_GENDER_CACHE_KEY);
      if (saved === 'auto' || saved === 'male' || saved === 'female') return saved;
    } catch { }
    return 'auto';
  });
  const detectedSpeakerGenderRef = useRef('');
  const [voiceConsent, setVoiceConsent] = useState(true);
  const [rateLimitSec, setRateLimitSec] = useState(0);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [lastUserCommand, setLastUserCommand] = useState('');
  const policiesDirtyRef = useRef(false);
  const scrollContainerRef = useRef(null);
  const historyLoadedForRef = useRef('');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceStatus, setVoiceStatus] = useState(null);
  const lastInputWasVoiceRef = useRef(false);
  const lastQueryLangRef = useRef('en-IN');
  const [privacyAccepted, setPrivacyAccepted] = useState(() => {
    try {
      return localStorage.getItem('mm_voice_privacy_ok') === '1';
    } catch {
      return false;
    }
  });

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingOp, setPendingOp] = useState(null);
  const [lastUndo, setLastUndo] = useState(null);

  // Live backend state (PRD S-13 & S-15 — all 21 Swagger endpoints wired)
  const [jarvisStatus, setJarvisStatus] = useState('checking'); // 'online' | 'offline' | 'checking'
  const [jarvisConfig, setJarvisConfig] = useState(null);
  const [configDraft, setConfigDraft] = useState({ provider: 'gemini', model: 'gemini-2.5-flash', voiceEnabled: true, dailyLimitPerUser: 100 });
  const [jarvisTools, setJarvisTools] = useState([]);
  const [jarvisRoutes, setJarvisRoutes] = useState([]);
  const [jarvisModules, setJarvisModules] = useState([]);
  const [jarvisApprovals, setJarvisApprovals] = useState([]);
  const [jarvisUsage, setJarvisUsage] = useState(null);
  const [jarvisMemory, setJarvisMemory] = useState([]);
  const [jarvisAudit, setJarvisAudit] = useState([]);
  const [jarvisFeedbackQueue, setJarvisFeedbackQueue] = useState([]);
  const [auditFilterModule, setAuditFilterModule] = useState('all');
  const [auditVerify, setAuditVerify] = useState(null); // { valid, checked, brokenEventId }
  const [jarvisFeedbackMap, setJarvisFeedbackMap] = useState({});
  const [killSwitchActive, setKillSwitchActive] = useState(false);
  const [isBrowserOffline, setIsBrowserOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [unknownOutcomeOp, setUnknownOutcomeOp] = useState(null);
  const [rejectingApprovalId, setRejectingApprovalId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [navNotice, setNavNotice] = useState('');
  const navNoticeTimerRef = useRef(null);
  const bodyEndRef = useRef(null);
  const inputRef = useRef(null);
  const fabRef = useRef(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  const currentUserId = String(user?._id || user?.id || '');

  const role = String(user?.role || 'MEMBER').toUpperCase();
  const isOwnerOrAdmin = ['OWNER', 'ADMIN', 'SUPER_ADMIN'].includes(role);

  const showNavNotice = useCallback((label) => {
    setNavNotice(label);
    if (navNoticeTimerRef.current) window.clearTimeout(navNoticeTimerRef.current);
    navNoticeTimerRef.current = window.setTimeout(() => setNavNotice(''), 4000);
  }, []);

  // F-04 & Guided Drafts: Clear all React message/draft state immediately on user switch / logout
  useEffect(() => {
    stopSpeaking();
    setMessages([]);
    setPendingOp(null);
    setActiveDraftId('');
    setActiveGuidedPayload(null);
    setParkedDrafts([]);
    setHistoryThreads([]);
    setPinnedIds([]);
    setRenamedMap({});
    setDeletedIds([]);
    setLastUndo(null);
    setUnknownOutcomeOp(null);
    historyLoadedForRef.current = '';
  }, [currentUserId]);

  // F-12: Live countdown for 429 RATE_LIMITED (no auto-retry loop)
  useEffect(() => {
    if (rateLimitSec <= 0) return undefined;
    const id = window.setInterval(() => {
      setRateLimitSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rateLimitSec]);

  const scrollToBottom = useCallback((force = false) => {
    if (!force && !isAtBottom) {
      setHasUnreadBelow(true);
      return;
    }
    window.setTimeout(() => {
      bodyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setHasUnreadBelow(false);
    }, 45);
  }, [isAtBottom]);

  const handleStageScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    setIsAtBottom(nearBottom);
    if (nearBottom) setHasUnreadBelow(false);
  }, []);

  const switchView = useCallback((nextView) => {
    if (activeView === 'policies' && nextView !== 'policies' && policiesDirtyRef.current) {
      if (!window.confirm('You have unsaved Role-Tool policy changes. Leave without saving?')) {
        return;
      }
    }
    setActiveView(nextView);
  }, [activeView]);

  const pushMessage = useCallback((msg) => {
    setMessages((prev) => [
      ...prev,
      { id: msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...msg }
    ]);
    scrollToBottom(msg.from === 'user');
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
    const targetLang = extra.detectedLanguage || extra.lang || lastQueryLangRef.current || lang;
    const cleanText = sanitizeAssistantBranding(text, targetLang);
    const msg = {
      id: extra.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      from: 'assistant',
      text: cleanText,
      ...extra
    };
    pushMessage(msg);
    if (activeThreadIdRef.current) {
      upsertThreadMessage(activeThreadIdRef.current, msg);
    }
    // Respect backend `speak` flag & speak ONLY when the user asked via Mic
    const shouldSpeak = extra.speak !== false;
    if (ttsEnabled && lastInputWasVoiceRef.current && shouldSpeak && cleanText) {
      const activeGender = voiceGender === 'auto' ? detectedSpeakerGenderRef.current : voiceGender;
      const textForSpeech = String(extra.spokenText || cleanText).trim();
      const ttsLang = extra.ttsLanguage || extra.detectedLanguage || detectLanguageFromText(textForSpeech, targetLang);
      const units = Array.from(cleanText);
      const revealId = msg.id;
      const scheduleAutoListen = () => {
        const hint = extra.listeningHint;
        if (!hint || !lastInputWasVoiceRef.current || !ttsEnabled) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (hint.needsReadBack === undefined && extra.confirmMode === 'BUTTON_ONLY') return;
        window.setTimeout(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          if (!isOpenRef.current || !voiceConsentRef.current || busyRef.current) return;
          startListeningRef.current?.();
        }, 300);
      };
      setSpeakingMsgId(revealId);
      setTypedReveal({ id: revealId, text: '' });
      speakText(textForSpeech, ttsLang, 1, activeGender, {
        fullText: true,
        onStart: () => {
          setTypedReveal((cur) => (cur?.id === revealId ? { id: revealId, text: units.slice(0, 1).join('') } : cur));
        },
        onProgress: (ratio) => {
          const count = Math.min(units.length, Math.max(1, Math.ceil(units.length * ratio)));
          setTypedReveal((cur) => (cur?.id === revealId ? { id: revealId, text: units.slice(0, count).join('') } : cur));
        },
        onVoiceDisabled: () => {
          setMicError('Voice is paused by Admin. Text chat still works.');
          setTypedReveal((cur) => (cur?.id === revealId ? null : cur));
        },
        onFallback: () => {
          // If TTS fails or uses browser fallback, reveal full text immediately
          setTypedReveal((cur) => (cur?.id === revealId ? null : cur));
        },
        onEnded: () => {
          setSpeakingMsgId((cur) => (cur === revealId ? null : cur));
          setTypedReveal((cur) => (cur?.id === revealId ? null : cur));
          scheduleAutoListen();
        }
      });
    }
  }, [pushMessage, upsertThreadMessage, ttsEnabled, lang, voiceGender]);

  const handleNavigateFromWidget = useCallback((to) => {
    if (to) navigate(to);
    setIsOpen(false);
  }, [navigate]);

  const refreshGovernanceData = useCallback((moduleKeyFilter = auditFilterModule) => {
    jarvisService.getConfig().then((cfg) => {
      setJarvisStatus('online');
      setJarvisConfig(cfg || null);
      if (cfg && typeof cfg === 'object') {
        setConfigDraft({
          provider: cfg.provider || 'gemini',
          model: cfg.model || 'gemini-2.5-flash',
          voiceEnabled: cfg.voiceEnabled !== false,
          dailyLimitPerUser: cfg.dailyLimitPerUser ?? 100
        });
        if (typeof cfg.writesEnabled === 'boolean') {
          setKillSwitchActive(!cfg.writesEnabled);
        }
      }
    }).catch(() => setJarvisStatus('offline'));

    jarvisService.getTools().then(setJarvisTools).catch(() => { });
    jarvisService.getRoutes().then((r) => {
      const list = Array.isArray(r) ? r : Object.entries(r || {}).map(([key, val]) => (typeof val === 'string' ? { key, path: val, label: key } : { key, ...val }));
      setJarvisRoutes(list);
    }).catch(() => { });
    jarvisService.getModules().then(setJarvisModules).catch(() => { });
    jarvisService.getApprovals().then(setJarvisApprovals).catch(() => { });
    jarvisService.getUsage().then(setJarvisUsage).catch(() => { });
    jarvisService.getPreferences().then((prefs) => {
      if (!prefs || typeof prefs !== 'object') return;
      if (prefs.language && LANG_OPTIONS.some((o) => o.code === String(prefs.language))) {
        setLang(String(prefs.language));
        try { localStorage.setItem(LANG_CACHE_KEY, String(prefs.language)); } catch { }
      }
      if (prefs.voiceGender && ['auto', 'male', 'female'].includes(String(prefs.voiceGender))) {
        setVoiceGender(String(prefs.voiceGender));
        try { localStorage.setItem(VOICE_GENDER_CACHE_KEY, String(prefs.voiceGender)); } catch { }
      }
      if (typeof prefs.instructions === 'string') {
        setCustomInstructions(prefs.instructions);
      }
      if (typeof prefs.voiceEnabled === 'boolean') {
        setTtsEnabled(prefs.voiceEnabled);
      }
    }).catch(() => { });
    jarvisService.getMemory().then((list) => {
      setJarvisMemory(list);
      const langPref = list.find((m) => (m.key || m.name) === 'language');
      if (langPref?.value && LANG_OPTIONS.some((o) => o.code === String(langPref.value))) {
        setLang(String(langPref.value));
        try { localStorage.setItem(LANG_CACHE_KEY, String(langPref.value)); } catch { }
      }
      const vgPref = list.find((m) => (m.key || m.name) === 'voiceGender');
      if (vgPref?.value && ['auto', 'male', 'female'].includes(String(vgPref.value))) {
        setVoiceGender(String(vgPref.value));
        try { localStorage.setItem(VOICE_GENDER_CACHE_KEY, String(vgPref.value)); } catch { }
      }
      const consentPref = list.find((m) => (m.key || m.name) === 'voiceConsent');
      if (consentPref !== undefined) {
        setVoiceConsent(String(consentPref.value) !== 'false');
      }
      const instrPref = list.find((m) => (m.key || m.name) === 'instructions');
      if (instrPref?.value !== undefined) {
        setCustomInstructions(String(instrPref.value || ''));
      }
      const pinPref = list.find((m) => (m.key || m.name) === 'pinnedChats');
      if (pinPref?.value) {
        try {
          const parsed = typeof pinPref.value === 'string' ? JSON.parse(pinPref.value) : pinPref.value;
          if (Array.isArray(parsed)) setPinnedIds(parsed.map(String));
        } catch { }
      }
      const renamePref = list.find((m) => (m.key || m.name) === 'renamedChats');
      if (renamePref?.value) {
        try {
          const parsed = typeof renamePref.value === 'string' ? JSON.parse(renamePref.value) : renamePref.value;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) setRenamedMap(parsed);
        } catch { }
      }
      const deletePref = list.find((m) => (m.key || m.name) === 'deletedChats');
      if (deletePref?.value) {
        try {
          const parsed = typeof deletePref.value === 'string' ? JSON.parse(deletePref.value) : deletePref.value;
          if (Array.isArray(parsed)) {
            setDeletedIds((prev) => {
              const merged = Array.from(new Set([...prev, ...parsed.map(String)]));
              try { localStorage.setItem(DELETED_CHATS_CACHE_KEY, JSON.stringify(merged)); } catch { }
              return merged;
            });
          }
        } catch { }
      }
    }).catch(() => { });
    jarvisService.getDrafts().then((drafts) => {
      if (Array.isArray(drafts)) setParkedDrafts(drafts);
    }).catch(() => { });
    jarvisService.getVoiceStatus().then((vs) => {
      if (vs) {
        setVoiceStatus(vs);
        if (typeof vs.consentValid === 'boolean') {
          setVoiceConsent(vs.consentValid);
        }
      }
    }).catch(() => { });
    jarvisService.verifyAudit().then(setAuditVerify).catch(() => { });
    jarvisService.getAudit({ page: 1, limit: 25, moduleKey: moduleKeyFilter }).then((a) => setJarvisAudit(a.events || [])).catch(() => { });
    if (isOwnerOrAdmin) {
      jarvisService.listFeedback({ status: 'open', page: 1, limit: 20 }).then((fb) => {
        const list = Array.isArray(fb) ? fb : (fb?.items || fb?.feedback || fb?.data || []);
        setJarvisFeedbackQueue(list);
      }).catch(() => { });
    }
  }, [auditFilterModule, isOwnerOrAdmin]);

  // 100% Backend-Driven Dispatcher (Golden Rule: NO client-side keyword/fuzzy pre-routing!)
  const executeCommand = useCallback(async (rawText, opts = {}) => {
    const clean = String(rawText || '').trim();
    if (!clean && !opts.selectedOption) return;
    lastInputWasVoiceRef.current = Boolean(opts.fromVoice);
    if (!opts.fromVoice) stopSpeaking();
    if (clean.length > MAX_CHARS) {
      reply(`Message exceeds the ${MAX_CHARS.toLocaleString('en-IN')} character limit. Please shorten it before sending.`, { tone: 'warning' });
      return;
    }
    if (rateLimitSec > 0) {
      reply(`Rate limit active — please wait ${rateLimitSec}s before sending again.`, { tone: 'warning' });
      return;
    }
    if (isBrowserOffline) {
      reply('You appear to be offline. Your draft was kept — reconnect and press Send again.', { tone: 'warning' });
      return;
    }
    setLastUserCommand(clean);

    const history = messages.slice(-6).map((m) => ({
      role: m.from === 'assistant' ? 'assistant' : 'user',
      content: String(m.text || '').slice(0, 400)
    }));

    // Ensure every new chat gets its own unique sidebar thread; existing selected thread keeps all follow-up turns
    let threadId = activeThreadIdRef.current;
    if (!threadId) {
      threadId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      activeThreadIdRef.current = threadId;
      setActiveThreadId(threadId);
    }
    const userMsg = {
      id: `${Date.now()}_u_${Math.random().toString(36).slice(2, 5)}`,
      from: 'user',
      text: clean
    };
    // Show the user's question IMMEDIATELY, clear composer, THEN show Thinking card (ChatGPT / Claude UX)
    pushMessage(userMsg);
    upsertThreadMessage(threadId, userMsg, clean);
    setInputText('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setBusy(true);
    scrollToBottom(true);

    try {
      const detectedLang = opts.detectedLanguage || detectLanguageFromText(clean, lang);
      lastQueryLangRef.current = detectedLang;
      const isServerConvId = /^[a-f0-9]{24}$/i.test(String(threadId || ''));
      const voiceMeta = lastInputWasVoiceRef.current
        ? {
          voiceUsed: true,
          sttConfidence: typeof opts.sttConfidence === 'number' ? opts.sttConfidence : null,
          readBackDone: Boolean(opts.readBackDone)
        }
        : undefined;
      const res = await jarvisService.chat({
        message: clean,
        mode: 'agent',
        language: opts.detectedLanguage || (clean ? 'auto' : detectedLang),
        history,
        sessionId: threadId,
        conversationId: isServerConvId ? threadId : undefined,
        draftId: opts.draftId || activeDraftId || undefined,
        selectedOption: opts.selectedOption || undefined,
        guided: true,
        voiceMeta
      });
      // CRITICAL: Sync the real MongoDB conversationId returned by backend so all follow-up
      // voice & text turns stay in the SAME chat until user explicitly clicks "+ New chat"!
      const serverConvId = res?.conversationId ? String(res.conversationId) : '';
      if (serverConvId && serverConvId !== threadId) {
        const oldThreadId = threadId;
        threadId = serverConvId;
        activeThreadIdRef.current = serverConvId;
        setActiveThreadId(serverConvId);
        setHistoryThreads((prev) => {
          const oldIdx = prev.findIndex((t) => t.id === oldThreadId);
          if (oldIdx < 0) return prev;
          const oldThread = prev[oldIdx];
          const existingIdx = prev.findIndex((t) => t.id === serverConvId);
          const migrated = {
            ...oldThread,
            id: serverConvId,
            sessionKey: serverConvId,
            title: oldThread.title || res?.conversationTitle || 'New chat'
          };
          if (existingIdx >= 0) {
            const existing = prev[existingIdx];
            const merged = {
              ...existing,
              messages: [...(existing.messages || []), ...(oldThread.messages || [])],
              updatedAt: migrated.updatedAt || existing.updatedAt
            };
            return [merged, ...prev.filter((_, i) => i !== oldIdx && i !== existingIdx)];
          }
          return prev.map((t, i) => (i === oldIdx ? migrated : t));
        });
      }
      setJarvisStatus('online');
      if (res?.unfinishedDraft && (res.unfinishedDraft.id || res.unfinishedDraft._id)) {
        const ud = res.unfinishedDraft;
        const udId = ud.id || ud._id;
        setParkedDrafts((prev) =>
          prev.some((d) => (d.id || d._id) === udId) ? prev : [ud, ...prev.slice(0, 2)]
        );
      }
      const replyMeta = {
        id: res?.messageId,
        tool: res?.tool,
        moduleKey: res?.moduleKey,
        speak: res?.speak,
        spokenText: res?.spokenText,
        detectedLanguage: res?.detectedLanguage,
        ttsLanguage: res?.ttsLanguage,
        listeningHint: res?.listeningHint,
        confirmMode: res?.confirmMode
      };
      if (res?.detectedLanguage) {
        lastQueryLangRef.current = res.detectedLanguage;
      }
      logActivity(
        res?.tool || 'jarvis',
        res?.source === 'gemini' ? 'AI' : res?.source === 'policy' ? 'BLOCKED' : 'OK',
        clean
      );

      switch (String(res?.type || 'ANSWER').toUpperCase()) {
        case 'QUESTION':
        case 'OPTIONAL_OFFER':
        case 'REVIEW':
          if (res.draftId) setActiveDraftId(String(res.draftId));
          setActiveGuidedPayload(res);
          reply(res.question || res.text || res.reply || 'Please provide the requested details below.', replyMeta);
          break;

        case 'UPLOAD_FORM':
          reply(res.reply || 'Select a project and attach your drawing file below.', {
            ...replyMeta,
            kind: 'upload_form',
            uploadPayload: res.data || {}
          });
          break;

        case 'CLARIFICATION':
          if (res.draftId || res.choices) {
            if (res.draftId) setActiveDraftId(String(res.draftId));
            setActiveGuidedPayload(res);
            reply(res.question || res.text || res.reply || 'Please choose an option below:', replyMeta);
          } else {
            reply(res.reply || 'Please choose an option below:', {
              ...replyMeta,
              kind: 'clarification',
              candidates: Array.isArray(res.candidates) ? res.candidates : []
            });
          }
          break;

        case 'CONFIRM_REQUIRED':
          if (res.operation) {
            setPendingOp(res.operation);
          }
          reply(res.reply || 'Please review the preview below and confirm.', replyMeta);
          break;

        case 'ANALYTICS': {
          const a = res.data || {};
          reply(res.reply || a.summaryText || 'Analysis ready.', {
            ...replyMeta,
            kind: 'analytics',
            title: a.title || 'Studio Analysis',
            summaryText: a.summaryText || '',
            highlights: Array.isArray(a.highlights) ? a.highlights : [],
            kpis: Array.isArray(a.kpis) ? a.kpis : [],
            charts: Array.isArray(a.charts) ? a.charts : undefined,
            link: a.link,
            exportFilename: a.exportFilename || 'JARVIS_Analysis'
          });
          break;
        }

        case 'DIAGRAM': {
          const d = res.data || {};
          reply(res.reply || d.description || 'Diagram generated.', {
            ...replyMeta,
            kind: 'diagram',
            title: d.title || 'Workflow Diagram',
            diagramKind: d.diagramKind || 'flowchart',
            description: d.description || '',
            mermaidCode: d.mermaidCode || d.mermaid || '',
            relatedLinks: Array.isArray(d.relatedLinks) ? d.relatedLinks : []
          });
          break;
        }

        case 'PLAN':
          reply(res.reply || 'Here is the proposed plan:', {
            ...replyMeta,
            kind: 'plan',
            steps: Array.isArray(res.steps) ? res.steps : []
          });
          break;

        case 'RESULT':
          if (res.data?.action === 'NAVIGATE' && res.data?.path) {
            const label = res.data.label || res.data.path;
            reply(res.reply || `Opened ${label}.`, {
              ...replyMeta,
              link: { label: `Go to ${label}`, to: res.data.path }
            });
            navigate(res.data.path);
            showNavNotice(`Opened ${label}`);
            setIsOpen(false);
          } else if (res.data?.action === 'STATS') {
            reply(res.reply || res.data.summary || res.data.heading || 'Stats ready.', {
              ...replyMeta,
              kind: 'stats',
              stats: Array.isArray(res.data.stats) ? res.data.stats : [],
              link: res.data.link
            });
          } else if (Array.isArray(res.data?.items)) {
            reply(res.reply || `Found ${res.data.count ?? res.data.items.length} records.`, {
              ...replyMeta,
              kind: 'list',
              heading: res.data.heading || 'Results',
              countLabel: `${res.data.count ?? res.data.items.length} total`,
              items: mapToolItemsToRows(res.tool, res.data.items),
              link: mapToolToPageLink(res.tool)
            });
          } else {
            reply(res.reply || 'Done.', replyMeta);
          }
          break;

        default:
          reply(res?.reply || res?.message || 'Done.', replyMeta);
      }
    } catch (err) {
      setInputText((prev) => prev || clean);
      const status = err?.response?.status;
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code || '';
      if (status === 429 || errCode === 'RATE_LIMITED') {
        const retryAfterRaw = err?.response?.headers?.['retry-after'] || err?.response?.data?.retryAfter;
        const waitSec = Math.max(5, Math.min(120, Number(retryAfterRaw) || 30));
        setRateLimitSec(waitSec);
        reply(`Too many requests (429). Please retry in **${waitSec}s**. No automatic retry will run.`, { tone: 'warning' });
      } else if (errCode === 'JARVIS_MODULE_DISABLED') {
        reply('This module pack is currently disabled for your company. Ask an admin to enable it in Activity → Module Packs.', { tone: 'info' });
      } else if (errCode === 'JARVIS_KILL_SWITCH_ACTIVE') {
        setKillSwitchActive(true);
        reply('Writes are paused by the Kill Switch. Reads, charts, and diagrams still work.', { tone: 'warning' });
      } else if (errCode === 'PERMISSION_DENIED' || status === 403) {
        reply('Not permitted for your role. Contact your studio owner if you need access.', { tone: 'warning' });
      } else if (status === 401) {
        reply('Session expired — please log in again. Your typed draft was kept.', { tone: 'warning' });
      } else if (!err?.response) {
        setJarvisStatus('offline');
        reply('Assistant unavailable or offline. Your typed draft was kept — try again shortly.', { tone: 'error' });
      } else {
        setJarvisStatus('online');
        reply(extractErrorMessage(err, 'Could not complete request. Your draft was kept.'), { tone: 'error' });
      }
      logActivity('jarvis.chat', 'ERROR', `${errCode || status || 'ERR'}: ${extractErrorMessage(err, 'Request failed')}`);
    } finally {
      setBusy(false);
    }
  }, [isBrowserOffline, lang, logActivity, messages, navigate, pushMessage, rateLimitSec, reply, scrollToBottom, showNavNotice]);

  // Smart cross-entity / ambiguous candidate click handler
  const handleSelectCandidate = useCallback((c) => {
    if (!c) return;
    if (c.command) {
      executeCommand(c.command);
      return;
    }
    const entity = String(c.entity || 'record').toLowerCase();
    const label = c.label || c.title || c.id;
    const p = c.params || {};
    if (p.priority) {
      executeCommand(`Update ${entity} "${label}" priority to ${p.priority}`);
    } else if (p.status) {
      executeCommand(`Update ${entity} "${label}" status to ${p.status}`);
    } else {
      executeCommand(`Update ${entity} "${label}"`);
    }
  }, [executeCommand]);

  const handleConfirmOperation = useCallback(async (operation, formValues, typedConfirm) => {
    if (!operation) return;
    if (operation.expiresAt && new Date(operation.expiresAt).getTime() < Date.now()) {
      reply('That preview expired. Press Refresh review to get a fresh expiry timer.', { tone: 'warning' });
      return;
    }
    setBusy(true);
    try {
      const out = await jarvisService.confirmOperation({
        id: operation.id || operation.operationId,
        decision: 'CONFIRM',
        params: formValues,
        ...(typedConfirm ? { typedConfirm } : {}),
        idempotencyKey: operation.idempotencyKey
      });
      logActivity(operation.toolName || 'jarvis.confirm', 'COMPLETE', operation.title || operation.entity || 'Confirmed');
      setPendingOp(null);
      if (out?.undoSnapshot) setLastUndo(out.undoSnapshot);
      reply(out?.reply || out?.message || 'Done!', out?.link ? { link: out.link } : {});
      refreshGovernanceData();
    } catch (err) {
      const status = err?.response?.status;
      const errCode = err?.response?.data?.error?.code || err?.response?.data?.code || '';
      const isTimeout = err?.code === 'ECONNABORTED' || /timeout/i.test(String(err?.message || ''));
      if (isTimeout) {
        setUnknownOutcomeOp(operation);
        setPendingOp(null);
        logActivity(operation.toolName || 'jarvis.confirm', 'UNKNOWN', 'Timed out — check status');
        reply('Outcome unknown after request timeout. Do NOT retry blindly — click **Check Status** below to verify.', { tone: 'warning' });
      } else if (errCode === 'JARVIS_CONFIRM_EXPIRED' || status === 410) {
        setPendingOp(null);
        reply('That preview expired after 5 minutes. Click **Preview again** below to generate a fresh preview.', {
          tone: 'warning',
          kind: lastUserCommand ? 'options' : undefined,
          options: lastUserCommand ? [{ label: 'Preview again', command: lastUserCommand }] : []
        });
      } else if (errCode === 'VERSION_CONFLICT' || errCode === 'INVALID_STATE_TRANSITION' || status === 409) {
        setPendingOp(null);
        reply('This record changed or was already processed in another tab. Run your command again for a fresh preview.', {
          tone: 'warning',
          kind: lastUserCommand ? 'options' : undefined,
          options: lastUserCommand ? [{ label: 'Refresh preview', command: lastUserCommand }] : []
        });
      } else if (errCode === 'JARVIS_KILL_SWITCH_ACTIVE') {
        setKillSwitchActive(true);
        reply('Writes are paused by Kill Switch. Nothing was executed.', { tone: 'warning' });
      } else if (errCode === 'PERMISSION_DENIED' || status === 403) {
        reply('Not permitted for your role. Nothing was changed.', { tone: 'warning' });
      } else {
        reply(extractErrorMessage(err, 'Could not complete operation.'), { tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  }, [logActivity, refreshGovernanceData, reply]);

  const handleCancelOperation = useCallback(async (operation) => {
    if (!operation) return;
    const id = operation.id || operation.operationId;
    if (id) {
      jarvisService.confirmOperation({ id, decision: 'REJECT', idempotencyKey: operation.idempotencyKey }).catch(() => { });
    }
    logActivity(operation.toolName || 'jarvis.cancel', 'CANCELLED', operation.title || '');
    setPendingOp(null);
    reply('Cancelled. Nothing was changed.');
  }, [logActivity, reply]);

  const handleUndo = useCallback(async () => {
    if (!lastUndo) return;
    setBusy(true);
    try {
      const opId = lastUndo.operationId || lastUndo.id;
      if (opId) {
        try {
          await jarvisService.undoOperation(opId);
          logActivity('undo', 'COMPLETE', lastUndo.title || opId);
          reply(`Undid changes to "${lastUndo.title || 'record'}".`);
          setLastUndo(null);
          return;
        } catch {
          // Fall back to direct record rollback if server undo is unavailable
        }
      }
      const entity = String(lastUndo.entity || '').toLowerCase();
      if (entity === 'project') {
        if (lastUndo.previous?.status) await projectService.updateProjectStatus(lastUndo.recordId, { status: lastUndo.previous.status });
        if (lastUndo.previous?.priority) await projectService.updateProject(lastUndo.recordId, { priority: lastUndo.previous.priority });
      } else if (lastUndo.recordId || lastUndo.taskId) {
        const tid = lastUndo.recordId || lastUndo.taskId;
        if (lastUndo.previous?.status) await taskService.updateTaskStatus(tid, lastUndo.previous.status);
        if (lastUndo.previous?.priority) await taskService.updateTask(tid, { priority: lastUndo.previous.priority });
      }
      logActivity('undo', 'COMPLETE', lastUndo.title || '');
      reply(`Undid changes to "${lastUndo.title || 'record'}".`);
      setLastUndo(null);
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not undo last change.'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [lastUndo, logActivity, reply]);

  const executeCommandRef = useRef(null);
  const busyRef = useRef(false);
  const rateLimitSecRef = useRef(0);
  const isOpenRef = useRef(false);
  const voiceConsentRef = useRef(true);
  const startListeningRef = useRef(null);

  useEffect(() => {
    executeCommandRef.current = executeCommand;
    busyRef.current = busy;
    rateLimitSecRef.current = rateLimitSec;
    isOpenRef.current = isOpen;
    voiceConsentRef.current = voiceConsent;
  }, [executeCommand, busy, rateLimitSec, isOpen, voiceConsent]);

  const {
    isSupported,
    isListening,
    isTranscribing,
    interimTranscript,
    elapsedSec,
    error: micError,
    setError: setMicError,
    startListening,
    stopListening,
    cancelListening
  } = useVoiceRecognition({
    lang: (LANG_OPTIONS.find((o) => o.code === lang)?.voiceCode) || 'en-IN',
    useSarvam: Boolean(voiceStatus?.providers?.sarvamConfigured),
    onTranscribe: jarvisService.transcribeSpeech,
    user,
    onFinalTranscript: async (transcript, meta) => {
      if (meta?.detectedGender === 'male' || meta?.detectedGender === 'female') {
        detectedSpeakerGenderRef.current = meta.detectedGender;
      }
      const finalText = String(transcript || '').trim();
      if (!finalText) return;
      console.info(
        `[JARVIS STT] Delivered transcript via ${meta?.sttProvider || 'browser'} (detectedLanguage=${meta?.detectedLanguage || 'auto'})`
      );
      // Avoid duplicate sends if a request is already in flight or rate-limited
      if (busyRef.current || rateLimitSecRef.current > 0) {
        setInputText(finalText);
        inputRef.current?.focus();
        return;
      }
      // Send spoken transcript IMMEDIATELY to AI agent with detected language & confidence (voiceMeta)
      await executeCommandRef.current?.(finalText, {
        fromVoice: true,
        detectedLanguage: meta?.detectedLanguage,
        sttConfidence: meta?.confidence
      });
    }
  });

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // F-11: Immediately stop recording if tab/window loses visibility
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && isListening) stopListening();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isListening, stopListening]);

  // F-04: On-demand loader for 90-day private server-side chat history (keeps initial screen clean with mascot hero)
  const handleLoadHistory = useCallback(async () => {
    try {
      const { items } = await jarvisService.getHistory({ page: 1, limit: 50 });
      if (!Array.isArray(items) || !items.length) {
        reply('No previous chat history found.');
        return;
      }
      const seen = new Set();
      const hydrated = [];
      for (const row of items) {
        const id = String(row?._id || row?.id || '');
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        hydrated.push({
          id: id || `hist_${hydrated.length}`,
          from: row.role === 'user' ? 'user' : 'assistant',
          text: row.role === 'user'
            ? String(row.content || row.text || row.message || '')
            : sanitizeAssistantBranding(String(row.content || row.text || row.message || '')),
          tool: row.tool,
          moduleKey: row.moduleKey
        });
      }
      setMessages(hydrated);
      switchView('chat');
      scrollToBottom(true);
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not load chat history.'), { tone: 'error' });
    }
  }, [reply, scrollToBottom, switchView]);

  // Load server Conversations first (GET /jarvis/conversations); fallback to grouped history
  const refreshHistoryThreads = useCallback(() => {
    const loadServerConversations = async () => {
      try {
        const list = await jarvisService.listConversations();
        if (Array.isArray(list) && list.length > 0) {
          const normalized = list
            .map((c) => ({
              id: String(c?._id || c?.id || ''),
              sessionKey: String(c?._id || c?.id || ''),
              title: String(c?.title || 'Conversation'),
              pinned: Boolean(c?.pinned),
              createdAt: c?.createdAt || null,
              updatedAt: c?.updatedAt || c?.lastMessageAt || c?.createdAt || null,
              messages: Array.isArray(c?.messages) ? c.messages : [],
              messageCount: Number(c?.messageCount ?? (Array.isArray(c?.messages) ? c.messages.length : 0))
            }))
            .filter((c) => c.id);
          if (normalized.length > 0) {
            setHistoryThreads(normalized);
            return normalized.length;
          }
        }
      } catch {
        // Fallback to /jarvis/history grouping below
      }

      const first = await jarvisService.getHistory({ page: 1, limit: 200 });
      let items = Array.isArray(first?.items) ? [...first.items] : [];
      if (items.length >= 200) {
        try {
          const second = await jarvisService.getHistory({ page: 2, limit: 200 });
          if (Array.isArray(second?.items) && second.items.length > 0) {
            items = items.concat(second.items);
          }
        } catch {
          // keep page 1 results
        }
      }
      if (!Array.isArray(items) || !items.length) {
        setHistoryThreads([]);
        return 0;
      }
      // Deduplicate by _id/id if pages overlapped
      const seenIds = new Set();
      const unique = [];
      for (const row of items) {
        const key = String(row?._id || row?.id || '');
        if (key && seenIds.has(key)) continue;
        if (key) seenIds.add(key);
        unique.push(row);
      }

      // Sort chronologically oldest -> newest so multi-turn grouping is accurate
      const sorted = unique.sort((a, b) => {
        const ta = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
        return ta - tb;
      });

      const SESSION_GAP_MS = 15 * 60 * 1000;
      const GREETING_RE = /^(hi+|hey+|hello+|hy+|yo+|namaste|good\s*(morning|afternoon|evening|night)|kem\s*cho)[!.?,\s]*$/i;
      const groups = [];
      let current = null;
      let lastTs = 0;

      for (let i = 0; i < sorted.length; i += 1) {
        const row = sorted[i];
        const text = String(row?.content || row?.text || row?.message || '').trim();
        if (!text) continue;
        const from = row?.role === 'user' ? 'user' : 'assistant';
        const ts = row?.createdAt ? new Date(row.createdAt).getTime() : 0;
        const rowSession = row?.conversationId || row?.sessionId || row?.threadId || '';
        const shouldStartNew =
          !current ||
          (rowSession && current.sessionKey && rowSession !== current.sessionKey && (!ts || !lastTs || Math.abs(ts - lastTs) > SESSION_GAP_MS)) ||
          (!rowSession && ts && lastTs && Math.abs(ts - lastTs) > SESSION_GAP_MS);

        if (shouldStartNew) {
          current = {
            id: String(rowSession || row?._id || row?.id || `conv_${i}`),
            sessionKey: rowSession || '',
            title: '',
            firstGreeting: '',
            createdAt: row?.createdAt || null,
            updatedAt: row?.createdAt || null,
            messages: []
          };
          groups.push(current);
        }

        if (from === 'user') {
          if (GREETING_RE.test(text)) {
            if (!current.firstGreeting) current.firstGreeting = text;
          } else if (!current.title) {
            current.title = text.length > 42 ? `${text.slice(0, 42)}…` : text;
          }
        }
        current.messages.push({
          id: String(row?._id || row?.id || `m_${i}`),
          from,
          text: from === 'assistant' ? sanitizeAssistantBranding(text) : text,
          tool: row?.tool,
          moduleKey: row?.moduleKey
        });
        if (row?.createdAt) current.updatedAt = row.createdAt;
        if (ts) lastTs = ts;
      }

      const cleaned = groups
        .filter((g) => g.messages.length > 0)
        .map((g) => ({
          id: g.id,
          sessionKey: g.sessionKey,
          createdAt: g.createdAt,
          updatedAt: g.updatedAt,
          messages: g.messages,
          title: g.title || g.firstGreeting || g.messages[0]?.text?.slice(0, 42) || 'Conversation'
        }))
        .reverse();

      setHistoryThreads(cleaned);
      return cleaned.length;
    };

    return loadServerConversations().catch(() => 0);
  }, []);

  const handleRefreshPanel = useCallback(async () => {
    if (isRefreshingHistory) return;
    setIsRefreshingHistory(true);
    setMenuThreadId('');
    setConfirmDeleteId('');
    const startedAt = Date.now();
    try {
      refreshGovernanceData();
      const tasks = [refreshHistoryThreads()];
      if (typeof jarvisService.listDrafts === 'function') {
        tasks.push(
          jarvisService.listDrafts()
            .then((list) => {
              if (Array.isArray(list)) setParkedDrafts(list);
            })
            .catch(() => { })
        );
      }
      await Promise.allSettled(tasks);
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 450) {
        await new Promise((resolve) => setTimeout(resolve, 450 - elapsed));
      }
      setIsRefreshingHistory(false);
    }
  }, [isRefreshingHistory, refreshGovernanceData, refreshHistoryThreads]);

  const handleTogglePin = useCallback((threadId, e) => {
    if (e) e.stopPropagation();
    setPinnedIds((prev) => {
      const nextPinned = !prev.includes(threadId);
      const next = nextPinned ? [threadId, ...prev] : prev.filter((id) => id !== threadId);
      jarvisService.updateConversation(threadId, { pinned: nextPinned }).catch(() => { });
      jarvisService.savePreference('pinnedChats', JSON.stringify(next)).catch(() => { });
      return next;
    });
    setMenuThreadId('');
  }, []);

  const handleStartRename = useCallback((thread, e) => {
    if (e) e.stopPropagation();
    setMenuThreadId('');
    setConfirmDeleteId('');
    setRenamingId(thread.id);
    setRenameDraft(String(renamedMap[thread.id] || thread.title || ''));
  }, [renamedMap]);

  const handleSaveRename = useCallback((threadId) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      const safeTitle = trimmed.slice(0, 60);
      jarvisService.updateConversation(threadId, { title: safeTitle }).catch(() => { });
      setRenamedMap((prev) => {
        const next = { ...prev, [threadId]: safeTitle };
        jarvisService.savePreference('renamedChats', JSON.stringify(next)).catch(() => { });
        return next;
      });
    }
    setRenamingId('');
    setRenameDraft('');
  }, [renameDraft]);

  const handleExportThread = useCallback(async (thread, e) => {
    if (e) e.stopPropagation();
    setMenuThreadId('');
    const displayTitle = String(renamedMap[thread.id] || thread.title || 'Conversation');
    const slug = displayTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chat';
    const stamp = new Date().toISOString().slice(0, 10);
    // Prefer server-side PII-masked export if conversation exists on server
    try {
      const serverBlob = await jarvisService.exportConversation(thread.id, 'md');
      if (serverBlob && serverBlob.size > 0) {
        const url = URL.createObjectURL(serverBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-${stamp}.md`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // Fallback to client-side Markdown export
    }
    const lines = [
      `# ${displayTitle}`,
      `Exported: ${new Date().toLocaleString()}`,
      ''
    ];
    for (const msg of thread.messages || []) {
      const role = msg.from === 'user' ? 'You' : 'Mayur Mehta AI Voice Assistant';
      lines.push(`## ${role}`);
      lines.push(String(msg.text || msg.reply || '').trim() || '(no text)');
      if (msg.diagram?.mermaidCode) {
        lines.push('', '```mermaid', msg.diagram.mermaidCode, '```');
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-${stamp}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [renamedMap]);

  const handleDeleteThread = useCallback((threadId, e) => {
    if (e) e.stopPropagation();
    jarvisService.deleteConversation(threadId).catch(() => { });
    setHistoryThreads((prev) => prev.filter((t) => t.id !== threadId));
    setDeletedIds((prev) => {
      const next = prev.includes(threadId) ? prev : [...prev, threadId];
      try { localStorage.setItem(DELETED_CHATS_CACHE_KEY, JSON.stringify(next)); } catch { }
      jarvisService.savePreference('deletedChats', JSON.stringify(next)).catch(() => { });
      return next;
    });
    setPinnedIds((prev) => {
      if (!prev.includes(threadId)) return prev;
      const next = prev.filter((id) => id !== threadId);
      jarvisService.savePreference('pinnedChats', JSON.stringify(next)).catch(() => { });
      return next;
    });
    if (activeThreadId === threadId) {
      setActiveThreadId('');
      setMessages([]);
      setPendingOp(null);
    }
    setConfirmDeleteId('');
    setMenuThreadId('');
  }, [activeThreadId]);

  useEffect(() => {
    if (!menuThreadId) return undefined;
    const closeMenu = () => {
      setMenuThreadId('');
      setConfirmDeleteId('');
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') closeMenu();
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuThreadId]);

  const handleOpenThread = useCallback(async (thread) => {
    activeThreadIdRef.current = thread.id;
    setActiveThreadId(thread.id);
    setPendingOp(null);
    switchView('chat');
    if (Array.isArray(thread.messages) && thread.messages.length > 0) {
      setMessages(thread.messages);
      scrollToBottom(true);
      return;
    }
    try {
      const serverMsgs = await jarvisService.getConversationMessages(thread.id);
      if (Array.isArray(serverMsgs) && serverMsgs.length > 0) {
        const mapped = serverMsgs.map((row, idx) => {
          const from = row?.role === 'user' ? 'user' : 'assistant';
          const rawText = String(row?.content || row?.text || row?.message || '').trim();
          return {
            id: String(row?._id || row?.id || `${thread.id}_m_${idx}`),
            from,
            text: from === 'assistant' ? sanitizeAssistantBranding(rawText, lang) : rawText,
            tool: row?.tool,
            moduleKey: row?.moduleKey
          };
        });
        setMessages(mapped);
        scrollToBottom(true);
        return;
      }
    } catch {
      // Fallback to thread title
    }
    setMessages([{ id: `${thread.id}_u`, from: 'user', text: thread.title }]);
    scrollToBottom(true);
  }, [lang, scrollToBottom, switchView]);

  // Refresh governance, status & sidebar history threads when opened (keeps center hero clean!)
  useEffect(() => {
    if (!isOpen) return;
    refreshGovernanceData();
    refreshHistoryThreads();
    historyLoadedForRef.current = currentUserId || 'anon';
  }, [currentUserId, isOpen, refreshGovernanceData, refreshHistoryThreads]);

  useEffect(() => {
    const onOnline = () => setIsBrowserOffline(false);
    const onOffline = () => setIsBrowserOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen || isPageMode) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        stopListening();
        setIsOpen(false);
        window.requestAnimationFrame(() => fabRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPageMode, stopListening]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const id = window.setInterval(() => setNowClock(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const handleToggleKillSwitch = async (moduleKey) => {
    try {
      const targetWritesEnabled = moduleKey
        ? !(jarvisModules.find((m) => m.key === moduleKey)?.writesEnabled !== false)
        : killSwitchActive;
      await jarvisService.setKillSwitch(targetWritesEnabled, moduleKey);
      if (!moduleKey) setKillSwitchActive(!targetWritesEnabled);
      logActivity(
        moduleKey ? `killswitch.${moduleKey}` : 'killswitch.global',
        targetWritesEnabled ? 'COMPLETE' : 'BLOCKED',
        targetWritesEnabled ? 'Writes resumed' : 'Writes paused'
      );
      reply(
        moduleKey
          ? `Module "${moduleKey.toUpperCase()}" writes ${targetWritesEnabled ? 'resumed' : 'paused'}.`
          : `Global JARVIS writes ${targetWritesEnabled ? 'resumed' : 'paused'}.`
      );
      refreshGovernanceData();
    } catch (err) {
      reply(extractErrorMessage(err, 'Only OWNER or ADMIN can toggle Kill Switch.'), { tone: 'warning' });
    }
  };

  const handleModuleAction = async (modKey, action) => {
    const label = String(modKey).toUpperCase();
    const impact =
      action === 'disable'
        ? `${label} tools will be disabled for all users immediately. Continue?`
        : action === 'rollback'
          ? `Rollback ${label} pack to its previous approved version?`
          : `Enable ${label} module pack for your company?`;
    if (!window.confirm(impact)) return;
    try {
      if (action === 'enable') await jarvisService.enableModule(modKey, true);
      if (action === 'disable') await jarvisService.disableModule(modKey);
      if (action === 'rollback') await jarvisService.rollbackModule(modKey);
      logActivity(`module.${modKey}`, 'COMPLETE', action);
      // F-07: Immediately refresh allowed tools so widget reflects pack change
      jarvisService.getTools().then(setJarvisTools).catch(() => { });
      refreshGovernanceData();
    } catch (err) {
      reply(extractErrorMessage(err, `Could not ${action} module ${modKey}.`), { tone: 'error' });
    }
  };

  const handleApprovalDecision = async (approvalId, decision, reason) => {
    if (decision === 'REJECT' && !String(reason || '').trim()) {
      reply('Please enter a short reason before rejecting an approval.', { tone: 'warning' });
      return;
    }
    setBusy(true);
    try {
      await jarvisService.decideApproval(approvalId, decision, reason);
      setJarvisApprovals((prev) => prev.filter((a) => getItemId(a) !== approvalId));
      setRejectingApprovalId(null);
      setRejectReason('');
      logActivity('jarvis.approval', decision === 'CONFIRM' ? 'COMPLETE' : 'CANCELLED', approvalId);
      reply(decision === 'CONFIRM' ? 'Approval confirmed.' : 'Approval rejected.');
      refreshGovernanceData();
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not process approval decision.'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMemory = async (memKey) => {
    if (!window.confirm(`Delete saved preference/memory "${memKey}"?`)) return;
    try {
      await jarvisService.deleteMemory(memKey);
      setJarvisMemory((prev) => prev.filter((m) => (m.key || m.id) !== memKey));
      logActivity('jarvis.memory', 'COMPLETE', `Deleted ${memKey}`);
      reply(`Deleted memory entry "${memKey}".`);
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not delete memory entry.'), { tone: 'error' });
    }
  };

  const handleToggleVoiceConsent = async () => {
    const next = !voiceConsent;
    setVoiceConsent(next);
    try {
      await jarvisService.saveVoiceConsent({ agreed: next, voiceLanguage: lang, speed: 1, version: '1.0' });
      jarvisService.savePreference('voiceConsent', next ? 'true' : 'false').catch(() => { });
      logActivity('privacy.voiceConsent', 'COMPLETE', next ? 'Enabled' : 'Disabled');
      reply(next ? 'Voice consent enabled.' : 'Voice consent disabled — microphone input is paused.');
    } catch (err) {
      setVoiceConsent(!next);
      reply(extractErrorMessage(err, 'Could not update voice consent.'), { tone: 'error' });
    }
  };

  const handleDeleteServerHistory = () => {
    setConfirmDeleteHistoryOpen(true);
  };

  const confirmDeleteServerHistory = async () => {
    if (deletingHistory) return;
    setDeletingHistory(true);
    try {
      await jarvisService.clearHistory();
      setMessages([]);
      setHistoryThreads([]);
      activeThreadIdRef.current = '';
      setActiveThreadId('');
      setPendingOp(null);
      setLastUndo(null);
      setConfirmDeleteHistoryOpen(false);
      logActivity('jarvis.history', 'COMPLETE', 'Deleted all');
      reply('Your server-side chat history has been deleted.');
    } catch (err) {
      setConfirmDeleteHistoryOpen(false);
      reply(extractErrorMessage(err, 'Could not delete chat history.'), { tone: 'error' });
    } finally {
      setDeletingHistory(false);
    }
  };

  const handleJarvisFeedback = (msgOrId, rating, extra = {}) => {
    const messageId = typeof msgOrId === 'object' ? msgOrId?.id : msgOrId;
    const tool = typeof msgOrId === 'object' ? msgOrId?.tool : undefined;
    const moduleKey = typeof msgOrId === 'object' ? msgOrId?.moduleKey : undefined;
    setJarvisFeedbackMap((prev) => ({ ...prev, [messageId]: rating }));
    jarvisService.submitFeedback({ rating, messageId, tool, moduleKey, ...extra }).catch(() => { });
  };

  const handleCheckOperationStatus = async (operation) => {
    const id = operation?.id || operation?.operationId;
    if (!id) return;
    try {
      const statusRes = await jarvisService.getOperation(id);
      const st = statusRes?.status || 'unknown';
      logActivity('operation.status', 'OK', `${id}: ${st}`);
      reply(`Operation status: **${String(st).toUpperCase()}**.`);
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not fetch operation status.'), { tone: 'error' });
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      const updated = await jarvisService.updateConfig({
        provider: configDraft.provider,
        model: configDraft.model,
        voiceEnabled: Boolean(configDraft.voiceEnabled),
        dailyLimitPerUser: Number(configDraft.dailyLimitPerUser) || 100
      });
      setJarvisConfig(updated);
      logActivity('jarvis.config', 'COMPLETE', `${configDraft.provider}/${configDraft.model}`);
      reply('JARVIS company config saved.');
      refreshGovernanceData();
    } catch (err) {
      reply(extractErrorMessage(err, 'Only OWNER or ADMIN can update config.'), { tone: 'error' });
    }
  };

  const handleClearChat = useCallback(() => {
    activeThreadIdRef.current = '';
    setActiveThreadId('');
    setMessages([]);
    setPendingOp(null);
    setLastUndo(null);
    setMicError('');
  }, [setMicError]);

  const handleSaveInstructions = async () => {
    setSavingInstructions(true);
    const trimmed = customInstructions.trim();
    try {
      await Promise.allSettled([
        jarvisService.savePreferences({
          language: lang,
          instructions: trimmed,
          voiceGender
        }),
        jarvisService.savePreference('instructions', trimmed)
      ]);
      logActivity('jarvis.memory', 'COMPLETE', 'Saved instructions');
      reply('Agent instructions saved to your preferences.');
      refreshGovernanceData();
    } catch (err) {
      reply(extractErrorMessage(err, 'Could not save instructions.'), { tone: 'error' });
    } finally {
      setSavingInstructions(false);
    }
  };

  const handleAcceptPrivacy = () => {
    setPrivacyAccepted(true);
    setVoiceConsent(true);
    try { localStorage.setItem('mm_voice_privacy_ok', '1'); } catch { }
    jarvisService.saveVoiceConsent({ agreed: true, voiceLanguage: lang, speed: 1, version: '1.0' }).catch(() => { });
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || inputText.length > MAX_CHARS || busy || rateLimitSec > 0) return;
    executeCommand(inputText);
  };

  const cycleLanguage = () => {
    const idx = LANG_OPTIONS.findIndex((o) => o.code === lang);
    const next = LANG_OPTIONS[(idx + 1) % LANG_OPTIONS.length].code;
    setLang(next);
    try { localStorage.setItem(LANG_CACHE_KEY, next); } catch { }
    jarvisService.savePreference('language', next).catch(() => { });
  };

  const handleMicClick = () => {
    unlockTtsAudio();
    if (isListening) {
      stopListening();
      return;
    }
    // If a voice reply is currently playing/typing, stop audio & show full text immediately
    if (speakingMsgId || typedReveal) {
      handleStopSpeaking();
    }
    if (!voiceConsent) {
      setMicError('Voice consent is OFF. Enable it in Activity → Privacy Settings to use the microphone.');
      return;
    }
    startListening();
  };

  const activeLangMeta = LANG_OPTIONS.find((o) => o.code === lang) || LANG_OPTIONS[0];
  const activePersona = AGENT_PERSONAS.find((p) => p.id === activePersonaId) || AGENT_PERSONAS[0];
  const mascotState = isListening ? 'listening' : busy ? 'thinking' : 'idle';
  const totalReq = Number(jarvisUsage?.totalRequests ?? 0);
  const failedReq = Number(jarvisUsage?.failedRequests ?? 0);
  const successPct = totalReq > 0 ? Math.max(5, Math.min(100, Math.round(((totalReq - failedReq) / totalReq) * 100))) : 72;
  const activeBarCount = Math.round((successPct / 100) * 32);
  const connectorRows = [
    { key: 'core', label: 'Core Studio', enabled: jarvisStatus !== 'offline', hint: `${jarvisTools.length || 27} tools` },
    ...(['crm', 'hrm', 'erp'].map((mk) => {
      const found = jarvisModules.find((m) => String(m.key || m.moduleKey || '').toLowerCase() === mk);
      return {
        key: mk,
        label: mk.toUpperCase(),
        enabled: found ? Boolean(found.enabled) : mk === 'crm',
        hint: found?.version ? `v${found.version}` : 'Pack'
      };
    }))
  ];
  const agentState = isListening ? 'LISTENING' : busy ? 'THINKING' : 'IDLE';
  const userFirstName = (user?.name || 'there').trim().split(/\s+/)[0];
  const userInitial = userFirstName.slice(0, 1).toUpperCase() || 'M';
  const hour = nowClock.getHours();
  const greetingText = hour < 12 ? `Good morning, ${userFirstName}.` : hour < 17 ? `Good afternoon, ${userFirstName}.` : `Good evening, ${userFirstName}.`;
  const dateLabel = nowClock.toLocaleDateString('en-IN', { weekday: 'long', month: 'short', day: 'numeric' });
  const timeLabel = nowClock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const ORB_PILLS = [
    { icon: BarChart3, label: 'Project Summary', cmd: 'give me summary of all project' },
    { icon: GitBranch, label: 'Project Flow', cmd: 'give me project flow' },
    { icon: Upload, label: 'Upload Drawing', cmd: 'upload a drawing' },
    { icon: FolderKanban, label: 'List Projects', cmd: 'give me a projects' },
    { icon: CheckSquare, label: 'Create Task', cmd: 'create a task' },
    { icon: Users, label: 'Create User', cmd: 'create a user' }
  ];

  return (
    <div className={`va-root ${isPageMode ? 'sa-page-mode' : ''} ${isOpen ? 'ac-open' : ''}`}>
      {isOpen && !isPageMode && (
        <div
          className="ac-backdrop"
          onClick={() => {
            stopListening();
            setIsOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {!isOpen && !isPageMode && (
        <div className="va-fab-stack">
          {navNotice && (
            <div className="va-nav-toast" role="status" aria-live="polite">
              <Check size={13} />
              <span>{navNotice}</span>
            </div>
          )}
          <button
            ref={fabRef}
            type="button"
            className={`va-fab is-${agentState.toLowerCase()}`}
            onClick={() => {
              setNavNotice('');
              setIsOpen(true);
            }}
            title="Open AI Voice Assistant"
            aria-label="Open AI Voice Assistant"
          >
            <span className="va-fab-icon-badge" aria-hidden="true">
              <Mic size={14} strokeWidth={2} />
            </span>
            <span className="va-fab-label">AI Voice Assistant</span>
            <span className="va-fab-wave" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      )}

      {isOpen && (
        <section
          className={`sa-shell ${isPageMode ? 'is-page' : 'is-modal'}`}
          role={isPageMode ? 'region' : 'dialog'}
          aria-modal={isPageMode ? undefined : 'true'}
          aria-label="Studio AI Agent Workspace"
        >
          {/* ZONE 1: Spacious Center AI Stage (2-Column Layout — no duplicate left sidebar) */}
          <div className="sa-stage">

            <div className="ac-stage-body">
              {!privacyAccepted && (
                <div className="va-privacy-card">
                  <div className="va-privacy-head">
                    <ShieldCheck size={15} />
                    <strong>Privacy notice</strong>
                  </div>
                  <p>
                    All commands run through your authenticated studio JWT on `/api/v1/jarvis/chat`. Writes pause for Preview &amp; Confirm, and Deletes require an explicit button press.
                  </p>
                  <button type="button" className="va-btn-primary" onClick={handleAcceptPrivacy}>Got it</button>
                </div>
              )}

              {parkedDrafts.length > 0 && !activeGuidedPayload && (
                <div className="jg-parked-banner" role="status">
                  <span className="jg-parked-text">
                    <strong>Unfinished:</strong> {parkedDrafts[0].actionLabel || parkedDrafts[0].title || parkedDrafts[0].action || 'Draft'}
                  </span>
                  <div className="jg-parked-actions">
                    <button
                      type="button"
                      className="j-btn-primary"
                      disabled={busy}
                      onClick={async () => {
                        const dId = parkedDrafts[0].id || parkedDrafts[0]._id;
                        if (!dId) return;
                        setBusy(true);
                        try {
                          const res = await jarvisService.resumeDraft(dId);
                          setActiveDraftId(String(dId));
                          if (res?.type) setActiveGuidedPayload(res);
                          setParkedDrafts((prev) => prev.filter((d) => (d.id || d._id) !== dId));
                        } catch (err) {
                          reply(extractErrorMessage(err, 'Could not resume draft.'), { tone: 'error' });
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Continue
                    </button>
                    <button
                      type="button"
                      className="j-btn-ghost"
                      disabled={busy}
                      onClick={async () => {
                        const dId = parkedDrafts[0].id || parkedDrafts[0]._id;
                        if (!dId) return;
                        try { await jarvisService.cancelDraft(dId); } catch { }
                        setParkedDrafts((prev) => prev.filter((d) => (d.id || d._id) !== dId));
                      }}
                    >
                      Discard
                    </button>
                  </div>
                </div>
              )}

              {activeView === 'policies' ? (
                <div className="va-body">
                  <JarvisRolePolicyPanel
                    isOwnerOrAdmin={isOwnerOrAdmin}
                    onDirtyChange={(dirty) => { policiesDirtyRef.current = dirty; }}
                    onSaved={() => {
                      logActivity('jarvis.rolePolicies', 'COMPLETE', 'Saved matrix');
                      refreshGovernanceData();
                    }}
                  />
                </div>
              ) : activeView === 'guide' ? (
                <div className="va-body">
                  {jarvisTools.length > 0 && (
                    <div className="va-guide-section" style={{ marginBottom: 14 }}>
                      <h4 className="va-guide-heading">Allowed Tools ({jarvisTools.length})</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {jarvisTools.map((t, idx) => {
                          const name = typeof t === 'string' ? t : (t.name || t.toolName || t.key || `tool-${idx}`);
                          return (
                            <span key={name} className="j-chip-link" style={{ fontSize: 11, padding: '3px 9px' }}>
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {jarvisRoutes.length > 0 && (
                    <div className="va-guide-section" style={{ marginBottom: 14 }}>
                      <h4 className="va-guide-heading">Synced Routes ({jarvisRoutes.length})</h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {jarvisRoutes.map((r, idx) => {
                          const path = r.path || r.route || '';
                          const label = r.label || r.key || path;
                          if (!path) return null;
                          return (
                            <button
                              key={`${path}-${idx}`}
                              type="button"
                              className="j-chip-link"
                              style={{ fontSize: 11, padding: '4px 9px' }}
                              onClick={() => handleNavigateFromWidget(path)}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="va-guide-list">
                    {COMMAND_GUIDE.map((section) => (
                      <div key={section.category} className="va-guide-section">
                        <h4 className="va-guide-heading">{section.category}</h4>
                        <div className="va-guide-items">
                          {section.items.map((item) => (
                            <div key={item.cmd} className="va-guide-row">
                              <div className="va-guide-meta">
                                <strong>{item.label}</strong>
                                <span>{item.note}</span>
                              </div>
                              <button type="button" className="va-try-btn" onClick={() => { setActiveView('chat'); executeCommand(item.cmd); }}>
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
                  {/* PRD S-13 Audit Integrity + Global Kill Switch */}
                  <div className="ac-gov-bar">
                    <div className="ac-gov-meta">
                      <span className={`ac-gov-badge ${auditVerify?.valid === false ? 'is-err' : 'is-ok'}`}>
                        <ShieldCheck size={12} />
                        {auditVerify?.valid === false
                          ? `Tamper warning at event ${auditVerify.brokenEventId || ''}`
                          : auditVerify
                            ? `Audit chain verified (${auditVerify.checked ?? 0} events)`
                            : 'Governance active'}
                      </span>
                    </div>
                    {isOwnerOrAdmin && (
                      <button
                        type="button"
                        className={`ac-kill-btn ${killSwitchActive ? 'is-active' : ''}`}
                        onClick={() => handleToggleKillSwitch(undefined)}
                      >
                        {killSwitchActive ? 'Resume All Writes' : 'Pause All Writes'}
                      </button>
                    )}
                  </div>

                  {/* Usage stats */}
                  {jarvisUsage && (
                    <div className="va-stats-row" style={{ marginBottom: 12 }}>
                      <div className="va-stat-box">
                        <span className="va-stat-label">Requests</span>
                        <strong className="va-stat-val">{jarvisUsage.totalRequests ?? 0}</strong>
                      </div>
                      <div className="va-stat-box">
                        <span className="va-stat-label">Failed</span>
                        <strong className="va-stat-val">{jarvisUsage.failedRequests ?? 0}</strong>
                      </div>
                      <div className="va-stat-box">
                        <span className="va-stat-label">Blocked</span>
                        <strong className="va-stat-val">{jarvisUsage.blockedRequests ?? 0}</strong>
                      </div>
                    </div>
                  )}

                  {/* PRD S-11 / S-12 Company Config (OWNER / ADMIN) */}
                  {isOwnerOrAdmin && jarvisConfig && (
                    <form className="j-preview-card" style={{ marginBottom: 14, marginTop: 0 }} onSubmit={handleSaveConfig}>
                      <div className="j-preview-head">
                        <strong style={{ fontSize: 12.5 }}>Company Config</strong>
                      </div>
                      <div className="j-preview-grid">
                        <label className="j-field">
                          <span>Provider</span>
                          <select value={configDraft.provider} onChange={(e) => setConfigDraft((p) => ({ ...p, provider: e.target.value }))}>
                            <option value="gemini">Gemini</option>
                            <option value="local">Local</option>
                          </select>
                        </label>
                        <label className="j-field">
                          <span>Model</span>
                          <input type="text" value={configDraft.model} onChange={(e) => setConfigDraft((p) => ({ ...p, model: e.target.value }))} />
                        </label>
                        <label className="j-field">
                          <span>Daily Limit / User</span>
                          <input type="number" min="1" value={configDraft.dailyLimitPerUser} onChange={(e) => setConfigDraft((p) => ({ ...p, dailyLimitPerUser: e.target.value }))} />
                        </label>
                        <label className="j-field" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18 }}>
                          <input type="checkbox" checked={configDraft.voiceEnabled} onChange={(e) => setConfigDraft((p) => ({ ...p, voiceEnabled: e.target.checked }))} />
                          <span>Voice Enabled</span>
                        </label>
                      </div>
                      <div className="j-preview-actions">
                        <button type="submit" className="j-btn-primary">Save Config</button>
                      </div>
                    </form>
                  )}

                  {/* F-05 Privacy Settings removed from center duplicate — lives cleanly in right Settings tab */}

                  {/* PRD S-15 Module Packs */}
                  {jarvisModules.length > 0 && (
                    <div className="va-activity-list" style={{ marginBottom: 14 }}>
                      <strong style={{ fontSize: 12, color: 'var(--text-secondary, #4A4036)' }}>Module Packs (S-15)</strong>
                      {jarvisModules.map((mod) => {
                        const mKey = mod.key || mod.moduleKey;
                        const enabled = Boolean(mod.enabled);
                        return (
                          <div key={mKey} className="va-activity-row">
                            <div className="va-activity-top">
                              <strong>{String(mKey).toUpperCase()} {mod.version ? `v${mod.version}` : ''}</strong>
                              <span className={`va-activity-status ${enabled ? 'is-ok' : 'is-blocked'}`}>
                                {enabled ? 'ON' : 'OFF'} · {mod.toolCount ?? 0} tools
                              </span>
                            </div>
                            <span className="va-activity-meta">
                              Eval: {mod.evaluationScore !== undefined && mod.evaluationScore !== null ? `${mod.evaluationScore}%` : 'Not evaluated'}
                              {mod.enabledAt ? ` · Enabled ${new Date(mod.enabledAt).toLocaleDateString('en-IN')}` : ''}
                            </span>
                            {isOwnerOrAdmin && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                                <button
                                  type="button"
                                  className={enabled ? 'ac-btn-decline' : 'ac-btn-confirm'}
                                  onClick={() => handleModuleAction(mKey, enabled ? 'disable' : 'enable')}
                                >
                                  {enabled ? 'Disable' : 'Enable'}
                                </button>
                                <button type="button" className="ac-btn-decline" onClick={() => handleModuleAction(mKey, 'rollback')}>
                                  Rollback
                                </button>
                                <button type="button" className="ac-btn-decline" onClick={() => handleToggleKillSwitch(mKey)}>
                                  {mod.writesEnabled === false ? 'Resume Writes' : 'Pause Writes'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Pending Approvals (with Reject Reason & Self-Approval Block) */}
                  {jarvisApprovals.length > 0 && (
                    <div className="va-activity-list" style={{ marginBottom: 12 }}>
                      <strong style={{ fontSize: 12, color: 'var(--text-secondary, #4A4036)' }}>Pending Approvals ({jarvisApprovals.length})</strong>
                      {jarvisApprovals.map((ap) => {
                        const apId = getItemId(ap);
                        const requesterId = String(ap.requestedBy || ap.requesterId || ap.userId || '');
                        const isHighRisk = /high|critical/i.test(String(ap.risk || ''));
                        const selfApprovalBlocked = Boolean(currentUserId && requesterId && requesterId === currentUserId && isHighRisk);
                        const isRejecting = rejectingApprovalId === apId;
                        return (
                          <div key={apId} className="va-activity-row">
                            <div className="va-activity-top">
                              <strong>{ap.toolName || ap.title || 'Approval'}</strong>
                              <span className="va-activity-status is-preview">{ap.risk || 'PENDING'}</span>
                            </div>
                            <span className="va-activity-meta">{ap.summary || ap.preview?.label || apId}</span>
                            {selfApprovalBlocked && (
                              <span className="va-activity-meta" style={{ color: '#9E2619', display: 'block', marginTop: 4 }}>
                                Self-approval blocked for high-risk requests.
                              </span>
                            )}
                            {isRejecting ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                                <input
                                  type="text"
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="Enter rejection reason (required)..."
                                  style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border, #dcd5cb)', fontSize: 12 }}
                                />
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button type="button" className="ac-btn-decline" disabled={busy || !rejectReason.trim()} onClick={() => handleApprovalDecision(apId, 'REJECT', rejectReason)}>
                                    Confirm Reject
                                  </button>
                                  <button type="button" className="ac-btn-decline" onClick={() => { setRejectingApprovalId(null); setRejectReason(''); }}>
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                                <button type="button" className="ac-btn-confirm" disabled={busy || selfApprovalBlocked} onClick={() => handleApprovalDecision(apId, 'CONFIRM')}>
                                  Approve
                                </button>
                                <button type="button" className="ac-btn-decline" disabled={busy} onClick={() => { setRejectingApprovalId(apId); setRejectReason(''); }}>
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* User Memory */}
                  {jarvisMemory.length > 0 && (
                    <div className="va-activity-list" style={{ marginBottom: 12 }}>
                      <strong style={{ fontSize: 12, color: 'var(--text-secondary, #4A4036)' }}>Saved Memory ({jarvisMemory.length})</strong>
                      {jarvisMemory.map((mem) => {
                        const mKey = mem.key || mem.id || '';
                        return (
                          <div key={mKey} className="va-activity-row">
                            <div className="va-activity-top">
                              <strong>{mKey}</strong>
                              <button type="button" className="ac-mini-link" onClick={() => handleDeleteMemory(mKey)}>Delete</button>
                            </div>
                            <span className="va-activity-meta">{typeof mem.value === 'object' ? JSON.stringify(mem.value) : String(mem.value ?? '')}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Audit Trail with module filter */}
                  <div className="va-activity-list" style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: 12, color: 'var(--text-secondary, #4A4036)' }}>Audit Trail ({jarvisAudit.length})</strong>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {['all', 'crm', 'hrm', 'erp'].map((mk) => (
                          <button
                            key={mk}
                            type="button"
                            className={`j-chip-link ${auditFilterModule === mk ? 'is-primary' : ''}`}
                            style={{ padding: '3px 8px', fontSize: 10.5 }}
                            onClick={() => {
                              setAuditFilterModule(mk);
                              refreshGovernanceData(mk);
                            }}
                          >
                            {mk.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    {jarvisAudit.slice(0, 15).map((ev, idx) => (
                      <div key={ev._id || ev.id || idx} className="va-activity-row">
                        <div className="va-activity-top">
                          <strong>{ev.tool || ev.toolName || ev.action || 'event'}</strong>
                          <span className="va-activity-status is-ok">{ev.moduleKey ? `${ev.moduleKey.toUpperCase()} · ` : ''}{ev.status || 'LOGGED'}</span>
                        </div>
                        <span className="va-activity-meta">{ev.createdAt ? new Date(ev.createdAt).toLocaleString('en-IN') : ''}</span>
                      </div>
                    ))}
                  </div>

                  {/* Feedback Review Queue (OWNER / ADMIN — GET /jarvis/feedback) */}
                  {isOwnerOrAdmin && jarvisFeedbackQueue.length > 0 && (
                    <div className="va-activity-list" style={{ marginBottom: 12 }}>
                      <strong style={{ fontSize: 12, color: 'var(--text-secondary, #4A4036)' }}>
                        Feedback Review Queue ({jarvisFeedbackQueue.length})
                      </strong>
                      {jarvisFeedbackQueue.map((fb, idx) => (
                        <div key={fb._id || fb.id || idx} className="va-activity-row">
                          <div className="va-activity-top">
                            <strong>{fb.reason || fb.tool || 'Feedback'}</strong>
                            <span className={`va-activity-status ${fb.rating === 'down' ? 'is-blocked' : 'is-ok'}`}>
                              {fb.rating === 'down' ? 'DOWN' : 'UP'}
                            </span>
                          </div>
                          {fb.note && <span className="va-activity-meta">{fb.note}</span>}
                          <span className="va-activity-meta">
                            {[fb.tool, fb.moduleKey, fb.createdAt ? new Date(fb.createdAt).toLocaleDateString('en-IN') : ''].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  ref={scrollContainerRef}
                  onScroll={handleStageScroll}
                  className="va-body"
                  role="log"
                  aria-live="polite"
                  aria-relevant="additions"
                >
                  {isBrowserOffline && (
                    <div className="j-danger-note" role="alert" style={{ marginTop: 0, marginBottom: 10 }}>
                      <AlertCircle size={14} />
                      <span>You are offline. Drafts are preserved — reconnect before sending.</span>
                    </div>
                  )}

                  {killSwitchActive && (
                    <div className="j-danger-note" role="status" style={{ marginTop: 0, marginBottom: 10 }}>
                      <ShieldCheck size={14} />
                      <span>Writes are paused by Kill Switch. Reads, charts, and diagrams still work.</span>
                    </div>
                  )}

                  {unknownOutcomeOp && (
                    <div className="j-preview-card is-danger" style={{ marginTop: 0, marginBottom: 10 }}>
                      <div className="j-preview-head">
                        <strong style={{ fontSize: 12.5 }}>Outcome Unknown (Request Timed Out)</strong>
                      </div>
                      <p className="j-preview-summary">
                        Check the operation status before retrying so nothing executes twice.
                      </p>
                      <div className="j-preview-actions">
                        <button type="button" className="j-btn-ghost" onClick={() => setUnknownOutcomeOp(null)}>Dismiss</button>
                        <button
                          type="button"
                          className="j-btn-primary"
                          onClick={async () => {
                            await handleCheckOperationStatus(unknownOutcomeOp);
                            setUnknownOutcomeOp(null);
                          }}
                        >
                          Check Status
                        </button>
                      </div>
                    </div>
                  )}
                  {messages.length === 0 && (
                    <div className="sa-hero">
                      <StudioAgentMascot state={mascotState} size={208} />
                      <div className="sa-hero-meta">
                        <h1 className="sa-hero-title va-dual-title">
                          {isListening ? (
                            <>Listening<span>…</span></>
                          ) : isTranscribing ? (
                            <>Transcribing<span>…</span></>
                          ) : busy ? (
                            <>Thinking<span>…</span></>
                          ) : (
                            <>AI Voice <span>Assistant</span></>
                          )}
                        </h1>
                        <p className="va-hero-tagline">Speak &bull; Ask &bull; Get Instant Results</p>
                        <div className="va-ref-pills" role="group" aria-label="Voice assistant quick actions">
                          <button type="button" className="is-primary" onClick={handleMicClick}>
                            <Mic size={13} /> Voice Chat
                          </button>
                          <button type="button" onClick={handleMicClick}>
                            <Activity size={13} /> Transcribe
                          </button>
                          <button type="button" onClick={() => { switchView('chat'); executeCommand('give me summary of all project'); }}>
                            <FileText size={13} /> Summarize
                          </button>
                          <button type="button" onClick={() => { switchView('chat'); executeCommand('create a task'); }}>
                            <CheckSquare size={13} /> Create Note
                          </button>
                          <button type="button" onClick={() => switchView('guide')}>
                            <LayoutGrid size={13} /> More Tools
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {messages.map((m) => (
                    <JarvisMessageRenderer
                      key={m.id}
                      message={typedReveal && typedReveal.id === m.id ? { ...m, text: typedReveal.text, isTyping: true } : m}
                      renderRichText={(t) => <RichAgentMessage text={t} />}
                      onNavigate={handleNavigateFromWidget}
                      onRunCommand={executeCommand}
                      onSelectCandidate={handleSelectCandidate}
                      onDrawingUploaded={(created) => {
                        logActivity('drawing.upload', 'COMPLETE', created?.title || 'Uploaded');
                        reply(`Drawing "${created?.title || 'file'}" uploaded successfully.`, { link: { label: 'Open Drawings', to: ROUTES.DRAWINGS } });
                      }}
                      onFeedback={handleJarvisFeedback}
                      feedbackValue={jarvisFeedbackMap[m.id]}
                      showFeedback={true}
                      onSpeak={async (msg) => {
                        const textToSpeak = String(msg?.text || msg?.reply || '').trim();
                        if (!textToSpeak) return;
                        const activeGender = voiceGender === 'auto' ? detectedSpeakerGenderRef.current : voiceGender;
                        setSpeakingMsgId(msg.id);
                        const res = await speakText(textToSpeak, detectLanguageFromText(textToSpeak, lang), 1, activeGender, {
                          fullText: true,
                          onEnded: () => setSpeakingMsgId((cur) => (cur === msg.id ? null : cur))
                        });
                        if (res?.ok && !voiceConsent) {
                          setVoiceConsent(true);
                        }
                      }}
                      isSpeaking={speakingMsgId === m.id}
                      onStopSpeaking={handleStopSpeaking}
                    />
                  ))}

                  {pendingOp && (
                    <JarvisCrudPreviewCard
                      operation={pendingOp}
                      busy={busy}
                      onConfirm={handleConfirmOperation}
                      onCancel={handleCancelOperation}
                      onRefreshReview={async (op) => {
                        const targetDraftId = op?.draftId || activeDraftId;
                        if (!targetDraftId) {
                          if (lastUserCommand) executeCommand(lastUserCommand);
                          return;
                        }
                        setBusy(true);
                        try {
                          const refreshed = await jarvisService.reviewDraft(targetDraftId);
                          setActiveGuidedPayload(refreshed);
                          setPendingOp(null);
                        } catch (err) {
                          reply(extractErrorMessage(err, 'Could not refresh review.'), { tone: 'error' });
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  )}

                  {activeGuidedPayload && (
                    <JarvisGuidedCard
                      payload={activeGuidedPayload}
                      busy={busy}
                      onSelectChoice={({ draftId, fieldKey, id, name }) => {
                        executeCommand(name, {
                          draftId,
                          selectedOption: { key: fieldKey, value: id }
                        });
                      }}
                      onSubmitAnswer={({ draftId, value }) => {
                        executeCommand(String(value), { draftId });
                      }}
                      onSkip={(draftId) => executeCommand('skip', { draftId })}
                      onEditField={async (draftId, item) => {
                        const key = item?.key || item?.fieldKey;
                        if (!draftId || !key) return;
                        setBusy(true);
                        try {
                          const res = await jarvisService.patchDraftField(draftId, key, null);
                          if (res && res.type) setActiveGuidedPayload(res);
                          else executeCommand(`change ${item.label || key}`, { draftId });
                        } catch {
                          executeCommand(`change ${item.label || key}`, { draftId });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      onEditAsForm={(payload) => {
                        setPendingOp({
                          id: payload.operationId || payload.draftId,
                          draftId: payload.draftId,
                          actionType: payload.actionType || 'CREATE',
                          entity: payload.entity || '',
                          title: payload.actionTitle || 'Edit as form',
                          expiresAt: payload.expiresAt,
                          buttonLabel: payload.buttonLabel || payload.actionLabel,
                          editableFields: (payload.fields || []).map((f) => ({
                            key: f.key || f.label,
                            label: f.label || f.key,
                            type: f.inputType === 'date' ? 'date' : f.inputType === 'long text' ? 'textarea' : 'text',
                            value: f.source === 'default' ? '' : (f.value ?? ''),
                            required: Boolean(f.required)
                          }))
                        });
                        setActiveGuidedPayload(null);
                      }}
                      onRefreshReview={async (draftId) => {
                        if (!draftId) return;
                        setBusy(true);
                        try {
                          const refreshed = await jarvisService.reviewDraft(draftId);
                          setActiveGuidedPayload(refreshed);
                        } catch (err) {
                          reply(extractErrorMessage(err, 'Could not refresh review.'), { tone: 'error' });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      onConfirmReview={async (payload, typedConfirm) => {
                        setBusy(true);
                        try {
                          const out = await jarvisService.confirmOperation({
                            id: payload.operationId || payload.draftId,
                            decision: 'CONFIRM',
                            typedConfirm,
                            idempotencyKey: `guided_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
                          });
                          setActiveGuidedPayload(null);
                          setActiveDraftId('');
                          setParkedDrafts((prev) => prev.filter((d) => (d.id || d._id) !== payload.draftId));
                          reply(out?.reply || out?.message || 'Done!', { tone: 'success' });
                        } catch (err) {
                          reply(extractErrorMessage(err, 'Could not confirm action.'), { tone: 'error' });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      onCancelDraft={async (draftId) => {
                        if (draftId) {
                          try { await jarvisService.cancelDraft(draftId); } catch { }
                        }
                        setActiveGuidedPayload(null);
                        setActiveDraftId('');
                        setParkedDrafts((prev) => prev.filter((d) => (d.id || d._id) !== draftId));
                        reply('Cancelled.');
                      }}
                      onNoneSelected={(draftId) => executeCommand('none of these', { draftId })}
                    />
                  )}

                  {lastUndo && !pendingOp && (
                    <div className="va-undo-bar">
                      <span>Updated &quot;{lastUndo.title}&quot;</span>
                      <button type="button" onClick={handleUndo} disabled={busy}>
                        <RotateCcw size={12} /> Undo
                      </button>
                    </div>
                  )}

                  {busy && (
                    <div className="ac-thinking-card" role="status" aria-live="polite" aria-label="AI is thinking">
                      <div className="ac-thinking-head">
                        <span className="ac-thinking-orb" aria-hidden="true"><i /><i /><i /></span>
                        <span className="ac-thinking-label">Thinking</span>
                        <span className="ac-thinking-dots" aria-hidden="true"><i /><i /><i /></span>
                      </div>
                      <div className="ac-thinking-shimmer" aria-hidden="true">
                        <span className="is-w85" />
                        <span className="is-w60" />
                      </div>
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

              {/* F-03: Jump to latest pill when scrolled up */}
              {activeView === 'chat' && hasUnreadBelow && (
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                  <button
                    type="button"
                    role="status"
                    className="j-chip-link is-primary"
                    onClick={() => scrollToBottom(true)}
                  >
                    <ArrowDown size={12} /> Jump to latest
                  </button>
                </div>
              )}

              {/* Bottom Composer — ChatGPT/Gemini style recording pill when mic is ON */}
              <form className="ac-composer" onSubmit={handleSubmit}>
                {isListening ? (
                  <div className="va-listen-pill" role="region" aria-label="Voice recording active">
                    <button
                      type="button"
                      className="va-listen-circle is-stop"
                      onClick={() => {
                        unlockTtsAudio();
                        stopListening();
                      }}
                      title={`Stop recording (${elapsedSec}s)`}
                      aria-label="Stop recording"
                    >
                      <span className="va-listen-square" aria-hidden="true" />
                    </button>

                    <div className="va-listen-meta" aria-hidden="true">
                      <span className="va-listen-live-dot" />
                      <span className="va-listen-timer">
                        {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
                      </span>
                    </div>

                    <div className="va-listen-track" aria-live="polite">
                      {interimTranscript && interimTranscript !== 'Recording... click mic when done' ? (
                        <span className="va-listen-preview">{interimTranscript}</span>
                      ) : (
                        <div className="va-listen-dots" aria-hidden="true">
                          {Array.from({ length: 40 }).map((_, i) => (
                            <span
                              key={i}
                              className="va-listen-dot"
                              style={{ animationDelay: `${(i % 10) * 0.09}s` }}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="va-listen-right">
                      <button
                        type="button"
                        className="va-listen-circle is-cancel"
                        onClick={cancelListening}
                        title="Cancel recording"
                        aria-label="Cancel recording"
                      >
                        <X size={16} strokeWidth={1.9} />
                      </button>
                      <button
                        type="button"
                        className="va-listen-circle is-send"
                        onClick={() => {
                          unlockTtsAudio();
                          stopListening();
                        }}
                        title="Stop and send"
                        aria-label="Send voice message"
                      >
                        <ArrowUp size={16} strokeWidth={2.2} />
                      </button>
                    </div>
                  </div>
                ) : (
                <div className={`ac-composer-box va-ref-composer ${isListening ? 'is-listening' : ''}`}>
                  <button
                    type="button"
                    className={`va-ref-mic-circle ${isListening ? 'is-listening' : ''}`}
                    onClick={handleMicClick}
                    title={!isSupported ? 'Speech API unavailable' : !voiceConsent ? 'Enable voice consent in Settings' : (isListening ? 'Stop recording' : `Speak (${lang})`)}
                    aria-label={isListening ? 'Stop recording' : 'Start recording'}
                  >
                    {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>

                  <div className="va-ref-composer-body">
                    <textarea
                      ref={inputRef}
                      rows={1}
                      autoFocus
                      className="ac-composer-input"
                      style={{ resize: 'none', maxHeight: 110, overflowY: 'auto', lineHeight: 1.45, fontFamily: 'inherit' }}
                      value={isListening && interimTranscript ? interimTranscript : inputText}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = `${Math.min(110, e.target.scrollHeight)}px`;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                          e.preventDefault();
                          handleSubmit(e);
                        }
                      }}
                      placeholder={
                        isTranscribing
                          ? 'Transcribing voice…'
                          : isListening
                            ? `Listening (${elapsedSec}s) — click mic to stop`
                            : activeLangMeta.placeholder
                      }
                    />
                    {inputText.length >= 2400 && (
                      <div
                        style={{
                          fontSize: 11,
                          padding: '2px 4px 0',
                          color: inputText.length > MAX_CHARS ? '#B42318' : '#7B6F62',
                          fontWeight: inputText.length > MAX_CHARS ? 600 : 400
                        }}
                      >
                        {inputText.length > MAX_CHARS
                          ? `Message exceeds ${MAX_CHARS.toLocaleString('en-IN')} character limit (${inputText.length}/${MAX_CHARS}).`
                          : `${inputText.length}/${MAX_CHARS}`}
                      </div>
                    )}
                    <div className="ac-composer-bar">
                      <div className="ac-composer-left" />

                      <div className="ac-composer-right">
                        <button
                          type="button"
                          className={`va-icon-btn ${ttsEnabled ? 'is-active' : ''}`}
                          onClick={() => {
                            setTtsEnabled((v) => {
                              if (v) stopSpeaking();
                              return !v;
                            });
                          }}
                          title={
                            ttsEnabled
                              ? `Voice reply ON${voiceStatus?.tts?.provider ? ` (${voiceStatus.tts.provider})` : ''} — click to mute`
                              : 'Voice reply muted — click to enable'
                          }
                          aria-label={ttsEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                        >
                          {ttsEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                        </button>
                        <button type="button" className="va-lang-pill" onClick={cycleLanguage} title="Switch language (EN / GU / HI / Hinglish)">
                          {activeLangMeta.label}
                        </button>
                        {messages.length > 0 && (
                          <button type="button" className="va-icon-btn" onClick={handleClearChat} title="Start new chat">
                            <RotateCcw size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className={`va-icon-btn ${isListening ? 'is-listening' : ''}`}
                          onClick={handleMicClick}
                          title="Voice waveform"
                          aria-label="Toggle voice input"
                        >
                          <Activity size={14} />
                        </button>
                        <button
                          type="submit"
                          className="va-ref-send-circle"
                          disabled={!inputText.trim() || inputText.length > MAX_CHARS || busy || isListening || rateLimitSec > 0}
                          aria-label="Send command"
                        >
                          {rateLimitSec > 0 ? <span style={{ fontSize: 10 }}>{rateLimitSec}s</span> : <Send size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                )}
              </form>
            </div>
          </div>

          {/* ZONE 2: Editorial Architectural Right Panel (Conversations + Settings) */}
          <aside className="sa-right-rail sa-ed-panel" aria-label="Conversations and assistant settings">
            <header className="sa-ed-head">
              <div className="sa-ed-head-left">
                {rightPanelTab === 'settings' ? (
                  <button
                    type="button"
                    className="sa-ed-back"
                    onClick={() => setRightPanelTab('agent')}
                  >
                    <RotateCcw size={13} />
                    <span>Chats</span>
                  </button>
                ) : (
                  <>
                    <h2 className="sa-ed-title">Conversations</h2>
                    <span className="sa-ed-count">{historyThreads.length}</span>
                  </>
                )}
              </div>
              <div className="sa-ed-head-actions">
                <button
                  type="button"
                  className="sa-ed-icon-btn"
                  title="New chat"
                  aria-label="Start new chat"
                  onClick={async () => {
                    switchView('chat');
                    handleClearChat();
                    setRightPanelTab('agent');
                    try {
                      const created = await jarvisService.createConversation({});
                      const newId = String(created?._id || created?.id || created?.conversationId || '');
                      if (newId) {
                        activeThreadIdRef.current = newId;
                        setActiveThreadId(newId);
                        refreshHistoryThreads();
                      }
                    } catch {
                      // Safe local fallback
                    }
                    window.requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                >
                  <Plus size={15} />
                </button>
                <button
                  type="button"
                  className="sa-ed-icon-btn"
                  title={messages.length > 0 ? 'Export chat (.md)' : 'No messages to export'}
                  aria-label="Export current chat"
                  disabled={messages.length === 0}
                  onClick={async () => {
                    if (messages.length === 0) {
                      try {
                        const allBlob = await jarvisService.exportAllConversations();
                        if (allBlob && allBlob.size > 0) {
                          const url = URL.createObjectURL(allBlob);
                          const a = document.createElement('a');
                          a.href = url;
                          const stamp = new Date().toISOString().slice(0, 10);
                          a.download = `mayur-mehta-all-conversations-${stamp}.md`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }
                      } catch { }
                      return;
                    }
                    const lines = [
                      '# Mayur Mehta AI Voice Assistant — Chat Export',
                      `Exported: ${new Date().toLocaleString()}`,
                      ''
                    ];
                    for (const msg of messages) {
                      const role = msg.from === 'user' ? 'You' : 'Mayur Mehta AI Voice Assistant';
                      lines.push(`## ${role}`);
                      lines.push(String(msg.text || msg.reply || '').trim() || '(no text)');
                      if (msg.diagram?.mermaidCode) {
                        lines.push('', '```mermaid', msg.diagram.mermaidCode, '```');
                      }
                      lines.push('');
                    }
                    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    const stamp = new Date().toISOString().slice(0, 10);
                    a.download = `mayur-mehta-ai-chat-${stamp}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download size={13} />
                </button>
                <button
                  type="button"
                  className={`sa-ed-icon-btn ${isRefreshingHistory ? 'is-spinning' : ''}`}
                  title={isRefreshingHistory ? 'Refreshing…' : 'Refresh conversations & status'}
                  aria-label="Refresh history and status"
                  aria-busy={isRefreshingHistory}
                  disabled={isRefreshingHistory}
                  onClick={handleRefreshPanel}
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className={`sa-ed-icon-btn ${rightPanelTab === 'settings' ? 'is-active' : ''}`}
                  title={rightPanelTab === 'settings' ? 'Back to chats' : 'Settings'}
                  aria-label="Toggle settings"
                  onClick={() => setRightPanelTab((t) => (t === 'settings' ? 'agent' : 'settings'))}
                >
                  <Sliders size={14} />
                </button>
                {!isPageMode && (
                  <button
                    type="button"
                    className="sa-ed-icon-btn"
                    title="Close (Esc)"
                    aria-label="Close AI Voice Assistant"
                    onClick={() => {
                      stopListening();
                      setIsOpen(false);
                      window.requestAnimationFrame(() => fabRef.current?.focus());
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </header>

            {rightPanelTab === 'agent' ? (
              <div className="sa-ed-body">
                <div className="sa-ed-search">
                  <Search size={13} />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Filter conversations..."
                    aria-label="Search chat history"
                  />
                  {historySearch && (
                    <button type="button" onClick={() => setHistorySearch('')} aria-label="Clear search">
                      <X size={12} />
                    </button>
                  )}
                </div>

                <div className="sa-ed-scroll">
                  {(() => {
                    const q = historySearch.trim().toLowerCase();
                    const visibleThreads = historyThreads
                      .filter((t) => !deletedIds.includes(t.id))
                      .map((t) => ({
                        ...t,
                        title: renamedMap[t.id] || t.title
                      }));
                    const filtered = q
                      ? visibleThreads.filter((t) =>
                        t.title.toLowerCase().includes(q) ||
                        (t.messages || []).some((m) => String(m.text || '').toLowerCase().includes(q))
                      )
                      : visibleThreads;
                    const pinned = filtered.filter((t) => pinnedIds.includes(t.id));
                    const unpinned = filtered.filter((t) => !pinnedIds.includes(t.id));

                    const startOfToday = new Date();
                    startOfToday.setHours(0, 0, 0, 0);
                    const todayMs = startOfToday.getTime();
                    const yesterdayMs = todayMs - 86400000;
                    const weekMs = todayMs - 7 * 86400000;

                    const buckets = { today: [], yesterday: [], week: [], older: [] };
                    for (const t of unpinned) {
                      const ts = t.updatedAt ? new Date(t.updatedAt).getTime() : todayMs;
                      if (ts >= todayMs) buckets.today.push(t);
                      else if (ts >= yesterdayMs) buckets.yesterday.push(t);
                      else if (ts >= weekMs) buckets.week.push(t);
                      else buckets.older.push(t);
                    }

                    const renderRow = (thread) => {
                      const isPinned = pinnedIds.includes(thread.id);
                      const isActive = activeThreadId === thread.id && messages.length > 0;
                      const isMenuOpen = menuThreadId === thread.id;
                      const isRenaming = renamingId === thread.id;
                      const isConfirmDel = confirmDeleteId === thread.id;
                      const msgCount = (thread.messages || []).length || Number(thread.messageCount || thread.msgCount || 0);
                      const timeStr = thread.updatedAt
                        ? new Date(thread.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                        : '';
                      return (
                        <div
                          key={thread.id}
                          className={`sa-ed-row ${isActive ? 'is-active' : ''} ${isMenuOpen ? 'is-menu-open' : ''}`}
                          onClick={() => {
                            if (!isRenaming) handleOpenThread(thread);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (isRenaming) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenThread(thread);
                            }
                          }}
                        >
                          <div className="sa-ed-row-main">
                            {isRenaming ? (
                              <input
                                type="text"
                                className="sa-ed-rename-input"
                                value={renameDraft}
                                autoFocus
                                maxLength={60}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === 'Enter') handleSaveRename(thread.id);
                                  if (e.key === 'Escape') {
                                    setRenamingId('');
                                    setRenameDraft('');
                                  }
                                }}
                                onBlur={() => handleSaveRename(thread.id)}
                                aria-label="Rename conversation"
                              />
                            ) : (
                              <span className="sa-ed-row-title">
                                {isPinned && <Pin size={10} className="sa-ed-title-pin" />}
                                {thread.title}
                              </span>
                            )}
                            <span className="sa-ed-row-meta">
                              {msgCount > 0 ? `${msgCount} ${msgCount === 1 ? 'msg' : 'msgs'}${timeStr ? ` · ${timeStr}` : ''}` : (timeStr || 'New')}
                            </span>
                          </div>
                          <div className="sa-ed-menu-wrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className={`sa-ed-more-btn ${isMenuOpen ? 'is-active' : ''}`}
                              title="More options"
                              aria-label="Conversation options"
                              aria-expanded={isMenuOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId('');
                                setMenuThreadId((prev) => (prev === thread.id ? '' : thread.id));
                              }}
                            >
                              <MoreVertical size={14} />
                            </button>
                            {isMenuOpen && (
                              <div className="sa-ed-menu" role="menu">
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="sa-ed-menu-item"
                                  onClick={(e) => handleTogglePin(thread.id, e)}
                                >
                                  <Pin size={13} />
                                  <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="sa-ed-menu-item"
                                  onClick={(e) => handleStartRename(thread, e)}
                                >
                                  <Pencil size={13} />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="sa-ed-menu-item"
                                  onClick={(e) => handleExportThread(thread, e)}
                                >
                                  <Download size={13} />
                                  <span>Export (.md)</span>
                                </button>
                                <div className="sa-ed-menu-sep" />
                                {isConfirmDel ? (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="sa-ed-menu-item is-danger is-confirm"
                                    onClick={(e) => handleDeleteThread(thread.id, e)}
                                  >
                                    <Trash2 size={13} />
                                    <span>Confirm Delete</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="sa-ed-menu-item is-danger"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteId(thread.id);
                                    }}
                                  >
                                    <Trash2 size={13} />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    };

                    const hasAny = filtered.length > 0;
                    return (
                      <>
                        {pinned.length > 0 && (
                          <div className="sa-ed-group">
                            <div className="sa-ed-label">Pinned</div>
                            {pinned.map(renderRow)}
                          </div>
                        )}
                        {buckets.today.length > 0 && (
                          <div className="sa-ed-group">
                            <div className="sa-ed-label">Today</div>
                            {buckets.today.map(renderRow)}
                          </div>
                        )}
                        {buckets.yesterday.length > 0 && (
                          <div className="sa-ed-group">
                            <div className="sa-ed-label">Yesterday</div>
                            {buckets.yesterday.map(renderRow)}
                          </div>
                        )}
                        {buckets.week.length > 0 && (
                          <div className="sa-ed-group">
                            <div className="sa-ed-label">Previous 7 Days</div>
                            {buckets.week.map(renderRow)}
                          </div>
                        )}
                        {buckets.older.length > 0 && (
                          <div className="sa-ed-group">
                            <div className="sa-ed-label">Older</div>
                            {buckets.older.map(renderRow)}
                          </div>
                        )}
                        {!hasAny && (
                          <div className="sa-ed-empty">
                            <MessageSquare size={18} strokeWidth={1.5} />
                            <strong>{q ? 'No matches' : 'No conversations yet'}</strong>
                            <span>{q ? 'Try another search term.' : 'Press + or ask below to begin.'}</span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <footer className="sa-ed-foot">
                  <span className="sa-ed-status">
                    <i className={`is-${jarvisStatus === 'offline' ? 'offline' : 'online'}`} />
                    {jarvisStatus === 'offline' ? 'Offline' : 'Live'} · {jarvisTools.length || 24} tools
                  </span>
                  <button
                    type="button"
                    className="sa-ed-foot-link"
                    onClick={() => switchView('guide')}
                  >
                    Commands
                  </button>
                </footer>
              </div>
            ) : (
              <div className="sa-right-scroll">
                <button
                  type="button"
                  className="sa-new-agent-btn"
                  onClick={() => {
                    setActiveThreadId('');
                    switchView('chat');
                    handleClearChat();
                    window.requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                >
                  <Plus size={15} strokeWidth={2} />
                  <span>New chat</span>
                </button>

                <div className="sa-card">
                  <h3 className="sa-card-title">Agent Preferences</h3>
                  <div className="sa-lang-row" role="group" aria-label="Response language">
                    {LANG_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        className={lang === opt.code ? 'is-active' : ''}
                        onClick={() => {
                          setLang(opt.code);
                          try { localStorage.setItem(LANG_CACHE_KEY, opt.code); } catch { }
                          jarvisService.savePreference('language', opt.code).catch(() => { });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="sa-lang-row" role="group" aria-label="Reply voice gender" style={{ marginTop: 6 }}>
                    {VOICE_GENDER_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={voiceGender === opt.key ? 'is-active' : ''}
                        onClick={() => {
                          setVoiceGender(opt.key);
                          try { localStorage.setItem(VOICE_GENDER_CACHE_KEY, opt.key); } catch { }
                          jarvisService.savePreference('voiceGender', opt.key).catch(() => { });
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="sa-pref-textarea"
                    rows={2}
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="Add instructions for the agent..."
                  />
                  <button
                    type="button"
                    className="sa-save-btn"
                    style={{ width: '100%', height: 32 }}
                    disabled={savingInstructions}
                    onClick={handleSaveInstructions}
                  >
                    {savingInstructions ? 'Saving…' : 'Save Instructions'}
                  </button>
                </div>

                <div className="sa-card">
                  <h3 className="sa-card-title">Workspace</h3>
                  <div className="sa-settings-nav">
                    <button type="button" className={`sa-nav-item ${activeView === 'chat' ? 'is-active' : ''}`} onClick={() => switchView('chat')}>
                      <Sparkles size={15} strokeWidth={1.7} />
                      <span>Agent Chat</span>
                    </button>
                    <button type="button" className={`sa-nav-item ${activeView === 'guide' ? 'is-active' : ''}`} onClick={() => switchView('guide')}>
                      <BookOpen size={15} strokeWidth={1.7} />
                      <span>Commands Guide</span>
                    </button>
                    <button type="button" className={`sa-nav-item ${activeView === 'activity' ? 'is-active' : ''}`} onClick={() => { switchView('activity'); refreshGovernanceData(); }}>
                      <Activity size={15} strokeWidth={1.7} />
                      <span>Governance &amp; Audit</span>
                    </button>
                    <button type="button" className={`sa-nav-item ${activeView === 'policies' ? 'is-active' : ''}`} onClick={() => switchView('policies')}>
                      <Shield size={15} strokeWidth={1.7} />
                      <span>Role-Tool Policies</span>
                    </button>
                    <button type="button" className="sa-nav-item" onClick={handleLoadHistory}>
                      <Clock size={15} strokeWidth={1.7} />
                      <span>Load History</span>
                    </button>
                    {!isPageMode && (
                      <button
                        type="button"
                        className="sa-nav-item"
                        onClick={() => {
                          stopListening();
                          setIsOpen(false);
                          navigate(ROUTES.AGENT);
                        }}
                      >
                        <Maximize2 size={15} strokeWidth={1.7} />
                        <span>Open full page</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="sa-card">
                  <h3 className="sa-card-title">Voice &amp; Privacy</h3>
                  <p className="sa-card-desc">
                    Private server history is kept for 90 days (PII masked). Microphone audio is never stored.
                  </p>
                  <label className="sa-toggle-row">
                    <input type="checkbox" checked={voiceConsent} onChange={handleToggleVoiceConsent} />
                    <span>Allow microphone voice input</span>
                  </label>
                  <label className="sa-toggle-row">
                    <input type="checkbox" checked={ttsEnabled} onChange={() => setTtsEnabled((v) => !v)} />
                    <span>Speak AI replies aloud</span>
                  </label>
                </div>

                {isOwnerOrAdmin && (
                  <div className="sa-card">
                    <h3 className="sa-card-title">Safety Controls</h3>
                    <p className="sa-card-desc">
                      Pause write actions globally while keeping reads, charts, and diagrams active.
                    </p>
                    <button
                      type="button"
                      className={`sa-full-btn ${killSwitchActive ? 'is-resume' : 'is-warn'}`}
                      onClick={() => handleToggleKillSwitch(undefined)}
                    >
                      {killSwitchActive ? 'Resume All Writes' : 'Pause All Writes'}
                    </button>
                    <button
                      type="button"
                      className="sa-full-btn"
                      onClick={() => switchView('policies')}
                    >
                      Role-Tool Policies
                    </button>
                  </div>
                )}

                <div className="sa-card">
                  <h3 className="sa-card-title">Conversation Data</h3>
                  <button type="button" className="sa-full-btn" onClick={() => { switchView('activity'); refreshGovernanceData(); }}>
                    View Audit &amp; Feedback
                  </button>
                  <button type="button" className="sa-full-btn is-danger" onClick={handleDeleteServerHistory}>
                    <Trash2 size={13} /> Delete my history
                  </button>
                </div>
              </div>
            )}
          </aside>
        </section>
      )}

      {confirmDeleteHistoryOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="sa-confirm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-confirm-del-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingHistory) {
              setConfirmDeleteHistoryOpen(false);
            }
          }}
        >
          <div className="sa-confirm-modal">
            <button
              type="button"
              className="sa-confirm-close"
              aria-label="Close dialog"
              disabled={deletingHistory}
              onClick={() => setConfirmDeleteHistoryOpen(false)}
            >
              <X size={16} />
            </button>
            <div className="sa-confirm-icon" aria-hidden="true">
              <Trash2 size={20} strokeWidth={1.75} />
            </div>
            <h3 id="sa-confirm-del-title" className="sa-confirm-title">
              Delete all chat history?
            </h3>
            <p className="sa-confirm-desc">
              All saved conversations will be permanently removed.<br />
              This action cannot be undone.
            </p>
            <div className="sa-confirm-actions">
              <button
                type="button"
                className="sa-confirm-btn is-cancel"
                disabled={deletingHistory}
                onClick={() => setConfirmDeleteHistoryOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sa-confirm-btn is-danger"
                disabled={deletingHistory}
                onClick={confirmDeleteServerHistory}
              >
                {deletingHistory ? 'Deleting…' : 'Delete History'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default VoiceAssistantWidget;
