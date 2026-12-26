import { projectService } from './projectService';
import { taskService } from './taskService';
import { approvalService } from './approvalService';
import { teamService } from './teamService';
import { directoryService } from './directoryService';
import { leadService } from './leadService';

/**
 * Live MongoDB Analytics Adapter — fetches real studio aggregates via existing frontend services.
 * Zero fake numbers! Aligned with JARVIS_MASTER_FRONTEND_PRD (1).md Section 10.2.
 */
export async function buildLiveAnalytics(rawQuery = '') {
  const q = String(rawQuery || '').toLowerCase();
  const wantsProjects = /proj|proect|site|portfolio/.test(q);
  const wantsTasks = /task|taks|work|overdue|todo/.test(q);
  const wantsApprovals = /approv|aproval|pending/.test(q);
  const wantsLeads = /lead|funnel|enquir/.test(q);
  const wantsDirectory = /client|vendor|partner|direct|contact|employee/.test(q);
  const wantsTeam = /team|user|seat|staff/.test(q);

  const [projSum, taskSum, apprSum, seats, dirSum, leadFunnel] = await Promise.all([
    projectService.getProjectSummary().catch(() => null),
    taskService.getTasksSummary().catch(() => null),
    approvalService.getSummary().catch(() => null),
    teamService.getSeats().catch(() => null),
    wantsDirectory ? directoryService.getSummary().catch(() => null) : Promise.resolve(null),
    wantsLeads ? leadService.getFunnel().catch(() => null) : Promise.resolve(null)
  ]);

  const bs = projSum?.byStatus || {};
  const ts = taskSum?.byStatus || {};
  const totalProjects = Number(projSum?.total ?? 0);
  const totalTasks = Number(taskSum?.totalTasks ?? 0);
  const pendingApprovals = Number(apprSum?.pending ?? apprSum?.PENDING ?? 0);
  const seatsUsed = Number(seats?.used ?? seats?.seatsUsed ?? 0);
  const seatsLimit = Number(seats?.limit ?? seats?.seatLimit ?? 10);

  if (wantsLeads && leadFunnel) {
    const stages = Array.isArray(leadFunnel?.stages) ? leadFunnel.stages : [];
    const totalLeads = stages.reduce((a, b) => a + Number(b.count || 0), 0);
    return {
      type: 'ANALYTICS',
      title: 'Leads Pipeline Funnel Analysis',
      summaryText: `Tracking ${totalLeads} total leads across ${stages.length} stages.`,
      highlights: stages.slice(0, 3).map((s) => `${s.name || s.stage}: ${Number(s.count || 0)} leads`),
      kpis: stages.slice(0, 4).map((s) => ({
        label: s.name || s.stage,
        value: Number(s.count || 0)
      })),
      charts: [
        {
          id: 'lead-funnel',
          title: 'Leads by Pipeline Stage',
          chartType: 'bar',
          data: stages.map((s) => ({ name: s.name || s.stage, value: Number(s.count || 0) }))
        }
      ],
      link: { label: 'Open Dashboard', to: '/dashboard' },
      exportFilename: 'Leads_Funnel_Analysis'
    };
  }

  if (wantsDirectory && dirSum) {
    return {
      type: 'ANALYTICS',
      title: 'Directory Analysis (Clients, Partners & Employees)',
      summaryText: `Your directory has ${dirSum.totalClients ?? 0} clients, ${dirSum.totalPartners ?? 0} ACVC partners, and ${dirSum.totalEmployees ?? 0} employees.`,
      kpis: [
        { label: 'Clients', value: dirSum.totalClients ?? 0, color: '#6366F1' },
        { label: 'Partners', value: dirSum.totalPartners ?? 0, color: '#10B981' },
        { label: 'Employees', value: dirSum.totalEmployees ?? 0, color: '#F59E0B' },
        { label: 'Active Clients', value: dirSum.activeClients ?? 0, color: '#06B6D4' }
      ],
      charts: [
        {
          id: 'dir-pie',
          title: 'Directory Distribution',
          chartType: 'pie',
          data: [
            { name: 'Clients', value: Number(dirSum.totalClients || 0) },
            { name: 'Partners', value: Number(dirSum.totalPartners || 0) },
            { name: 'Employees', value: Number(dirSum.totalEmployees || 0) }
          ].filter((x) => x.value > 0)
        }
      ],
      link: { label: 'Open Directory', to: '/directory' },
      exportFilename: 'Directory_Analysis'
    };
  }

  const charts = [];
  if (wantsProjects || (!wantsTasks && !wantsApprovals && !wantsTeam)) {
    charts.push({
      id: 'proj-status',
      title: 'Projects by Status',
      chartType: 'pie',
      data: [
        { name: 'In Progress', value: Number(bs.IN_PROGRESS || 0) },
        { name: 'Completed', value: Number(bs.COMPLETED || 0) },
        { name: 'Not Started', value: Number(bs.NOT_STARTED || 0) },
        { name: 'On Hold', value: Number(bs.ON_HOLD || 0) },
        { name: 'Cancelled', value: Number(bs.CANCELLED || 0) }
      ].filter((x) => x.value > 0)
    });
  }

  if (wantsTasks || (!wantsProjects && !wantsApprovals && !wantsTeam) || totalProjects === 0) {
    charts.push({
      id: 'task-status',
      title: 'Tasks by Status',
      chartType: 'bar',
      data: [
        { name: 'To Do', value: Number(ts.TODO || 0) },
        { name: 'In Progress', value: Number(ts.IN_PROGRESS || 0) },
        { name: 'In Review', value: Number(ts.IN_REVIEW || 0) },
        { name: 'Completed', value: Number(ts.COMPLETED || ts.DONE || 0) }
      ]
    });
  }

  const completedProj = Number(bs.COMPLETED || 0);
  const inProgressProj = Number(bs.IN_PROGRESS || 0);

  return {
    type: 'ANALYTICS',
    title: wantsProjects
      ? 'Project Portfolio Analysis'
      : wantsTasks
        ? 'Tasks & Deliverables Analysis'
        : wantsApprovals
          ? 'Approvals Analysis'
          : wantsTeam
            ? 'Team & Seat Analysis'
            : 'Executive Studio Summary',
    summaryText:
      totalProjects === 0 && totalTasks === 0
        ? 'Your studio currently has 0 projects and 0 tasks created. Say "Create a project" or "Create a task" to get started!'
        : `Studio overview: ${totalProjects} total projects (${inProgressProj} in progress, ${completedProj} completed, ${projSum?.overdue || 0} overdue), ${totalTasks} tasks (${ts.IN_REVIEW || 0} in review), ${pendingApprovals} pending approvals, and ${Math.max(0, seatsLimit - seatsUsed)} free team seats.`,
    highlights: [
      `Project completion: ${totalProjects ? Math.round((completedProj / totalProjects) * 100) : 0}% (${completedProj}/${totalProjects})`,
      `Seat utilization: ${seatsUsed}/${seatsLimit} seats active`,
      pendingApprovals > 0
        ? `${pendingApprovals} client approvals waiting for decision`
        : 'No pending client approvals bottleneck'
    ],
    kpis: [
      { label: 'Projects', value: totalProjects, color: '#6366F1' },
      { label: 'Tasks', value: totalTasks, color: '#10B981' },
      { label: 'Approvals Pending', value: pendingApprovals, color: '#F59E0B' },
      { label: 'Seats Available', value: Math.max(0, seatsLimit - seatsUsed), color: '#EC4899' }
    ],
    charts,
    link: { label: 'Open Full Reports', to: '/reports?tab=task' },
    exportFilename: 'Studio_Analysis'
  };
}
