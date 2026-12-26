import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRelativeDate } from './dateParser.js';
import { evaluateCalculation } from '../tools/calculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const patternsPath = path.resolve(__dirname, '../config/patterns.json');
const PATTERNS = JSON.parse(fs.readFileSync(patternsPath, 'utf-8'));

function hasAny(text, list = []) {
  return list.some((w) => {
    if (/^[a-z\s]+$/i.test(w)) {
      return new RegExp(`\\b${w.replace(/\s+/g, '\\s+')}\\b`, 'i').test(text);
    }
    return text.includes(w);
  });
}

function parseStatus(lower) {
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
 * 7-Step Rule-Based Command Parser (English + Roman Gujarati + Gujarati Script)
 * Conforms to Voice Assistant Documentation (2).pdf Section 6.
 */
export function parseCommand(rawText = '') {
  const original = String(rawText || '').trim();
  if (!original) return { tool: 'empty', params: {} };

  const lower = original.toLowerCase().replace(/\s+/g, ' ').trim();

  // Golden Rule: block dangerous/out-of-scope operations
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
  if (hasAny(lower, PATTERNS.stopWords) && original.split(' ').length <= 4) {
    return { tool: 'cancel', params: {} };
  }

  // Morning briefing / Today's summary ("good morning jarvis", "today summary", "aaj nu summary aapo")
  if (
    /\b(morning\s*briefing|today'?s?\s*summary|daily\s*summary|studio\s*summary|aaj\s*nu?\s*summary|aaj\s*ka?\s*summary|good\s*morning\s*jarvis|summary\s*aapo)\b/i.test(lower) ||
    lower === 'summary' ||
    lower === 'briefing'
  ) {
    return { tool: 'get_summary', params: {} };
  }

  // Safe Calculator (GST, %, discount, arithmetic — zero eval)
  const calc = evaluateCalculation(original);
  if (calc) {
    return { tool: 'calculate', params: calc };
  }

  // Help only (let Gemini answer greetings like "hello" / "good evening" naturally!)
  if (/^(help|madad|what\s+can\s+you\s+do|shu\s+kari\s+shake)\b/i.test(lower) && original.split(' ').length <= 5) {
    return { tool: 'greeting', params: { query: original } };
  }

  // Page navigation ("open dashboard", "open teams", "go to projects", "dashboard kholo", etc.)
  const NAV_WORDS = /\b(open|go\s+to|goto|navigate|visit|kholo|khol|javo|jao|switch\s+to|take\s+me\s+to)\b/i;
  const NAV_TARGETS = [
    { re: /\b(dashboards?|home|main\s*pages?)\b/i, path: '/dashboard', label: 'Dashboard' },
    { re: /\b(master\s*tasks?|tasks?)\b/i, path: '/tasks', label: 'Master Task' },
    { re: /\b(projects?)\b/i, path: '/projects', label: 'Projects' },
    { re: /\b(drawings?|gfc|dwg)\b/i, path: '/drawings', label: 'Drawings' },
    { re: /\b(procurements?|rfqs?|quotations?|tenders?)\b/i, path: '/procurement', label: 'Procurement' },
    { re: /\b(approvals?|pending\s*requests?)\b/i, path: '/approvals', label: 'Pending Requests' },
    { re: /\b(sticky\s*notes?|notes?)\b/i, path: '/sticky-notes', label: 'Sticky Notes' },
    { re: /\b(shortcuts?)\b/i, path: '/shortcuts', label: 'Shortcuts' },
    { re: /\b(directory|directories|clients?|vendors?|partners?|contacts?)\b/i, path: '/directory', label: 'Directory' },
    { re: /\b(library|libraries)\b/i, path: '/library', label: 'Library' },
    { re: /\b(storages?|files?)\b/i, path: '/storage', label: 'Storage' },
    { re: /\b(reports?)\b/i, path: '/reports', label: 'Reports' },
    { re: /\b(supports?|tickets?)\b/i, path: '/support-tickets', label: 'Support Tickets' },
    { re: /\b(chats?|messages?)\b/i, path: '/chat', label: 'Chat' },
    { re: /\b(teams?|users?|members?|seats?)\b/i, path: '/team', label: 'Team' },
    { re: /\b(billings?|plans?|invoices?)\b/i, path: '/billing', label: 'Billing' },
    { re: /\b(logs?|activity|activities)\b/i, path: '/logs', label: 'Logs' },
    { re: /\b(settings?|preferences?)\b/i, path: '/settings', label: 'Settings' },
    { re: /\b(portals?|client\s*portals?)\b/i, path: '/portal', label: 'Client Portal' }
  ];
  if (NAV_WORDS.test(lower) && !hasAny(lower, PATTERNS.createWords) && !hasAny(lower, PATTERNS.deleteWords)) {
    const target = NAV_TARGETS.find((t) => t.re.test(lower));
    if (target) {
      return { tool: 'navigate_page', params: { path: target.path, label: target.label } };
    }
  }

  const isSeat = hasAny(lower, PATTERNS.objects.seat);
  const isNote = /\b(sticky\s*notes?|notes?)\b/i.test(lower) || lower.includes('નોટ');
  const isTask = hasAny(lower, PATTERNS.objects.task);
  const isProject = hasAny(lower, PATTERNS.objects.project);
  const isContact = hasAny(lower, PATTERNS.objects.contact);
  const isUser = hasAny(lower, PATTERNS.objects.user);
  const isFile = hasAny(lower, PATTERNS.objects.file);

  const isDelete = hasAny(lower, PATTERNS.deleteWords);
  const isCreate = hasAny(lower, PATTERNS.createWords) && !/\b(how many|ketla|ketli)\b/i.test(lower);
  const isUpdate = hasAny(lower, PATTERNS.updateWords) && !isCreate && !isDelete;
  const isRead = hasAny(lower, PATTERNS.readWords) || (!isDelete && !isCreate && !isUpdate);

  // 0. Create Sticky Note ("add one sticky notes", "create note call client", etc.)
  if (isCreate && isNote) {
    const cleaned = original
      .replace(/\b(create|add|new|make|one|a|an|1|sticky|notes?|banavo|umero|please|pls|about|for|saying|with|text|title)\b/gi, '')
      .replace(/^[:\-\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'create_note',
      params: {
        title: cleaned ? cleaned.slice(0, 60) : 'Studio Note',
        content: cleaned || '',
        color: '#FDF4E3'
      }
    };
  }

  // 1. Seat status
  if (isSeat && isRead) {
    return { tool: 'seat_status', params: {} };
  }

  // 2. Delete task (Button-only confirm!)
  if (isDelete && (isTask || !isProject)) {
    const query = original
      .replace(/\b(delete|remove|task|please|karo|kadhi nakho|hatavo)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return { tool: 'delete_task', params: { query } };
  }

  // 2b. Create project (Preview + confirm!)
  if (isCreate && isProject) {
    const name = original
      .replace(/\b(create|craete|crate|creat|cerate|cretae|add|new|make|one|a|an|1|projects?|projct|proyect|projec|proejct|banavo|umero|please|pls|named|called|title)\b/gi, '')
      .replace(/[:;"'“”‘’`]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'create_project',
      params: {
        name: name || '',
        description: '',
        clientName: ''
      }
    };
  }

  // 3. Create task (Preview + confirm!)
  if (isCreate && isTask) {
    const due = parseRelativeDate(original);
    const priority = parsePriority(lower) || 'MEDIUM';
    const projMatch = original.match(
      /\b(?:in|for|of)\s+([A-Za-z0-9\s]{2,32}?)(?:\s+(?:for|by|on|due|tomorrow|today|friday|monday|tuesday|wednesday|thursday|saturday|sunday)|$)/i
    );
    const projectHint = projMatch ? projMatch[1].trim() : '';

    let title = original
      .replace(/\b(create|add|new|make|one|a|an|1|tasks?|banavo|umero|please|pls|in|for|by|on|today|tomorrow|aaje|kale|priority|high|medium|low|urgent|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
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
        dueLabel: due?.label || '',
        pastDateWarning: Boolean(due?.isPast)
      }
    };
  }

  // 4. Update task (old vs new preview + confirm + undo!)
  if (isUpdate && (isTask || parseStatus(lower) || parsePriority(lower))) {
    const newStatus = parseStatus(lower);
    const newPriority = parsePriority(lower);
    const query = original
      .replace(/\b(mark|set|update|change|task|status|priority|to|as|karo|badlo|completed|complete|done|pending|in progress|high|medium|low|urgent|puru|baki|chalu)\b/gi, '')
      .replace(/[:;"'“”‘’`]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'update_task',
      params: {
        query,
        ...(newStatus ? { status: newStatus } : {}),
        ...(newPriority ? { priority: newPriority } : {})
      }
    };
  }

  // 5. Files lookup
  if (isFile && isRead) {
    const query = original
      .replace(/\b(show|find|list|get|how|many|total|all|count|existing|exist|in|my|our|the|software|studio|app|system|are|there|is|file|files|drawing|drawings|pdf|batavo|ketla|ketli)\b/gi, '')
      .replace(/[?!.,]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return { tool: 'find_files', params: { query } };
  }

  // 6. Contacts lookup
  if (isContact) {
    const query = original
      .replace(/\b(show|find|get|list|how|many|total|all|count|existing|exist|in|my|our|the|software|studio|app|system|are|there|is|number|phone|email|of|contact|contacts|client|clients|vendor|vendors|partner|partners|batavo|joie|ketla|ketli)\b/gi, '')
      .replace(/[?!.,]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return { tool: 'find_contact', params: { query } };
  }

  // 6b. Analysis / Summary / Chart queries (before find_projects so "give me project analysis" shows charts!)
  if (/\b(analysis|analyze|analyse|summary|summarize|chart|graph|dashboard\s*stats|overview|briefing|kpi|metrics)\b/i.test(lower)) {
    return { tool: 'get_summary', params: { query: original } };
  }

  // 7. Team / Users list (only on read — never swallow "create a user/team"!)
  if (isUser && !isCreate && !isDelete && !isUpdate) {
    return { tool: 'list_users', params: {} };
  }

  // 8. Projects read (only on read — never swallow "create a project"!)
  if (isProject && !isCreate && !isDelete && !isUpdate) {
    const query = original
      .replace(/\b(show|list|find|get|give|me|how|many|total|all|count|existing|exist|currently|right|now|in|my|our|the|software|studio|app|system|are|there|is|have|do|we|i|status|of|project|projects|nu|shu|che|batavo|ketla|ketli|pending|active|completed|done|not\s*started)\b/gi, '')
      .replace(/[?!.,:;"'“”‘’`]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      tool: 'find_projects',
      params: { query, status: parseStatus(lower) }
    };
  }

  // 9. Prevent misrouting unsupported CREATE requests (let Gemini AI reply or guide user)
  if (isCreate && (isProject || isUser)) {
    return { tool: 'unknown', params: { query: original } };
  }

  // 9. Tasks read
  if (isTask || /\b(my work|today|aaje)\b/.test(lower)) {
    const due = parseRelativeDate(original);
    return {
      tool: 'find_tasks',
      params: {
        onlyMine: /\b(my|mine|mari|mara)\b/.test(lower),
        status: parseStatus(lower),
        priority: parsePriority(lower),
        dueYmd: due?.ymd || null,
        dueLabel: due?.label || ''
      }
    };
  }

  return { tool: 'unknown', params: { query: original } };
}
