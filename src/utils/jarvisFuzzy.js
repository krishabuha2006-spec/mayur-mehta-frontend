import { ROUTES } from '../constants/routes';

/**
 * Typo-tolerant, punctuation-safe & multilingual NLP utilities for JARVIS.
 * Aligned 100% with JARVIS_MASTER_FRONTEND_PRD (1).md Section 7 & src/constants/routes.js.
 */

/** Strip quotes, colons, extra punctuation without losing words inside quotes. */
export function normalizeText(raw = '') {
  return String(raw || '')
    .normalize('NFKC')
    .replace(/[“”‘’]/g, '"')
    .replace(/[:;,!?()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extract quoted entity name first if user wrote: task : "testing from Nexalliance" ... */
export function extractQuotedEntity(raw = '') {
  const m = String(raw || '').match(/["'“”]([^"'“”]{2,120})["'“”]/);
  return m ? m[1].trim() : '';
}

/** Clean entity query string after removing command keywords & punctuation. */
export function cleanEntityQuery(raw = '', stripRegex = null) {
  const quoted = extractQuotedEntity(raw);
  if (quoted) return quoted;
  let cleaned = normalizeText(raw).replace(/"/g, ' ');
  if (stripRegex) cleaned = cleaned.replace(stripRegex, ' ');
  return cleaned
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '')
    .trim();
}

/** Standard Levenshtein edit distance for typo tolerance. */
export function levenshtein(a = '', b = '') {
  const s = String(a).toLowerCase();
  const t = String(b).toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const dp = Array.from({ length: s.length + 1 }, (_, i) => i);
  for (let j = 1; j <= t.length; j += 1) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= s.length; i += 1) {
      const temp = dp[i];
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return dp[s.length];
}

/** Check if any word in `text` closely matches any keyword/alias. */
export function fuzzyHasAny(text, keywords = []) {
  const lower = normalizeText(text).toLowerCase();
  const tokens = lower.split(' ').filter(Boolean);
  return keywords.some((kw) => {
    const k = kw.toLowerCase();
    // Non-ASCII (Gujarati/Hindi) or multi-word phrase -> substring check
    if (!/^[a-z0-9]+$/.test(k)) return lower.includes(k);
    if (tokens.includes(k)) return true;
    const maxDist = k.length <= 3 ? 0 : k.length <= 5 ? 1 : 2;
    return tokens.some(
      (tok) =>
        tok.length >= 3 &&
        Math.abs(tok.length - k.length) <= maxDist &&
        levenshtein(tok, k) <= maxDist
    );
  });
}

/** Score and fuzzy-match records by title/name/code (handles typos & partial phrases). */
export function fuzzyFindRecords(
  records = [],
  rawQuery = '',
  fields = ['title', 'name', 'taskNo', 'code', 'email']
) {
  const q = cleanEntityQuery(rawQuery).toLowerCase();
  if (!q) return records;
  const qTokens = q.split(/\s+/).filter(Boolean);

  return records
    .map((rec) => {
      const hay = fields
        .map((f) => String(rec?.[f] || ''))
        .join(' ')
        .toLowerCase();
      if (!hay) return { rec, score: 0 };
      if (hay === q) return { rec, score: 100 };
      if (hay.includes(q)) return { rec, score: 90 };
      const hayTokens = hay
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
      let hits = 0;
      for (const qt of qTokens) {
        if (
          hayTokens.some(
            (ht) =>
              ht.includes(qt) ||
              qt.includes(ht) ||
              (qt.length >= 4 && levenshtein(ht, qt) <= 2)
          )
        ) {
          hits += 1;
        }
      }
      return { rec, score: Math.round((hits / qTokens.length) * 80) };
    })
    .filter((x) => x.score >= 45)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.rec);
}

/** Flatten grouped task responses like `GET /tasks/my` ({ overdue, today, thisWeek, later, noDueDate }). */
export function normalizeTaskListResponse(res) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.tasks)) return res.tasks;
  if (Array.isArray(res.items)) return res.items;
  if (res.overdue || res.today || res.thisWeek || res.later || res.noDueDate) {
    return [
      ...(res.overdue || []),
      ...(res.today || []),
      ...(res.thisWeek || []),
      ...(res.later || []),
      ...(res.noDueDate || [])
    ];
  }
  return [];
}

