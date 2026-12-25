/**
 * Level 1 Free Rule-Based Command Parser
 * Supports English, Roman Gujarati, and Gujarati script.
 * Conforms to Voice Assistant Documentation (2).pdf Section 6.
 */

const STOP_WORDS = [
  'cancel', 'stop', 'rehva do', 'rehvado', 'band karo', 'nahi',
  'રહેવા દો', 'બંધ કરો', 'રદ'
];

const DELETE_WORDS = [
  'delete', 'remove', 'kadhi nakho', 'hatavo', 'nikali do', 'delete karo',
  'કાઢી નાખો', 'હટાવો', 'ડિલીટ'
];

const CREATE_WORDS = [
  'create', 'add', 'new', 'assign', 'make', 'banavo', 'umero', 'aapo', 'navu',
  'બનાવો', 'ઉમેરો', 'નવું', 'નવો', 'આપો'
];

const UPDATE_WORDS = [
  'update', 'change', 'mark', 'set', 'badlo', 'complete karo', 'completed karo', 'karo',
  'બદલો', 'કરો', 'પૂરું કરો'
];

const READ_WORDS = [
  'show', 'list', 'find', 'get', 'what', 'how many', 'status',
  'batavo', 'joie', 'ketla', 'ketli', 'shu che', 'dekhao', 'aapo',
  'બતાવો', 'કેટલા', 'કેટલી', 'શું છે', 'જોઈએ'
];

const OBJECT_TASKS = ['task', 'tasks', 'deliverable', 'deliverables', 'kaam', 'ટાસ્ક', 'કામ'];
const OBJECT_PROJECTS = ['project', 'projects', 'site', 'sites', 'પ્રોજેક્ટ'];
const OBJECT_CONTACTS = ['contact', 'contacts', 'client', 'clients', 'vendor', 'vendors', 'partner', 'partners', 'number', 'phone', 'email', 'સંપર્ક', 'નંબર', 'ક્લાયન્ટ'];
const OBJECT_USERS = ['user', 'users', 'team', 'member', 'members', 'staff', 'ટીમ', 'સભ્ય'];
const OBJECT_SEATS = ['seat', 'seats', 'capacity', 'limit', 'plan', 'સીટ'];

function hasAny(text, list) {
  return list.some((w) => {
    if (/^[a-z\s]+$/i.test(w)) {
      return new RegExp(`\\b${w.replace(/\s+/g, '\\s+')}\\b`, 'i').test(text);
    }
    return text.includes(w);
  });
}

export function getTodayKolkataYmd() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function parseRelativeDate(text) {
  const lower = String(text || '').toLowerCase();
  const base = new Date(`${getTodayKolkataYmd()}T12:00:00+05:30`);

  if (/\b(today|aaje|aaj)\b/.test(lower) || lower.includes('આજે')) {
    return { ymd: getTodayKolkataYmd(), label: 'Today' };
  }
  if (/\b(tomorrow|kale)\b/.test(lower) || lower.includes('કાલે')) {
    base.setDate(base.getDate() + 1);
    return { ymd: base.toISOString().slice(0, 10), label: 'Tomorrow' };
  }

  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < weekdays.length; i += 1) {
    if (new RegExp(`\\b${weekdays[i]}\\b`).test(lower)) {
      const diff = (i - base.getDay() + 7) % 7 || 7;
      base.setDate(base.getDate() + diff);
      return { ymd: base.toISOString().slice(0, 10), label: weekdays[i][0].toUpperCase() + weekdays[i].slice(1) };
    }
  }

  return null;
}

function parseStatusFilter(lower) {
  if (/\b(completed|done|complete|puru|finish|finished)\b/.test(lower) || lower.includes('પૂરું')) return 'DONE';
  if (/\b(in progress|progress|chalu|active|working)\b/.test(lower) || lower.includes('ચાલુ')) return 'IN_PROGRESS';
  if (/\b(in review|review)\b/.test(lower)) return 'IN_REVIEW';
  if (/\b(pending|todo|to do|baki|open|not started)\b/.test(lower) || lower.includes('બાકી')) return 'TODO';
  return null;
}

function parsePriority(lower) {
  if (/\b(urgent|critical)\b/.test(lower)) return 'URGENT';
  if (/\b(high)\b/.test(lower)) return 'HIGH';
  if (/\b(medium|normal)\b/.test(lower)) return 'MEDIUM';
  if (/\b(low)\b/.test(lower)) return 'LOW';
  return null;
}

/**
 * Parse a spoken or typed command into an approved Level 1 tool call.
 */
