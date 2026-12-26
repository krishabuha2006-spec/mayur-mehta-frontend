import { projectService } from './projectService';
import { taskService } from './taskService';
import { teamService } from './teamService';
import { directoryService } from './directoryService';
import { approvalService } from './approvalService';
import { leadService } from './leadService';
import { driveService } from './driveService';
import { buildLiveAnalytics } from './jarvisAnalyticsAdapter';
import { pickDiagramForQuery } from '../utils/jarvisDiagrams';
import { evaluateCalculation } from '../utils/jarvisCalculator';
import {
  INTENT_KEYWORDS,
  cleanEntityQuery,
  fuzzyFindRecords,
  fuzzyHasAny,
  matchRouteByTypo,
  normalizeTaskListResponse,
  normalizeText,
  parsePriorityToken,
  parseStatusToken,
  parseTomorrowOrTodayYmd,
  resolveIntentPriority
} from '../utils/jarvisFuzzy';
import { ROUTES } from '../constants/routes';

const makeOpId = (prefix = 'local') =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const makeIdemKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const getItemId = (item) => item?._id || item?.id || '';

function makeOperation(spec) {
  return {
    id: makeOpId('op'),
    isLocal: true,
    idempotencyKey: makeIdemKey(),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    risk: spec.actionType === 'DELETE' ? 'high' : 'medium',
    confirmMode: spec.actionType === 'DELETE' ? 'BUTTON_ONLY' : 'PREVIEW',
    ...spec
  };
}

/**
 * Unified Authenticated Fallback Orchestrator (zero localhost:5055 dependency!).
 * Uses ONLY existing verified `/api/v1/*` services with the user's real JWT via `apiClient`.
 * Enforces strict intent priority:
 *   Blocked > Cancel > Diagram > Analytics > Navigation > Delete > Create > Update > Read
 */