/** Verified route catalog aligned 100% with src/constants/routes.js */
export const STUDIO_ROUTES = [
  { key: 'dashboard', path: ROUTES.DASHBOARD, label: 'Dashboard', aliases: ['dashboard', 'dashbord', 'deshboard', 'home', 'main', 'મુખ્ય'] },
  { key: 'projects', path: ROUTES.PROJECTS, label: 'Projects', aliases: ['project', 'projects', 'proyect', 'proect', 'projct', 'પ્રોજેક્ટ'] },
  { key: 'visitLogs', path: `${ROUTES.PROJECTS}?view=visit-logs`, label: 'Visit Logs', aliases: ['visit log', 'visit logs', 'site visit', 'site visits', 'vizit'] },
  { key: 'sitePhotos', path: `${ROUTES.PROJECTS}?view=photos`, label: 'Site Photos', aliases: ['site photo', 'site photos', 'photo', 'photos', 'gallery'] },
  { key: 'approvals', path: ROUTES.APPROVALS, label: 'Pending Request', aliases: ['approval', 'approvals', 'aproval', 'aprovls', 'pending request', 'મંજૂરી'] },
  { key: 'revisions', path: `${ROUTES.APPROVALS}?tab=revisions`, label: 'Revisions', aliases: ['revision', 'revisions', 'revise'] },
  { key: 'tasks', path: ROUTES.TASKS, label: 'Master Task', aliases: ['task', 'tasks', 'taks', 'tesk', 'master task', 'kaam', 'ટાસ્ક'] },
  { key: 'myTasks', path: `${ROUTES.TASKS}?tab=my`, label: 'My Tasks', aliases: ['my task', 'my tasks', 'user task'] },
  { key: 'taskTemplates', path: `${ROUTES.TASKS}?tab=templates`, label: 'Task Templates', aliases: ['template', 'templates', 'task template'] },
  { key: 'drawings', path: ROUTES.DRAWINGS, label: 'Drawings & GFC', aliases: ['drawing', 'drawings', 'drawng', 'gfc', 'dwg', 'cad', 'ડ્રોઇંગ'] },
  { key: 'procurement', path: ROUTES.PROCUREMENT, label: 'Procurement', aliases: ['procurement', 'procurment', 'rfq', 'quotation', 'quotations', 'vendor quote', 'work order', 'tender'] },
  { key: 'stickyNotes', path: ROUTES.STICKY_NOTES, label: 'Sticky Notes', aliases: ['sticky note', 'sticky notes', 'stiky note', 'note', 'notes', 'નોટ'] },
  { key: 'shortcuts', path: ROUTES.SHORTCUTS, label: 'Shortcuts', aliases: ['shortcut', 'shortcuts', 'shortct'] },
  { key: 'directory', path: ROUTES.DIRECTORY, label: 'Directory', aliases: ['directory', 'direcotry', 'client', 'clients', 'contact', 'contacts', 'vendor', 'vendors', 'employee', 'employees', 'સંપર્ક'] },
  { key: 'partners', path: `${ROUTES.DIRECTORY}?tab=partners`, label: 'ACVC Partners', aliases: ['partner', 'partners', 'acvc'] },
  { key: 'library', path: ROUTES.LIBRARY, label: 'Library', aliases: ['library', 'libary', 'material', 'materials', 'boq', 'reference'] },
  { key: 'storage', path: ROUTES.STORAGE, label: 'Storage & Drive', aliases: ['storage', 'storag', 'drive', 'file', 'files'] },
  { key: 'reports', path: ROUTES.REPORTS, label: 'Reports', aliases: ['report', 'reports', 'riport', 'reprots', 'analytics', 'analaysis'] },
  { key: 'reportTime', path: `${ROUTES.REPORTS}?tab=time-logs`, label: 'Time Logs Report', aliases: ['time log report', 'timesheet', 'worked hours', 'hours report'] },
  { key: 'reportStorage', path: `${ROUTES.REPORTS}?tab=storage`, label: 'Storage Report', aliases: ['storage report'] },
  { key: 'support', path: ROUTES.SUPPORT, label: 'Support Tickets', aliases: ['support', 'ticket', 'tickets', 'helpdesk'] },
  { key: 'chat', path: ROUTES.CHAT, label: 'Chat', aliases: ['chat', 'message', 'messages', 'msg'] },
  { key: 'logs', path: ROUTES.LOGS, label: 'Activity Logs', aliases: ['log', 'logs', 'activity', 'audit'] },
  { key: 'team', path: ROUTES.TEAM, label: 'Team & Seats', aliases: ['team', 'teams', 'user', 'users', 'member', 'members', 'seat', 'seats', 'ટીમ'] },
  { key: 'billing', path: ROUTES.BILLING, label: 'Billing & Plans', aliases: ['billing', 'biling', 'plan', 'plans', 'invoice', 'invoices', 'subscription'] },
  { key: 'settings', path: ROUTES.SETTINGS, label: 'Settings', aliases: ['setting', 'settings', 'seting', 'setings', 'preference', 'preferences'] }
];