export function parseVoiceCommand(rawText = '') {
  const original = String(rawText || '').trim();
  if (!original) {
    return { tool: 'empty', query: '' };
  }

  const lower = original.toLowerCase().replace(/\s+/g, ' ').trim();

  // Blocked high-risk commands (Golden Rule)
  if (
    (lower.includes('delete') && lower.includes('company')) ||
    lower.includes('password') ||
    lower.includes('payment') ||
    lower.includes('pay ')
  ) {
    return {
      tool: 'blocked',
      reason: 'Company deletion, payments, and passwords are screen-only actions for security.'
    };
  }

  // Stop / cancel
  if (hasAny(lower, STOP_WORDS) && original.split(' ').length <= 4) {
    return { tool: 'cancel' };
  }

  // Specific object intents
  const isSeat = hasAny(lower, OBJECT_SEATS);
  const isTask = hasAny(lower, OBJECT_TASKS);
  const isProject = hasAny(lower, OBJECT_PROJECTS);
  const isContact = hasAny(lower, OBJECT_CONTACTS);
  const isUser = hasAny(lower, OBJECT_USERS);

  // Action priority: Delete > Create > Update > Read (per Section 6.2)
  const isDelete = hasAny(lower, DELETE_WORDS);
  const isCreate = hasAny(lower, CREATE_WORDS) && !/\b(how many|ketla|ketli)\b/i.test(lower);
  const isUpdate = hasAny(lower, UPDATE_WORDS) && !isCreate && !isDelete;
  const isRead = hasAny(lower, READ_WORDS) || (!isDelete && !isCreate && !isUpdate);

  // 1. Seats / Plan capacity
  if (isSeat && isRead) {
    return { tool: 'seat_status' };
  }

  // 2. Delete Task (Button-only confirmation!)
  if (isDelete && (isTask || !isProject)) {
    const cleaned = original
      .replace(/\b(delete|remove|task|please|karo|kadhi nakho|hatavo)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'delete_task',
      params: { query: cleaned }
    };
  }

  // 3. Create Task (Preview Card + Confirm!)
  if (isCreate && isTask) {
    const due = parseRelativeDate(original);
    const priority = parsePriority(lower) || 'MEDIUM';

    let title = original
      .replace(/\b(create|add|new|make|task|banavo|umero|please|in|for|by|on|today|tomorrow|aaje|kale|priority|high|medium|low|urgent|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    // Try extracting "in <project>" or "for <project>"
    const projMatch = original.match(/\b(?:in|for|of)\s+([A-Za-z0-9\s]{2,32}?)(?:\s+(?:for|by|on|due|tomorrow|today|friday|monday|tuesday|wednesday|thursday|saturday|sunday)|$)/i);
    const projectHint = projMatch ? projMatch[1].trim() : '';

    if (projectHint && title.toLowerCase().includes(projectHint.toLowerCase())) {
      title = title.replace(new RegExp(projectHint, 'i'), '').replace(/\s+/g, ' ').trim();
    }

    return {
      tool: 'create_task',
      params: {
        title: title || 'New studio task',
        projectHint,
        priority,
        dueDate: due?.ymd || '',
        dueLabel: due?.label || ''
      }
    };
  }

  // 4. Update Task Status / Priority (Preview old vs new + Confirm!)
  if (isUpdate && (isTask || parseStatusFilter(lower) || parsePriority(lower))) {
    const newStatus = parseStatusFilter(lower);
    const newPriority = parsePriority(lower);
    const cleaned = original
      .replace(/\b(mark|set|update|change|task|status|priority|to|as|karo|badlo|completed|complete|done|pending|in progress|high|medium|low|urgent|puru|baki|chalu)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      tool: 'update_task',
      params: {
        query: cleaned,
        ...(newStatus ? { status: newStatus } : {}),
        ...(newPriority ? { priority: newPriority } : {})
      }
    };
  }

  // 5. Contacts / Directory lookup
  if (isContact) {
    const cleaned = original
      .replace(/\b(show|find|get|list|number|phone|email|of|contact|contacts|client|clients|vendor|vendors|partner|partners|batavo|joie)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'find_contact',
      params: { query: cleaned }
    };
  }

  // 6. Team / Users list
  if (isUser) {
    return { tool: 'list_users' };
  }

  // 7. Projects list / status
  if (isProject) {
    const cleaned = original
      .replace(/\b(show|list|find|get|status|of|project|projects|nu|shu che|batavo|ketla|pending|active)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'find_projects',
      params: {
        query: cleaned,
        status: parseStatusFilter(lower)
      }
    };
  }

  // 8. Tasks read
  if (isTask || /\b(my work|today|aaje)\b/.test(lower)) {
    const due = parseRelativeDate(original);
    const onlyMine = /\b(my|mine|mari|mara)\b/.test(lower);
    return {
      tool: 'find_tasks',
      params: {
        onlyMine,
        status: parseStatusFilter(lower),
        priority: parsePriority(lower),
        dueYmd: due?.ymd || null,
        dueLabel: due?.label || ''
      }
    };
  }

  return {
    tool: 'unknown',
    query: original
  };
}