export async function runLocalJarvisCommand({
  rawText,
  role = 'MEMBER',
  agentMode = 'agent',
  killSwitchActive = false
}) {
  const clean = String(rawText || '').trim();
  if (!clean) return { type: 'ANSWER', reply: 'Type or speak a command to get started.' };

  const lower = normalizeText(clean).toLowerCase();
  const isOwnerOrAdmin = ['OWNER', 'ADMIN', 'SUPER_ADMIN'].includes(String(role).toUpperCase());

  // 0. Greetings / Help
  if (/^(hi+|hello+|hey+|hlo+|namaste|kem\s*cho|good\s*(morning|afternoon|evening)|help)\b/i.test(lower) && lower.split(' ').length <= 4) {
    return {
      type: 'ANSWER',
      tool: 'greeting',
      reply:
        'Hi! I am your JARVIS Studio Assistant. Try: **"Give me project analysis"**, **"Show ER diagram"**, **"Create a project"**, **"Create a user"**, **"Show my tasks today"**, or **"Open reports"**.',
      suggestions: ['Give me project analysis', 'Show ER diagram', 'Create a project', 'Show my tasks today']
    };
  }

  // 1. Safe GST / Percentage / Discount / Arithmetic Calculator (zero eval!)
  const calc = evaluateCalculation(clean);
  if (calc) {
    return {
      type: 'CALCULATION',
      tool: 'calculator.eval',
      reply: calc.message,
      stats: calc.breakdown
    };
  }

  const intent = resolveIntentPriority(clean);

  // 2. Blocked dangerous actions
  if (intent === 'blocked') {
    return {
      type: 'ANSWER',
      tone: 'warning',
      tool: 'blocked',
      reply: 'For security, deleting a company, changing passwords, or executing online payments/refunds can only be done directly on the dedicated screen.'
    };
  }

  // 3. Cancel pending
  if (intent === 'cancel') {
    return { type: 'CANCEL', tool: 'cancel', reply: 'Cancelled. Nothing was changed.' };
  }

  // 4. Graphical Workflow & ER Diagrams (Mermaid SVG)
  if (intent === 'diagram') {
    const diagram = pickDiagramForQuery(clean);
    return {
      type: 'DIAGRAM',
      tool: 'diagram.generate',
      reply: diagram.description,
      ...diagram
    };
  }

  // 5. Analytics / Summaries / Colorful Animated Charts (live MongoDB aggregates!)
  if (intent === 'analytics') {
    const analytics = await buildLiveAnalytics(clean);
    return {
      tool: 'analytics.generate',
      reply: analytics.summaryText,
      ...analytics
    };
  }

  // 6. Typo-tolerant Page Navigation
  if (intent === 'navigate') {
    const route = matchRouteByTypo(clean);
    if (route) {
      return {
        type: 'RESULT',
        tool: 'navigation.open',
        data: {
          action: 'NAVIGATE',
          routeKey: route.key,
          path: route.path,
          label: route.label
        }
      };
    }
  }

  // Guard: Mutating commands in Chat Mode or Kill Switch
  const isMutatingIntent = ['create', 'update', 'delete'].includes(intent);
  if (isMutatingIntent && killSwitchActive) {
    return {
      type: 'ANSWER',
      tone: 'warning',
      tool: 'killswitch',
      reply: 'Write Kill Switch is currently ON. All create, update, and delete actions are paused while reads, charts, and diagrams keep working.'
    };
  }
  if (isMutatingIntent && agentMode === 'chat') {
    return {
      type: 'ANSWER',
      tone: 'warning',
      tool: 'mode.readonly',
      reply: 'Chat mode is read-only. Switch to **Agent** mode below to create, update, or delete records.'
    };
  }

  const isProject = fuzzyHasAny(lower, INTENT_KEYWORDS.project);
  const isTask = fuzzyHasAny(lower, INTENT_KEYWORDS.task);
  const isUser = fuzzyHasAny(lower, INTENT_KEYWORDS.user);
  const isClient = fuzzyHasAny(lower, INTENT_KEYWORDS.client);
  const isPartner = fuzzyHasAny(lower, INTENT_KEYWORDS.partner);
  const isEmployee = fuzzyHasAny(lower, INTENT_KEYWORDS.employee);
  const isLead = fuzzyHasAny(lower, INTENT_KEYWORDS.lead);
  const isApproval = fuzzyHasAny(lower, INTENT_KEYWORDS.approval);
  const isNote = fuzzyHasAny(lower, INTENT_KEYWORDS.note);
  const isSeat = fuzzyHasAny(lower, INTENT_KEYWORDS.seat);
  const isFile = fuzzyHasAny(lower, ['file', 'files', 'drawing', 'drawings', 'pdf', 'drive', 'storage']);

  // 7. DELETE (Always BUTTON_ONLY!)
  if (intent === 'delete') {
    if (isProject) {
      const q = cleanEntityQuery(
        clean,
        /\b(delete|delte|delet|del|remove|remov|trash|project|projects|projct|proyect|please|karo|kadhi|hatavo)\b/gi
      );
      const res = await projectService.getProjects({ limit: 50, ...(q ? { search: q } : {}) }).catch(() => ({ data: [] }));
      const list = Array.isArray(res) ? res : res?.data || res?.projects || [];
      const matches = fuzzyFindRecords(list, q, ['name', 'title', 'code']);
      if (matches.length === 0) {
        return { type: 'ANSWER', tone: 'warning', reply: q ? `No project matched "${q}".` : 'Specify which project to delete (e.g. "delete project Villa 402").' };
      }
      if (matches.length > 1 && !q) {
        return {
          type: 'CLARIFICATION',
          reply: 'Multiple projects found. Which project do you want to delete?',
          candidates: matches.slice(0, 6).map((p) => ({
            label: p.name || p.title,
            meta: p.code || p.status || '',
            command: `delete project "${p.name || p.title}"`
          }))
        };
      }
      const target = matches[0];
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'project.delete',
        reply: `Press the red **Delete Project** button below to move "${target.name || target.title}" to 30-day trash.`,
        operation: makeOperation({
          toolName: 'project.delete',
          actionType: 'DELETE',
          entity: 'Project',
          title: 'Delete Project (30-day Trash)',
          summary: `Move "${target.name || target.title}" to trash?`,
          recordId: getItemId(target),
          preview: {
            recordId: getItemId(target),
            label: target.name || target.title,
            changes: { status: [target.status || 'ACTIVE', 'TRASH'] }
          }
        })
      };
    }

    // Default delete -> Task
    const q = cleanEntityQuery(
      clean,
      /\b(delete|delte|delet|del|remove|remov|task|tasks|taks|please|karo|kadhi|hatavo)\b/gi
    );
    const res = await taskService.getTasks({ limit: 80, ...(q ? { search: q } : {}) }).catch(() => ({ data: [] }));
    const list = normalizeTaskListResponse(res);
    const matches = fuzzyFindRecords(list, q, ['title', 'name', 'taskNo', 'code']);
    if (matches.length === 0) {
      return { type: 'ANSWER', tone: 'warning', reply: q ? `No task matched "${q}".` : 'Specify which task to delete (e.g. "delete task site inspection").' };
    }
    if (matches.length > 1 && q && matches[0]?.title?.toLowerCase() !== q.toLowerCase()) {
      return {
        type: 'CLARIFICATION',
        reply: `Found ${matches.length} matching tasks. Pick the exact task to delete:`,
        candidates: matches.slice(0, 6).map((t) => ({
          label: t.title || t.name,
          meta: t.taskNo || t.status || '',
          command: `delete task "${t.title || t.name}"`
        }))
      };
    }
    const target = matches[0];
    return {
      type: 'CONFIRM_REQUIRED',
      tool: 'task.delete',
      reply: `Delete requires pressing the red **Delete Task** button below. Spoken/typed "yes" is disabled for safety.`,
      operation: makeOperation({
        toolName: 'task.delete',
        actionType: 'DELETE',
        entity: 'Task',
        title: 'Delete Task (Button Only)',
        summary: `Delete "${target.title || target.name}"?`,
        recordId: getItemId(target),
        preview: {
          recordId: getItemId(target),
          label: target.title || target.name,
          changes: { status: [target.status || 'TODO', 'DELETED'] }
        }
      })
    };
  }

  // 8. CREATE (Editable Preview Card — NEVER silent writes!)
  if (intent === 'create') {
    if (isNote) {
      const cleaned = cleanEntityQuery(
        clean,
        /\b(create|craete|crate|creat|add|new|make|one|a|an|1|sticky|stiky|note|notes|banavo|umero|please|pls|about|for|saying|with|text|title)\b/gi
      );
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'note.create',
        reply: 'Review the sticky note preview below and click **Confirm** to save.',
        operation: makeOperation({
          toolName: 'note.create',
          actionType: 'CREATE',
          entity: 'Sticky Note',
          title: 'Create Sticky Note',
          summary: 'Saves directly to your Sticky Notes board.',
          editableFields: [
            { key: 'title', label: 'Title', type: 'text', required: true, value: cleaned ? cleaned.slice(0, 60) : 'Studio Note' },
            { key: 'content', label: 'Note Content', type: 'textarea', value: cleaned || '' },
            { key: 'color', label: 'Color', type: 'select', options: ['#FDF4E3', '#EFF5F0', '#EEF4FA', '#FCF0EE'], default: '#FDF4E3' }
          ]
        })
      };
    }

    if (isProject) {
      const nameGuess = cleanEntityQuery(
        clean,
        /\b(create|craete|crate|creat|cerate|add|new|make|one|a|an|1|project|projects|projct|proyect|named|called|title|priority|high|low|medium|urgent|please|pls|banavo|umero|navu)\b/gi
      );
      const priority = parsePriorityToken(clean) || 'MEDIUM';
      const due = parseTomorrowOrTodayYmd(clean);
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'project.create',
        reply: 'Fill in the project details below and press **Confirm Project** to create.',
        operation: makeOperation({
          toolName: 'project.create',
          actionType: 'CREATE',
          entity: 'Project',
          title: 'Create New Project',
          summary: 'Creates a live studio project in your workspace.',
          editableFields: [
            { key: 'name', label: 'Project Name', type: 'text', required: true, placeholder: 'e.g. Villa 402 Residence', value: nameGuess },
            { key: 'priority', label: 'Priority', type: 'select', options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], value: priority },
            { key: 'expectedEndDate', label: 'Expected End Date', type: 'date', value: due },
            { key: 'clientName', label: 'Client Name', type: 'text', placeholder: 'e.g. Mr. Patel', value: '' },
            { key: 'city', label: 'Site City', type: 'text', placeholder: 'e.g. Ahmedabad', value: '' },
            { key: 'budgetRupees', label: 'Budget (INR)', type: 'number', placeholder: 'e.g. 1500000', value: '' },
            { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Scope or design notes...', value: '' }
          ]
        })
      };
    }

    if (isUser) {
      if (!isOwnerOrAdmin) {
        return {
          type: 'ANSWER',
          tone: 'warning',
          tool: 'team.inviteUser',
          reply: 'Only **OWNER** or **ADMIN** can invite new team users. Ask your studio owner for access.'
        };
      }
      const emailMatch = clean.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      const nameGuess = cleanEntityQuery(
        clean.replace(emailMatch?.[0] || '', ''),
        /\b(create|craete|crate|creat|add|new|invite|register|one|a|an|user|users|usr|team|member|members|staff|admin|please|pls|banavo|umero|navu)\b/gi
      );
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'team.inviteUser',
        risk: 'high',
        reply: 'Fill in the user details below and press **Confirm User** to send an invite.',
        operation: makeOperation({
          toolName: 'team.inviteUser',
          actionType: 'CREATE',
          entity: 'User',
          title: 'Invite Team User',
          summary: 'Sends an invitation email and allocates 1 workspace seat.',
          risk: 'high',
          editableFields: [
            { key: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'e.g. Priya Shah', value: nameGuess },
            { key: 'email', label: 'Email', type: 'email', required: true, placeholder: 'priya@studio.com', value: emailMatch?.[0] || '' },
            { key: 'role', label: 'Role', type: 'select', options: ['MEMBER', 'ADMIN'], value: /\badmin\b/i.test(lower) ? 'ADMIN' : 'MEMBER' },
            { key: 'mobile', label: 'Mobile', type: 'text', placeholder: 'Optional phone number', value: '' },
            { key: 'designation', label: 'Designation', type: 'text', placeholder: 'e.g. Senior Architect', value: '' }
          ]
        })
      };
    }

    if (isClient || isPartner || isEmployee) {
      const entity = isPartner ? 'Partner' : isEmployee ? 'Employee' : 'Client';
      const toolName = isPartner ? 'partner.create' : isEmployee ? 'employee.create' : 'client.create';
      const nameGuess = cleanEntityQuery(
        clean,
        /\b(create|craete|crate|creat|add|new|one|a|an|client|clients|partner|partners|vendor|vendors|employee|employees|emp|banavo|umero|please)\b/gi
      );
      return {
        type: 'CONFIRM_REQUIRED',
        tool: toolName,
        reply: `Enter ${entity.toLowerCase()} details below and confirm to save in Directory.`,
        operation: makeOperation({
          toolName,
          actionType: 'CREATE',
          entity,
          title: `Add ${entity}`,
          summary: `Creates a new ${entity} entry in Studio Directory.`,
          editableFields: [
            { key: 'name', label: 'Name', type: 'text', required: true, value: nameGuess },
            { key: 'phone', label: 'Phone', type: 'text', placeholder: 'Optional phone', value: '' },
            { key: 'email', label: 'Email', type: 'email', placeholder: 'Optional email', value: '' },
            {
              key: isPartner ? 'category' : isEmployee ? 'designation' : 'companyName',
              label: isPartner ? 'Category' : isEmployee ? 'Designation' : 'Company Name',
              type: 'text',
              value: ''
            }
          ]
        })
      };
    }

    if (isLead) {
      const nameGuess = cleanEntityQuery(
        clean,
        /\b(create|craete|crate|creat|add|new|one|a|an|lead|leads|enquiry|inquiry|prospect|banavo|umero|please)\b/gi
      );
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'lead.create',
        reply: 'Review lead details below and confirm to add to your pipeline.',
        operation: makeOperation({
          toolName: 'lead.create',
          actionType: 'CREATE',
          entity: 'Lead',
          title: 'Create Lead Enquiry',
          summary: 'Adds a new prospect to your leads pipeline.',
          editableFields: [
            { key: 'name', label: 'Lead Name', type: 'text', required: true, value: nameGuess },
            { key: 'phone', label: 'Phone', type: 'text', value: '' },
            { key: 'email', label: 'Email', type: 'email', value: '' },
            { key: 'source', label: 'Source', type: 'text', placeholder: 'e.g. Referral, Instagram', value: '' },
            { key: 'notes', label: 'Notes', type: 'textarea', value: '' }
          ]
        })
      };
    }

    if (isApproval) {
      const titleGuess = cleanEntityQuery(
        clean,
        /\b(create|craete|crate|creat|add|new|request|approval|approvals|aproval|banavo|please)\b/gi
      );
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'approval.create',
        reply: 'Select project and approval details below to submit for client review.',
        operation: makeOperation({
          toolName: 'approval.create',
          actionType: 'CREATE',
          entity: 'Approval',
          title: 'Create Approval Request',
          summary: 'Creates a client approval item under the selected project.',
          editableFields: [
            { key: 'title', label: 'Title', type: 'text', required: true, value: titleGuess },
            { key: 'projectId', label: 'Project', type: 'projectSelect', required: true, value: '' },
            { key: 'type', label: 'Type', type: 'select', options: ['DRAWING', 'FILE', 'BOARD', 'LIBRARY_ITEM', 'QUOTATION'], value: 'DRAWING' },
            { key: 'dueDate', label: 'Due Date', type: 'date', value: parseTomorrowOrTodayYmd(clean) },
            { key: 'message', label: 'Message', type: 'textarea', value: '' }
          ]
        })
      };
    }

    // Default Create -> Task
    const titleGuess = cleanEntityQuery(
      clean,
      /\b(create|craete|crate|creat|cerate|add|new|make|one|a|an|1|task|tasks|taks|tsak|assign|for|in|due|tomorrow|today|kal|kale|aaje|priority|high|medium|low|urgent|banavo|umero|navu|please|pls)\b/gi
    );
    return {
      type: 'CONFIRM_REQUIRED',
      tool: 'task.create',
      reply: 'Review and edit the task details below, choose a project, and press **Confirm Task**.',
      operation: makeOperation({
        toolName: 'task.create',
        actionType: 'CREATE',
        entity: 'Task',
        title: 'Create Task',
        summary: 'Creates a live task in the selected project.',
        editableFields: [
          { key: 'title', label: 'Task Title', type: 'text', required: true, placeholder: 'e.g. Site visit & measurements', value: titleGuess },
          { key: 'projectId', label: 'Project', type: 'projectSelect', required: true, value: '' },
          { key: 'priority', label: 'Priority', type: 'select', options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], value: parsePriorityToken(clean) || 'MEDIUM' },
          { key: 'dueDate', label: 'Due Date', type: 'date', value: parseTomorrowOrTodayYmd(clean) },
          { key: 'description', label: 'Description', type: 'textarea', value: '' }
        ]
      })
    };
  }

  // 9. UPDATE (Punctuation-safe + fuzzy matching + candidate chips!)
  if (intent === 'update') {
    const newPriority = parsePriorityToken(clean);
    const newStatus = parseStatusToken(clean);
    const q = cleanEntityQuery(
      clean,
      /\b(update|udpate|updat|change|chagne|chng|edit|modify|mark|set|move|task|tasks|taks|project|projects|projct|status|priority|to|as|karo|badlo|completed|complete|done|pending|in\s*progress|in\s*review|todo|low|medium|high|urgent|puru|baki|chalu|please|pls)\b/gi
    );

    if (isProject && !isTask) {
      const res = await projectService.getProjects({ limit: 50, ...(q ? { search: q } : {}) }).catch(() => ({ data: [] }));
      const list = Array.isArray(res) ? res : res?.data || res?.projects || [];
      const matches = fuzzyFindRecords(list, q, ['name', 'title', 'code']);
      if (matches.length === 0) {
        return { type: 'ANSWER', tone: 'warning', reply: q ? `No project matched "${q}".` : 'Specify which project to update.' };
      }
      const target = matches[0];
      const changes = {};
      if (newStatus) changes.status = [target.status || 'NOT_STARTED', newStatus];
      if (newPriority) changes.priority = [target.priority || 'MEDIUM', newPriority];
      if (!Object.keys(changes).length) {
        return {
          type: 'CLARIFICATION',
          reply: `What would you like to change on project "${target.name || target.title}"?`,
          candidates: [
            { label: 'Mark In Progress', command: `update project "${target.name || target.title}" status in progress` },
            { label: 'Mark Completed', command: `update project "${target.name || target.title}" status completed` },
            { label: 'Set Priority High', command: `update project "${target.name || target.title}" priority high` }
          ]
        };
      }
      return {
        type: 'CONFIRM_REQUIRED',
        tool: 'project.update',
        reply: `Review the changes for project "${target.name || target.title}" and confirm.`,
        operation: makeOperation({
          toolName: 'project.update',
          actionType: 'UPDATE',
          entity: 'Project',
          title: `Update ${target.name || target.title}`,
          recordId: getItemId(target),
          previous: { status: target.status, priority: target.priority },
          updates: { ...(newStatus ? { status: newStatus } : {}), ...(newPriority ? { priority: newPriority } : {}) },
          preview: { recordId: getItemId(target), label: target.name || target.title, changes }
        })
      };
    }

    // Default update -> Task (handles `task : "testing from Nexalliance" change priority low`!)
    const res = await taskService.getTasks({ limit: 100, ...(q ? { search: q } : {}) }).catch(() => ({ data: [] }));
    let list = normalizeTaskListResponse(res);
    let matches = fuzzyFindRecords(list, q, ['title', 'name', 'taskNo', 'code']);
    if (!matches.length && q) {
      // Retry broad fetch without server search filter in case backend search is case/punctuation strict
      const broad = await taskService.getTasks({ limit: 100 }).catch(() => ({ data: [] }));
      list = normalizeTaskListResponse(broad);
      matches = fuzzyFindRecords(list, q, ['title', 'name', 'taskNo', 'code']);
    }

    if (!matches.length) {
      return {
        type: 'ANSWER',
        tone: 'warning',
        tool: 'task.update',
        reply: q
          ? `No task matched "${q}". Try opening **Master Task** to check the exact title.`
          : 'Please specify which task to update (e.g. `task "Site Inspection" change priority low`).',
        link: { label: 'Open Master Tasks', to: ROUTES.TASKS }
      };
    }

    if (matches.length > 1 && matches[0]?.title?.toLowerCase() !== q.toLowerCase()) {
      return {
        type: 'CLARIFICATION',
        reply: `Found ${matches.length} matching tasks. Click one to update:`,
        candidates: matches.slice(0, 6).map((t) => ({
          label: t.title || t.name,
          meta: `${t.taskNo || ''} ${t.status || ''}`.trim(),
          command: `task "${t.title || t.name}" change ${newStatus ? `status ${newStatus.toLowerCase().replace('_', ' ')}` : ''}${newPriority ? ` priority ${newPriority.toLowerCase()}` : ''}`.trim()
        }))
      };
    }

    const target = matches[0];
    const changes = {};
    if (newStatus) changes.status = [target.status || 'TODO', newStatus];
    if (newPriority) changes.priority = [target.priority || 'MEDIUM', newPriority];
    if (!Object.keys(changes).length) {
      return {
        type: 'CLARIFICATION',
        reply: `What change should I make to "${target.title || target.name}"?`,
        candidates: [
          { label: 'Priority: LOW', command: `task "${target.title || target.name}" change priority low` },
          { label: 'Priority: HIGH', command: `task "${target.title || target.name}" change priority high` },
          { label: 'Status: COMPLETED', command: `task "${target.title || target.name}" status completed` },
          { label: 'Status: IN PROGRESS', command: `task "${target.title || target.name}" status in progress` }
        ]
      };
    }

    return {
      type: 'CONFIRM_REQUIRED',
      tool: 'task.update',
      reply: `Review the before → after preview for "${target.title || target.name}" and click Confirm.`,
      operation: makeOperation({
        toolName: 'task.update',
        actionType: 'UPDATE',
        entity: 'Task',
        title: `Update ${target.title || target.name}`,
        recordId: getItemId(target),
        previous: { status: target.status, priority: target.priority },
        updates: { ...(newStatus ? { status: newStatus } : {}), ...(newPriority ? { priority: newPriority } : {}) },
        preview: { recordId: getItemId(target), label: target.title || target.name, changes }
      })
    };
  }

  // 10. READ queries (fixed `getMyTasks` flattening + real error surfacing!)
  if (isSeat) {
    const seats = await teamService.getSeats();
    const used = seats?.used ?? seats?.seatsUsed ?? seats?.activeCount ?? 0;
    const limit = seats?.limit ?? seats?.seatLimit ?? 10;
    const remaining = Math.max(0, limit - used);
    return {
      type: 'STATS',
      tool: 'team.seats',
      reply: `${used} of ${limit} seats used. ${remaining} seat${remaining === 1 ? '' : 's'} remaining.`,
      stats: [
        { label: 'Used', value: used },
        { label: 'Limit', value: limit },
        { label: 'Available', value: remaining }
      ],
      link: { label: 'Open Team', to: ROUTES.TEAM }
    };
  }

  if (isUser) {
    if (!isOwnerOrAdmin) {
      return { type: 'ANSWER', tone: 'warning', reply: 'Only OWNER or ADMIN can view the full team member list.' };
    }
    const res = await teamService.getUsers({ limit: 50 });
    const users = Array.isArray(res) ? res : res?.users || res?.data || [];
    return {
      type: 'LIST',
      tool: 'team.list',
      reply: `Found ${users.length} team member${users.length === 1 ? '' : 's'} in your studio.`,
      heading: 'Team Members',
      countLabel: `${users.length} total`,
      link: { label: 'Open Team', to: ROUTES.TEAM },
      items: users.slice(0, 10).map((u) => ({
        id: getItemId(u),
        title: u.name || u.email,
        meta: u.email || '',
        badge: u.role || 'MEMBER',
        badgeTone: u.role === 'OWNER' ? 'success' : 'neutral',
        to: ROUTES.TEAM
      }))
    };
  }

  if (isFile) {
    const q = cleanEntityQuery(clean, /\b(show|find|list|get|how|many|all|files?|drawings?|pdf|drive|storage|in|my|studio)\b/gi);
    const res = await driveService.search(q || '').catch(() => ({ files: [] }));
    const files = Array.isArray(res) ? res : res?.files || res?.items || res?.data || [];
    return {
      type: 'LIST',
      tool: 'drive.search',
      reply: `Found ${files.length} matching file${files.length === 1 ? '' : 's'}.`,
      heading: 'Files & Drawings',
      countLabel: `${files.length} items`,
      link: { label: 'Open Storage', to: ROUTES.STORAGE },
      items: files.slice(0, 8).map((f) => ({
        id: getItemId(f),
        title: f.name || f.filename || f.title || 'File',
        meta: f.mimeType || f.folderPath || '',
        to: ROUTES.STORAGE
      }))
    };
  }

  if (isClient || isPartner || isEmployee) {
    const q = cleanEntityQuery(clean, /\b(show|find|list|get|how|many|all|clients?|partners?|vendors?|employees?|contacts?|directory|in|my|studio)\b/gi);
    const res = await directoryService.lookup(q || 'a').catch(() => []);
    const list = Array.isArray(res) ? res : [];
    return {
      type: 'LIST',
      tool: 'directory.lookup',
      reply: `Found ${list.length} matching contact${list.length === 1 ? '' : 's'}.`,
      heading: 'Directory Contacts',
      countLabel: `${list.length} items`,
      link: { label: 'Open Directory', to: ROUTES.DIRECTORY },
      items: list.slice(0, 8).map((c) => ({
        id: getItemId(c),
        title: c.name || c.companyName || 'Contact',
        meta: [c.kind, c.phone || c.email].filter(Boolean).join(' · '),
        to: ROUTES.DIRECTORY
      }))
    };
  }

  if (isApproval) {
    const res = await approvalService.getApprovals({ status: 'PENDING', limit: 20 }).catch(() => []);
    const list = Array.isArray(res) ? res : res?.data || res?.approvals || [];
    return {
      type: 'LIST',
      tool: 'approval.pending',
      reply: `Found ${list.length} pending approval${list.length === 1 ? '' : 's'}.`,
      heading: 'Pending Approvals',
      countLabel: `${list.length} pending`,
      link: { label: 'Open Approvals', to: ROUTES.APPROVALS },
      items: list.slice(0, 8).map((a) => ({
        id: getItemId(a),
        title: a.title || a.code || 'Approval',
        meta: a.dueDate ? `Due ${String(a.dueDate).slice(0, 10)}` : '',
        badge: a.status || 'PENDING',
        badgeTone: 'neutral',
        to: ROUTES.APPROVALS
      }))
    };
  }

  if (isLead) {
    const res = await leadService.getLeads({ limit: 20 }).catch(() => []);
    const list = Array.isArray(res) ? res : res?.data || res?.leads || [];
    return {
      type: 'LIST',
      tool: 'lead.list',
      reply: `Found ${list.length} lead${list.length === 1 ? '' : 's'}.`,
      heading: 'Leads Pipeline',
      countLabel: `${list.length} leads`,
      link: { label: 'Open Dashboard', to: ROUTES.DASHBOARD },
      items: list.slice(0, 8).map((l) => ({
        id: getItemId(l),
        title: l.name || l.title || 'Lead',
        meta: l.phone || l.email || '',
        badge: l.stage || l.status || '',
        badgeTone: 'neutral',
        to: ROUTES.DASHBOARD
      }))
    };
  }

  if (isProject) {
    const q = cleanEntityQuery(
      clean,
      /\b(show|list|find|get|how|many|total|all|count|existing|exist|in|my|our|the|software|studio|are|there|status|of|project|projects|projct|proyect|batavo|ketla|pending|active|completed|done|not\s*started)\b/gi
    );
    const statusFilter = parseStatusToken(clean);
    const res = await projectService.getProjects({
      limit: 50,
      ...(statusFilter ? { status: statusFilter } : {})
    });
    const list = Array.isArray(res) ? res : res?.data || res?.projects || [];
    const matches = q ? fuzzyFindRecords(list, q, ['name', 'title', 'code']) : list;
    return {
      type: 'LIST',
      tool: 'project.list',
      reply: `Found ${matches.length} matching project${matches.length === 1 ? '' : 's'}.`,
      heading: 'Projects',
      countLabel: `${matches.length} total`,
      link: { label: 'Open Projects', to: ROUTES.PROJECTS },
      items: matches.slice(0, 10).map((p) => ({
        id: getItemId(p),
        title: p.name || p.title || 'Project',
        meta: [p.code, p.client?.name].filter(Boolean).join(' · '),
        badge: p.status ? String(p.status).replace(/_/g, ' ') : '',
        badgeTone: /complete/i.test(String(p.status || '')) ? 'success' : 'neutral',
        to: getItemId(p) ? `/projects/${getItemId(p)}` : ROUTES.PROJECTS
      }))
    };
  }

  if (isTask || /\b(my work|today|aaje)\b/.test(lower)) {
    const wantsMine = /\b(my|mine|mari|mara)\b/.test(lower);
    const res = wantsMine
      ? await taskService.getMyTasks({ limit: 40 })
      : await taskService.getTasks({ limit: 40 });
    const list = normalizeTaskListResponse(res);
    const statusFilter = parseStatusToken(clean);
    const filtered = statusFilter
      ? list.filter((t) => String(t.status || '').toUpperCase().includes(statusFilter))
      : list;
    return {
      type: 'LIST',
      tool: wantsMine ? 'task.my' : 'task.list',
      reply: `Found ${filtered.length} task${filtered.length === 1 ? '' : 's'}.`,
      heading: wantsMine ? 'My Tasks' : 'Studio Tasks',
      countLabel: `${filtered.length} tasks`,
      link: { label: 'Open Master Tasks', to: ROUTES.TASKS },
      items: filtered.slice(0, 12).map((t) => ({
        id: getItemId(t),
        title: t.title || t.name || 'Task',
        meta: [t.taskNo, t.priority, t.dueDate ? String(t.dueDate).slice(0, 10) : ''].filter(Boolean).join(' · '),
        badge: t.status ? String(t.status).replace(/_/g, ' ') : '',
        badgeTone: /done|complete/i.test(String(t.status || '')) ? 'success' : 'neutral',
        to: ROUTES.TASKS
      }))
    };
  }

  // Fallback friendly help with clickable suggestions
  return {
    type: 'CLARIFICATION',
    tool: 'help',
    reply: 'I did not catch that exact action yet. Try one of these:',
    candidates: [
      { label: 'Project Analysis (Charts)', command: 'Give me project analysis' },
      { label: 'Core ER Diagram', command: 'Show ER diagram' },
      { label: 'Create a Project', command: 'Create a project' },
      { label: 'Create a User', command: 'Create a user' },
      { label: 'Show My Tasks Today', command: 'Show my tasks today' }
    ]
  };
}

