/**
 * Verified Studio Mermaid Diagrams — aligned with JARVIS_MASTER_FRONTEND_PRD (1).md Section 9.3
 * and real Mongoose models in Mayur-Maheta-Backend.
 */
export const JARVIS_DIAGRAMS = {
  coreEr: {
    diagramKind: 'er',
    title: 'Mayur Mehta Studio — Core ER Diagram',
    description:
      'Entity relationships across Projects, Clients, Tasks, Drawings, RFQs, Approvals, Site Visits, Meetings, and Billing.',
    relatedLinks: [
      { label: 'Projects', to: '/projects' },
      { label: 'Directory', to: '/directory' },
      { label: 'Approvals', to: '/approvals' }
    ],
    mermaidCode: `erDiagram
  COMPANY ||--o{ USER : employs
  COMPANY ||--o{ LEAD : captures
  LEAD ||--o| CLIENT : converts_to
  CLIENT ||--o{ PROJECT : commissions
  PROJECT ||--o{ PROJECT_STAGE : has_stages
  PROJECT ||--o{ TASK : tracks
  TASK ||--o{ TIME_LOG : records_hours
  TASK ||--o{ TASK_REVIEW_EVENT : reviews
  PROJECT ||--o{ DRAWING : controls
  DRAWING ||--o{ DRAWING_VERSION : versions
  PROJECT ||--o{ APPROVAL_REQUEST : submits
  APPROVAL_REQUEST ||--o{ APPROVAL_ITEM : contains
  PROJECT ||--o{ RFQ : requests_quotes
  PARTNER ||--o{ VENDOR_QUOTE : submits
  RFQ ||--o{ VENDOR_QUOTE : receives
  RFQ ||--o{ WORK_ORDER : awards
  PROJECT ||--o{ CLIENT_QUOTATION : quotes_client
  PROJECT ||--o{ CLIENT_INVOICE : bills
  CLIENT_INVOICE ||--o{ CLIENT_RECEIPT : collects
  PROJECT ||--o{ SITE_VISIT : inspects
  SITE_VISIT ||--o{ SITE_PHOTO : attaches
  PROJECT ||--o{ MEETING : schedules
  MEETING ||--o{ MEETING_ACTION : spawns`
  },
  studioWorkflow: {
    diagramKind: 'flowchart',
    title: 'End-to-End Studio Project Workflow',
    description:
      'Complete lifecycle from initial enquiry through design, procurement, site execution, approval, and payment.',
    relatedLinks: [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Projects', to: '/projects' },
      { label: 'Procurement', to: '/procurement' }
    ],
    mermaidCode: `flowchart LR
  A["Lead Enquiry"] --> B["Convert to Client"]
  B --> C["Create Project & Stages"]
  C --> D["Drawings & GFC Versions"]
  C --> E["Assign Team & Tasks"]
  D --> F["RFQ & Vendor Quotes"]
  F --> G["Award & Work Orders"]
  D --> H["Client Approval Request"]
  H -->|Approved| I["Site Visits & Photos"]
  H -->|Changes Requested| D
  G --> I
  I --> J["Client Quotation & Invoice"]
  J --> K["Receipt & Handover"]`
  },
  approvalWorkflow: {
    diagramKind: 'state',
    title: 'Client Approval & Revision Lifecycle',
    description: 'How drawings, boards, and quotations move between Studio and Client Portal.',
    relatedLinks: [
      { label: 'Pending Request', to: '/approvals?tab=pending' },
      { label: 'Revisions', to: '/approvals?tab=revisions' }
    ],
    mermaidCode: `stateDiagram-v2
  [*] --> PENDING : Create Request
  PENDING --> APPROVED : Client Approves (or On-Behalf)
  PENDING --> CHANGES_REQUESTED : Ask Changes
  PENDING --> REJECTED : Client Rejects
  PENDING --> WITHDRAWN : Studio Withdraws
  CHANGES_REQUESTED --> PENDING : Revise (R2, R3...)
  REJECTED --> PENDING : Revise & Resubmit
  APPROVED --> PENDING : Reopen Item
  APPROVED --> [*]`
  },
  procurementWorkflow: {
    diagramKind: 'flowchart',
    title: 'Procurement Workflow (RFQ -> Work Order -> Client Quotation)',
    description:
      'Vendor bidding, sealed comparison, award, site progress updates, and client markup quotation.',
    relatedLinks: [{ label: 'Procurement', to: '/procurement' }],
    mermaidCode: `flowchart LR
  A["Create RFQ + Items"] --> B["Invite Vendors / Partners"]
  B --> C["Sealed Vendor Quotes"]
  C --> D["Close RFQ & Compare"]
  D --> E["Award Winner"]
  E --> F["Issue Work Order"]
  F --> G["Work Updates + Photos"]
  D --> H["Prepare Client Quotation"]
  H --> I["Send for Client Approval"]`
  },
  taskWorkflow: {
    diagramKind: 'flowchart',
    title: 'Task Execution & QA Review Workflow',
    description: 'Kanban status flow with optional QA review gate and time tracking.',
    relatedLinks: [{ label: 'Master Task', to: '/tasks' }],
    mermaidCode: `flowchart LR
  A["TODO"] --> B["IN_PROGRESS"]
  B --> C["IN_REVIEW"]
  C -->|Approve| D["DONE"]
  C -->|Reject + Reason| B
  B --> E["CANCELLED"]
  D --> F["Report / Hours Export"]`
  },
  jarvisSecurity: {
    diagramKind: 'sequence',
    title: 'JARVIS Safe Execution Sequence',
    description:
      'How every chat/voice write stays permission-checked, previewed, idempotent, and audited.',
    relatedLinks: [{ label: 'Activity Logs', to: '/logs' }],
    mermaidCode: `sequenceDiagram
  actor U as User
  participant FE as React Widget
  participant BE as /api/v1/jarvis
  participant AI as Gemini 2.5 Flash
  participant DB as MongoDB

  U->>FE: "task: testing change priority low"
  FE->>BE: POST /jarvis/chat (Bearer JWT)
  BE->>AI: Resolve intent + clean params
  AI-->>BE: { tool: "task.update", params }
  BE->>DB: Check role permission + create JarvisOperation
  BE-->>FE: CONFIRM_REQUIRED (5-min expiry + idempotencyKey)
  FE-->>U: Show Before -> After Preview Card
  U->>FE: Click Confirm
  FE->>BE: POST /jarvis/operations/:id/confirm
  BE->>DB: Apply update + JarvisAuditEvent
  BE-->>FE: Success + Undo snapshot`
  }
};

export function pickDiagramForQuery(raw = '') {
  const s = String(raw || '').toLowerCase();
  if (
    s.includes('er') ||
    s.includes('schema') ||
    s.includes('database') ||
    s.includes('relation') ||
    s.includes('table')
  ) {
    return JARVIS_DIAGRAMS.coreEr;
  }
  if (s.includes('approv') || s.includes('revision') || s.includes('aproval')) {
    return JARVIS_DIAGRAMS.approvalWorkflow;
  }
  if (
    s.includes('rfq') ||
    s.includes('vendor') ||
    s.includes('procur') ||
    s.includes('quote') ||
    s.includes('work order')
  ) {
    return JARVIS_DIAGRAMS.procurementWorkflow;
  }
  if (s.includes('task') || s.includes('kanban') || s.includes('review')) {
    return JARVIS_DIAGRAMS.taskWorkflow;
  }
  if (
    s.includes('jarvis') ||
    s.includes('ai') ||
    s.includes('agent') ||
    s.includes('security')
  ) {
    return JARVIS_DIAGRAMS.jarvisSecurity;
  }
  return JARVIS_DIAGRAMS.studioWorkflow;
}
