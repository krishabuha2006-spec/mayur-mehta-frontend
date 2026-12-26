/**
 * Approved Tool Registry — Single Source of Truth
 * Conforms to Voice Assistant Documentation (2).pdf Section 8.
 */
export const TOOL_REGISTRY = {
  find_tasks: {
    name: 'find_tasks',
    description: 'Search tasks by status, priority, assignee, or due date.',
    mutating: false,
    confirm: 'NONE'
  },
  create_task: {
    name: 'create_task',
    description: 'Create a new task after editable preview confirmation.',
    mutating: true,
    confirm: 'PREVIEW'
  },
  update_task: {
    name: 'update_task',
    description: 'Update task status or priority after old-vs-new preview confirmation.',
    mutating: true,
    confirm: 'PREVIEW'
  },
  delete_task: {
    name: 'delete_task',
    description: 'Soft delete a task (requires explicit Delete button press).',
    mutating: true,
    confirm: 'BUTTON_ONLY'
  },
  find_projects: {
    name: 'find_projects',
    description: 'List or check status of studio projects.',
    mutating: false,
    confirm: 'NONE'
  },
  create_project: {
    name: 'create_project',
    description: 'Create a new studio project after editable preview confirmation.',
    mutating: true,
    confirm: 'PREVIEW'
  },
  find_contact: {
    name: 'find_contact',
    description: 'Lookup client, vendor, or partner phone/email.',
    mutating: false,
    confirm: 'NONE'
  },
  find_files: {
    name: 'find_files',
    description: 'Search drawings, PDFs, and shared files.',
    mutating: false,
    confirm: 'NONE'
  },
  seat_status: {
    name: 'seat_status',
    description: 'Show active seat usage and remaining plan limit.',
    mutating: false,
    confirm: 'NONE'
  },
  list_users: {
    name: 'list_users',
    description: 'List team members (Owner/Admin only).',
    mutating: false,
    confirm: 'NONE'
  },
  navigate_page: {
    name: 'navigate_page',
    description: 'Navigate to a Studio page (Dashboard, Projects, Tasks, Directory, Team, Settings, etc.).',
    mutating: false,
    confirm: 'NONE'
  },
  create_note: {
    name: 'create_note',
    description: 'Create a new Sticky Note after editable preview confirmation.',
    mutating: true,
    confirm: 'PREVIEW'
  },
  calculate: {
    name: 'calculate',
    description: 'Safe GST, percentage, discount, and arithmetic calculator (no eval).',
    mutating: false,
    confirm: 'NONE'
  },
  get_summary: {
    name: 'get_summary',
    description: 'Return today’s studio summary / morning briefing.',
    mutating: false,
    confirm: 'NONE'
  }
};

export function getToolMeta(toolName) {
  return TOOL_REGISTRY[toolName] || null;
}

export function listTools() {
  return Object.values(TOOL_REGISTRY);
}
