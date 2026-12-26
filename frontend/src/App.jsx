import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { PageLoader } from "./components/feedback.jsx";
import { Toaster } from "./components/Toaster.jsx";
import { AppLayout } from "./layouts/AppLayout.jsx";
import { AuthLayout } from "./layouts/AuthLayout.jsx";
import { GuestOnly, RequireAuth } from "./layouts/guards.jsx";
import { LoginPage } from "./features/auth/LoginPage.jsx";
import { RegisterPage } from "./features/auth/RegisterPage.jsx";
import { ForgotPasswordPage } from "./features/auth/ForgotPasswordPage.jsx";
import { ResetPasswordPage } from "./features/auth/ResetPasswordPage.jsx";
import { AcceptInvitationPage } from "./features/auth/AcceptInvitationPage.jsx";

const DashboardPage = lazy(() => import("./features/dashboard/DashboardPage.jsx").then((module) => ({ default: module.DashboardPage })));
const MonitorsPage = lazy(() => import("./features/monitors/MonitorsPage.jsx").then((module) => ({ default: module.MonitorsPage })));
const MonitorFormPage = lazy(() => import("./features/monitors/MonitorFormPage.jsx").then((module) => ({ default: module.MonitorFormPage })));
const MonitorDetailPage = lazy(() => import("./features/monitors/MonitorDetailPage.jsx").then((module) => ({ default: module.MonitorDetailPage })));
const IncidentsPage = lazy(() => import("./features/incidents/IncidentsPage.jsx").then((module) => ({ default: module.IncidentsPage })));
const IncidentDetailPage = lazy(() => import("./features/incidents/IncidentDetailPage.jsx").then((module) => ({ default: module.IncidentDetailPage })));
const OrganizationSettingsPage = lazy(() => import("./features/organization/OrganizationSettingsPage.jsx").then((module) => ({ default: module.OrganizationSettingsPage })));
const MembersPage = lazy(() => import("./features/organization/MembersPage.jsx").then((module) => ({ default: module.MembersPage })));
const InvitationsPage = lazy(() => import("./features/organization/InvitationsPage.jsx").then((module) => ({ default: module.InvitationsPage })));
const NotificationPreferencesPage = lazy(() => import("./features/notifications/NotificationPreferencesPage.jsx").then((module) => ({ default: module.NotificationPreferencesPage })));
const NotificationLogsPage = lazy(() => import("./features/notifications/NotificationLogsPage.jsx").then((module) => ({ default: module.NotificationLogsPage })));
const ProfilePage = lazy(() => import("./features/account/ProfilePage.jsx").then((module) => ({ default: module.ProfilePage })));
const AccountSettingsPage = lazy(() => import("./features/account/AccountSettingsPage.jsx").then((module) => ({ default: module.AccountSettingsPage })));

export default function App() {
  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        <Route element={<GuestOnly />}>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<AuthLayout />}>
            <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          </Route>
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="/monitors" element={<MonitorsPage />} />
            <Route path="/monitors/new" element={<MonitorFormPage />} />
            <Route path="/monitors/:id" element={<MonitorDetailPage />} />
            <Route path="/monitors/:id/edit" element={<MonitorFormPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/incidents/:id" element={<IncidentDetailPage />} />
            <Route path="/organization/settings" element={<OrganizationSettingsPage />} />
            <Route path="/organization/members" element={<MembersPage />} />
            <Route path="/organization/invitations" element={<InvitationsPage />} />
            <Route path="/notifications/preferences" element={<NotificationPreferencesPage />} />
            <Route path="/notifications/logs" element={<NotificationLogsPage />} />
            <Route path="/account/profile" element={<ProfilePage />} />
            <Route path="/account/settings" element={<AccountSettingsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
    </>
  );
}
