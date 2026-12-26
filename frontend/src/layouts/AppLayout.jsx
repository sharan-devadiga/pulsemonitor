import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import { Activity, Bell, Building2, LayoutDashboard, LogOut, Menu, ShieldAlert, UserCircle, Users, X, Mail, Settings, ScrollText } from "lucide-react";
import { Logo } from "../components/Logo.jsx";
import { OrganizationSwitcher } from "../features/organization/OrganizationSwitcher.jsx";
import { logout } from "../app/authSlice.js";
import { selectCurrentOrganization } from "../app/organizationSlice.js";
import { can } from "../utils/roles.js";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/feedback.jsx";

const link =
  "flex items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium text-muted hover:bg-sunken hover:text-ink aria-[current=page]:bg-sunken aria-[current=page]:text-ink";

function NavItem({ to, icon: Icon, children, onNavigate, end = false }) {
  return (
    <NavLink to={to} end={end} className={link} onClick={onNavigate}>
      <Icon className="size-4" aria-hidden="true" />
      {children}
    </NavLink>
  );
}

function Group({ title, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-2.5 pb-1 text-xs text-muted">{title}</p>
      {children}
    </div>
  );
}

function Sidebar({ onNavigate }) {
  const organization = useSelector(selectCurrentOrganization);
  const role = organization?.role;

  return (
    <div className="flex h-full flex-col gap-6">
      <div className="px-2.5">
        <Logo />
      </div>
      <OrganizationSwitcher onNavigate={onNavigate} />
      <nav className="flex flex-1 flex-col gap-5 overflow-y-auto" aria-label="Main">
        <Group title="Monitoring">
          <NavItem to="/" icon={LayoutDashboard} end onNavigate={onNavigate}>Dashboard</NavItem>
          <NavItem to="/monitors" icon={Activity} onNavigate={onNavigate}>Monitors</NavItem>
          <NavItem to="/incidents" icon={ShieldAlert} onNavigate={onNavigate}>Incidents</NavItem>
        </Group>
        <Group title="Organization">
          <NavItem to="/organization/members" icon={Users} onNavigate={onNavigate}>Members</NavItem>
          {can.manageMembers(role) ? (
            <NavItem to="/organization/invitations" icon={Mail} onNavigate={onNavigate}>Invitations</NavItem>
          ) : null}
          <NavItem to="/organization/settings" icon={Building2} onNavigate={onNavigate}>Settings</NavItem>
        </Group>
        <Group title="Notifications">
          <NavItem to="/notifications/preferences" icon={Bell} onNavigate={onNavigate}>Preferences</NavItem>
          {can.viewNotificationLogs(role) ? (
            <NavItem to="/notifications/logs" icon={ScrollText} onNavigate={onNavigate}>Delivery log</NavItem>
          ) : null}
        </Group>
        <Group title="Account">
          <NavItem to="/account/profile" icon={UserCircle} onNavigate={onNavigate}>Profile</NavItem>
          <NavItem to="/account/settings" icon={Settings} onNavigate={onNavigate}>Account settings</NavItem>
        </Group>
      </nav>
    </div>
  );
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const organization = useSelector(selectCurrentOrganization);

  const onLogout = async () => {
    await dispatch(logout());
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen border-r border-line bg-surface p-4 lg:block">
        <Sidebar />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface p-4">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-control p-1 text-muted hover:bg-sunken">
              <X className="size-4" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-control p-1.5 text-muted hover:bg-sunken lg:hidden">
              <Menu className="size-5" />
            </button>
            <span className="truncate text-sm text-muted">{organization?.name}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm sm:inline">{user?.email}</span>
            <Button size="sm" onClick={onLogout}>
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {organization ? (
            <Outlet key={organization.id} />
          ) : (
            <EmptyState title="No organization selected" description="Create an organization or accept an invitation to get started." />
          )}
        </main>
      </div>
    </div>
  );
}