export function matchRouteByTypo(text = '') {
  const lower = normalizeText(text).toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const r of STUDIO_ROUTES) {
    for (const alias of r.aliases) {
      if (lower.includes(alias)) {
        const sc = 80 + alias.length;
        if (sc > bestScore) { bestScore = sc; best = r; }
      } else if (/^[a-z]+$/.test(alias) && fuzzyHasAny(lower, [alias])) {
        const sc = 50 + alias.length;
        if (sc > bestScore) { bestScore = sc; best = r; }
      }
    }
  }
  return best;
}

export const INTENT_KEYWORDS = {
  open: ['open', 'opne', 'opn', 'go', 'goto', 'navigate', 'visit', 'switch', 'kholo', 'khol', 'javo', 'jao', 'ખોલો'],
  create: ['create', 'craete', 'crate', 'creat', 'cerate', 'cretae', 'crt', 'add', 'new', 'make', 'invite', 'register', 'assign', 'banavo', 'umero', 'navu', 'બનાવો', 'ઉમેરો', 'નવું'],
  update: ['update', 'udpate', 'updat', 'change', 'chagne', 'chng', 'edit', 'modify', 'mark', 'set', 'move', 'badlo', 'karo', 'બદલો'],
  delete: ['delete', 'delte', 'delet', 'del', 'remove', 'remov', 'trash', 'kadhi', 'hatavo', 'nikali', 'કાઢી', 'હટાવો'],
  analytics: ['analysis', 'analaysis', 'analys', 'analytics', 'summary', 'sumary', 'summry', 'briefing', 'report', 'riport', 'chart', 'charts', 'graph', 'graf', 'grph', 'pie', 'bar', 'trend', 'stats', 'overview', 'kpi', 'breakdown', 'funnel', 'સારાંશ', 'રિપોર્ટ', 'ગ્રાફ'],
  diagram: ['diagram', 'diaram', 'digram', 'er', 'erd', 'workflow', 'workflo', 'workflw', 'flowchart', 'architecture', 'schema', 'relation', 'relationship', 'visual', 'graphical', 'grafical', 'lifecycle', 'pipeline', 'ડાયાગ્રામ', 'વર્કફ્લો'],
  cancel: ['cancel', 'stop', 'abort', 'rehva', 'rehvado', 'band', 'nahi', 'રદ', 'બંધ'],
  project: ['project', 'projects', 'projct', 'proyect', 'proect', 'proj', 'site', 'sites', 'પ્રોજેક્ટ'],
  task: ['task', 'tasks', 'taks', 'tesk', 'tsak', 'tsk', 'deliverable', 'kaam', 'ટાસ્ક', 'કામ'],
  user: ['user', 'users', 'usr', 'team', 'member', 'members', 'staff', 'teammate', 'ટીમ', 'સભ્ય'],
  client: ['client', 'clients', 'clint', 'customer', 'ક્લાયન્ટ'],
  partner: ['partner', 'partners', 'vendor', 'vendors', 'contractor', 'acvc'],
  employee: ['employee', 'employees', 'emp', 'hr'],
  lead: ['lead', 'leads', 'leed', 'enquiry', 'inquiry', 'prospect', 'લીડ'],
  approval: ['approval', 'approvals', 'aproval', 'aprovls', 'મંજૂરી'],
  note: ['note', 'notes', 'sticky', 'stiky', 'નોટ'],
  seat: ['seat', 'seats', 'capacity', 'quota', 'સીટ']
};

