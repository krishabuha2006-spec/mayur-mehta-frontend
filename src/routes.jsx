import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout/AppLayout';
import { ProtectedRoute } from './components/guards/ProtectedRoute';
import { AdminProtectedRoute } from './components/guards/AdminProtectedRoute';
import { RoleRoute } from './components/guards/RoleGuards';
import { ROLES } from './constants/enums';

// Eager Auth Pages (instant initial render)
import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { SetPasswordPage } from './pages/auth/SetPasswordPage';
import { UnsubscribePage } from './pages/auth/UnsubscribePage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminForgotPasswordPage } from './pages/admin/AdminForgotPasswordPage';
import { AdminResetPasswordPage } from './pages/admin/AdminResetPasswordPage';

// Lazy-loaded Workspace, Portal & Admin Modules (route-level code splitting)
const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((m) => ({ default: m[exportName] || m.default })));

const DashboardPage = lazyNamed(() => import('./pages/dashboard/StudioDashboard'), 'StudioDashboard');
const StudioAgentPage = lazyNamed(() => import('./pages/agent/StudioAgentPage'), 'StudioAgentPage');
const ProjectsPage = lazyNamed(() => import('./pages/projects/ProjectsPage'), 'ProjectsPage');
const ProjectWorkspacePage = lazyNamed(() => import('./pages/projects/ProjectWorkspacePage'), 'ProjectWorkspacePage');
const DrawingsPage = lazyNamed(() => import('./pages/drawings/DrawingsPage'), 'DrawingsPage');
const ProcurementPage = lazyNamed(() => import('./pages/procurement/ProcurementPage'), 'ProcurementPage');
const SiteManagementPage = lazyNamed(() => import('./pages/site/SiteManagementPage'), 'SiteManagementPage');
const MeetingsPage = lazyNamed(() => import('./pages/meetings/MeetingsPage'), 'MeetingsPage');
const LeadsPage = lazyNamed(() => import('./pages/leads/LeadsPage'), 'LeadsPage');
const FinancePage = lazyNamed(() => import('./pages/finance/FinancePage'), 'FinancePage');
const HrPayrollPage = lazyNamed(() => import('./pages/hr/HrPayrollPage'), 'HrPayrollPage');
const IntegrationsHubPage = lazyNamed(() => import('./pages/integrations/IntegrationsHubPage'), 'IntegrationsHubPage');
const TasksPage = lazyNamed(() => import('./pages/tasks/TasksPage'), 'TasksPage');
const ApprovalsPage = lazyNamed(() => import('./pages/approvals/ApprovalsPage'), 'ApprovalsPage');
const LogsPage = lazyNamed(() => import('./pages/logs/LogsPage'), 'LogsPage');
const LibraryPage = lazyNamed(() => import('./pages/library/LibraryPage'), 'LibraryPage');
const StoragePage = lazyNamed(() => import('./pages/storage/StoragePage'), 'StoragePage');
const DirectoryPage = lazyNamed(() => import('./pages/directory/DirectoryPage'), 'DirectoryPage');
const StickyNotesPage = lazyNamed(() => import('./pages/notes/StickyNotesPage'), 'StickyNotesPage');
const ShortcutsPage = lazyNamed(() => import('./pages/shortcuts/ShortcutsPage'), 'ShortcutsPage');
const ChatPage = lazyNamed(() => import('./pages/chat/ChatPage'), 'ChatPage');
const TeamPage = lazyNamed(() => import('./pages/team/TeamPage'), 'TeamPage');
const BillingPage = lazyNamed(() => import('./pages/billing/BillingPage'), 'BillingPage');
const ReportsPage = lazyNamed(() => import('./pages/reports/ReportsPage'), 'ReportsPage');
const AnalyticsPage = lazyNamed(() => import('./pages/analytics/AnalyticsPage'), 'AnalyticsPage');
const SupportTicketsPage = lazyNamed(() => import('./pages/support/SupportTicketsPage'), 'SupportTicketsPage');
const SettingsPage = lazyNamed(() => import('./pages/settings/SettingsPage'), 'SettingsPage');
const SuperAdminPage = lazyNamed(() => import('./pages/admin/SuperAdminPage'), 'SuperAdminPage');
const ClientPortalPage = lazyNamed(() => import('./pages/portal/ClientPortalPage'), 'ClientPortalPage');
const VendorPortalPage = lazyNamed(() => import('./pages/portal/VendorPortalPage'), 'VendorPortalPage');

const RouteFallback = (
  <div style={{ padding: '48px 24px', textAlign: 'center', color: '#7B6F62', fontSize: '13.5px', fontWeight: 500 }}>
    Loading studio workspace...
  </div>
);

import { ROUTES } from './constants/routes';