/**
 * Execute an approved local operation against the real authenticated `/api/v1/*` services.
 */
export async function executeLocalOperation({ operation, formValues = {}, user }) {
  const tool = operation?.toolName;
  const f = formValues || {};

  if (tool === 'note.create') {
    const title = String(f.title || '').trim() || 'Studio Note';
    const content = String(f.content || '').trim();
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
      title,
      content,
      scope: 'personal',
      projectId: '',
      color: f.color || '#FDF4E3',
      pinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(storageKey, JSON.stringify([newNote, ...existing]));
    window.dispatchEvent(new Event('mm_sticky_notes_updated'));
    return { message: `Sticky note "${title}" saved.`, link: { label: 'Open Sticky Notes', to: ROUTES.STICKY_NOTES } };
  }

  if (tool === 'project.create') {
    const payload = {
      name: String(f.name || '').trim(),
      priority: f.priority || 'MEDIUM',
      ...(f.expectedEndDate ? { expectedEndDate: f.expectedEndDate } : {}),
      ...(f.description ? { description: String(f.description).trim() } : {}),
      ...(f.clientName ? { client: { name: String(f.clientName).trim() } } : {}),
      ...(f.city ? { site: { city: String(f.city).trim() } } : {}),
      ...(f.budgetRupees ? { budgetRupees: Number(f.budgetRupees) } : {})
    };
    const created = await projectService.createProject(payload);
    return {
      message: `Project "${created?.name || payload.name}" created successfully.`,
      link: { label: 'Open Projects', to: ROUTES.PROJECTS }
    };
  }

  if (tool === 'project.update') {
    const pid = operation.recordId;
    if (operation.updates?.status) {
      await projectService.updateProjectStatus(pid, operation.updates.status);
    }
    if (operation.updates?.priority) {
      await projectService.updateProject(pid, { priority: operation.updates.priority });
    }
    return {
      message: `Updated project "${operation.preview?.label || 'Project'}".`,
      link: { label: 'Open Projects', to: `/projects/${pid}` },
      undo: { entity: 'Project', recordId: pid, title: operation.preview?.label || 'Project', previous: operation.previous }
    };
  }

  if (tool === 'project.delete') {
    await projectService.deleteProject(operation.recordId);
    return { message: `Project "${operation.preview?.label || 'Project'}" moved to 30-day trash.` };
  }

  if (tool === 'task.create') {
    const created = await taskService.createProjectTask(f.projectId, {
      title: String(f.title || '').trim(),
      priority: f.priority || 'MEDIUM',
      dueDate: f.dueDate || undefined,
      description: f.description || undefined
    });
    return {
      message: `Task "${created?.title || f.title}" created successfully.`,
      link: { label: 'Open Master Tasks', to: ROUTES.TASKS }
    };
  }

  if (tool === 'task.update') {
    const tid = operation.recordId;
    if (operation.updates?.status) {
      await taskService.updateTaskStatus(tid, operation.updates.status);
    }
    if (operation.updates?.priority) {
      await taskService.updateTask(tid, { priority: operation.updates.priority });
    }
    return {
      message: `Updated task "${operation.preview?.label || 'Task'}". You can undo below.`,
      link: { label: 'Open Master Tasks', to: ROUTES.TASKS },
      undo: { entity: 'Task', recordId: tid, title: operation.preview?.label || 'Task', previous: operation.previous }
    };
  }

  if (tool === 'task.delete') {
    await taskService.deleteTask(operation.recordId);
    return { message: `Task "${operation.preview?.label || 'Task'}" deleted.` };
  }

  if (tool === 'team.inviteUser') {
    await teamService.inviteUser({
      name: f.name,
      email: f.email,
      role: f.role || 'MEMBER',
      mobile: f.mobile,
      designation: f.designation
    });
    return {
      message: `Invited "${f.name}" (${f.email}) as ${f.role || 'MEMBER'}.`,
      link: { label: 'Open Team', to: ROUTES.TEAM }
    };
  }

  if (tool === 'client.create') {
    const created = await directoryService.createClient(f);
    return { message: `Client "${created?.name || f.name}" added.`, link: { label: 'Open Directory', to: ROUTES.DIRECTORY } };
  }
  if (tool === 'partner.create') {
    const created = await directoryService.createPartner(f);
    return { message: `Partner "${created?.name || f.name}" added.`, link: { label: 'Open Directory', to: `${ROUTES.DIRECTORY}?tab=partners` } };
  }
  if (tool === 'employee.create') {
    const created = await directoryService.createEmployee(f);
    return { message: `Employee "${created?.name || f.name}" added.`, link: { label: 'Open Directory', to: ROUTES.DIRECTORY } };
  }
  if (tool === 'lead.create') {
    const created = await leadService.createLead(f);
    return { message: `Lead "${created?.name || f.name}" created.`, link: { label: 'Open Dashboard', to: ROUTES.DASHBOARD } };
  }
  if (tool === 'approval.create') {
    const created = await approvalService.createProjectApproval(f.projectId, {
      title: f.title,
      type: f.type || 'DRAWING',
      dueDate: f.dueDate || undefined,
      message: f.message || undefined
    });
    return { message: `Approval "${created?.title || f.title}" created.`, link: { label: 'Open Approvals', to: ROUTES.APPROVALS } };
  }

  throw new Error(`Unsupported operation: ${tool}`);
}