/**
 * Parse intent priority strictly:
 * Blocked > Cancel > Diagram > Analytics > Navigation > Delete > Create > Update > Read
 */
export function resolveIntentPriority(raw = '') {
  const lower = normalizeText(raw).toLowerCase();
  if (
    (lower.includes('delete') && lower.includes('company')) ||
    /\b(password|payment|razorpay|refund)\b/.test(lower)
  ) {
    return 'blocked';
  }
  if (fuzzyHasAny(lower, INTENT_KEYWORDS.cancel) && lower.split(' ').length <= 4) return 'cancel';
  if (fuzzyHasAny(lower, INTENT_KEYWORDS.diagram)) return 'diagram';
  if (fuzzyHasAny(lower, INTENT_KEYWORDS.analytics)) return 'analytics';
  if (
    fuzzyHasAny(lower, INTENT_KEYWORDS.open) &&
    !fuzzyHasAny(lower, INTENT_KEYWORDS.create) &&
    !fuzzyHasAny(lower, INTENT_KEYWORDS.delete)
  ) {
    return 'navigate';
  }
  if (fuzzyHasAny(lower, INTENT_KEYWORDS.delete)) return 'delete';
  if (
    fuzzyHasAny(lower, INTENT_KEYWORDS.create) &&
    !/\b(how many|ketla|ketli|count)\b/.test(lower)
  ) {
    return 'create';
  }
  if (fuzzyHasAny(lower, INTENT_KEYWORDS.update)) return 'update';
  return 'read';
}

export function parsePriorityToken(raw = '') {
  const lower = normalizeText(raw).toLowerCase();
  if (/\b(urgent|asap|critical)\b/.test(lower)) return 'URGENT';
  if (/\b(high|important)\b/.test(lower)) return 'HIGH';
  if (/\b(low|minor)\b/.test(lower)) return 'LOW';
  if (/\b(medium|normal|med)\b/.test(lower)) return 'MEDIUM';
  return null;
}

export function parseStatusToken(raw = '') {
  const lower = normalizeText(raw).toLowerCase();
  if (/\b(completed|complete|done|finished|puru|પૂરું)\b/.test(lower)) return 'COMPLETED';
  if (/\b(in\s*review|review|qa)\b/.test(lower)) return 'IN_REVIEW';
  if (/\b(in\s*progress|ongoing|working|active|chalu|ચાલુ)\b/.test(lower)) return 'IN_PROGRESS';
  if (/\b(on\s*hold|hold|paused)\b/.test(lower)) return 'ON_HOLD';
  if (/\b(not\s*started|todo|to\s*do|pending|baki|બાકી)\b/.test(lower)) return 'TODO';
  if (/\b(cancelled|canceled)\b/.test(lower)) return 'CANCELLED';
  return null;
}

export function parseTomorrowOrTodayYmd(raw = '') {
  const lower = normalizeText(raw).toLowerCase();
  const base = new Date();
  if (/\b(tomorrow|kal|kale|કાલે)\b/.test(lower)) {
    base.setDate(base.getDate() + 1);
    return base.toISOString().slice(0, 10);
  }
  if (/\b(today|aaj|aaje|આજે)\b/.test(lower)) {
    return base.toISOString().slice(0, 10);
  }
  const isoMatch = String(raw || '').match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return isoMatch ? isoMatch[1] : '';
}