export function AppRoutes() {
  return (
    <Suspense fallback={RouteFallback}>
    <Routes>
      {/* Tenant Public Auth & Client Portal Routes */}
      <Route path={ROUTES.LOGIN} element={<LoginPage />} />
      <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
      <Route path={ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />
      <Route path={`${ROUTES.RESET_PASSWORD}/:token`} element={<ResetPasswordPage />} />
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path={ROUTES.SET_PASSWORD} element={<SetPasswordPage />} />
      <Route path={`${ROUTES.SET_PASSWORD}/:token`} element={<SetPasswordPage />} />
      <Route path="/auth/set-password" element={<SetPasswordPage />} />
      <Route path="/auth/set-password/:token" element={<SetPasswordPage />} />
      <Route path="/unsubscribe" element={<UnsubscribePage />} />
      <Route path="/public/notifications/unsubscribe" element={<UnsubscribePage />} />
      <Route path="/portal" element={<ClientPortalPage />} />
      <Route path="/portal/:code" element={<ClientPortalPage />} />
      <Route path="/vendor" element={<VendorPortalPage />} />
      <Route path="/vendor/:code" element={<VendorPortalPage />} />

      {/* Super Admin Dedicated Authentication & Console */}
      <Route path={ROUTES.ADMIN_LOGIN} element={<AdminLoginPage />} />
      <Route path={ROUTES.ADMIN_FORGOT_PASSWORD} element={<AdminForgotPasswordPage />} />
      <Route path={ROUTES.ADMIN_RESET_PASSWORD} element={<AdminResetPasswordPage mode="reset" />} />
      <Route path={`${ROUTES.ADMIN_RESET_PASSWORD}/:token`} element={<AdminResetPasswordPage mode="reset" />} />
      <Route path={ROUTES.ADMIN_SET_PASSWORD} element={<AdminResetPasswordPage mode="set" />} />
      <Route path={`${ROUTES.ADMIN_SET_PASSWORD}/:token`} element={<AdminResetPasswordPage mode="set" />} />
      <Route path="/admin/auth/reset-password" element={<AdminResetPasswordPage mode="reset" />} />
      <Route path="/admin/auth/reset-password/:token" element={<AdminResetPasswordPage mode="reset" />} />
      <Route
        path={ROUTES.ADMIN}
        element={
          <AdminProtectedRoute>
            <SuperAdminPage />
          </AdminProtectedRoute>
        }
      />

      {/* Authenticated Workspace App Routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to={ROUTES.DASHBOARD} replace />} />
        <Route path={ROUTES.DASHBOARD} element={<DashboardPage />} />
        <Route path={ROUTES.AGENT} element={<StudioAgentPage />} />
        <Route path={ROUTES.PROJECTS} element={<ProjectsPage />} />
        <Route path={`${ROUTES.PROJECTS}/:projectId`} element={<ProjectWorkspacePage />} />
        <Route path={ROUTES.DRAWINGS} element={<DrawingsPage />} />
        <Route path={ROUTES.PROCUREMENT} element={<ProcurementPage />} />
        <Route path={ROUTES.SITE_MANAGEMENT} element={<SiteManagementPage />} />
        <Route path={ROUTES.MEETINGS} element={<MeetingsPage />} />
        <Route path={ROUTES.LEADS} element={<LeadsPage />} />
        <Route path={ROUTES.FINANCE} element={<FinancePage />} />
        <Route path={ROUTES.HR_PAYROLL} element={<HrPayrollPage />} />
        <Route path={ROUTES.INTEGRATIONS} element={<IntegrationsHubPage />} />
        <Route path={ROUTES.TASKS} element={<TasksPage />} />
        <Route path={ROUTES.APPROVALS} element={<ApprovalsPage />} />
        <Route path={ROUTES.LOGS} element={<LogsPage />} />
        <Route path={ROUTES.LIBRARY} element={<LibraryPage />} />
        <Route path={ROUTES.STORAGE} element={<StoragePage />} />
        <Route path={ROUTES.DIRECTORY} element={<DirectoryPage />} />
        <Route path={ROUTES.STICKY_NOTES} element={<StickyNotesPage />} />
        <Route path={ROUTES.SHORTCUTS} element={<ShortcutsPage />} />
        <Route path={ROUTES.CHAT} element={<ChatPage />} />
        <Route
          path={ROUTES.TEAM}
          element={
            <RoleRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN, ROLES.SUPER_ADMIN]}>
              <TeamPage />
            </RoleRoute>
          }
        />
        <Route
          path={ROUTES.BILLING}
          element={
            <RoleRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN, ROLES.SUPER_ADMIN]}>
              <BillingPage />
            </RoleRoute>
          }
        />
        <Route path={ROUTES.REPORTS} element={<ReportsPage />} />
        <Route path={ROUTES.ANALYTICS} element={<AnalyticsPage />} />
        {/* <Route path={ROUTES.KNOWLEDGE_BASE} element={<KnowledgeBasePage />} /> */}
        <Route path={ROUTES.SUPPORT} element={<SupportTicketsPage />} />
        <Route path={ROUTES.SETTINGS} element={<SettingsPage />} />
      </Route>

      {/* Catch-all redirect */}
      <Route path="*" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
    </Routes>
    </Suspense>
  );
}

export default AppRoutes;
