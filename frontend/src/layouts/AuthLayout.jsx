import { Outlet } from "react-router";
import { Logo } from "../components/Logo.jsx";

export function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between border-r border-line bg-sunken p-10 lg:flex">
        <Logo />
        <div className="max-w-md">
          <svg viewBox="0 0 400 90" className="mb-8 w-full text-accent" role="img" aria-label="Heartbeat line">
            <path d="M0 55h95l14-34 22 60 20-44 12 18h237" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Know your API is down before your customers do.</h2>
          <p className="mt-4 text-muted">
            Check endpoints on a schedule, open an incident after repeated failures, and email your team when a service goes down or comes back.
          </p>
        </div>
        <p className="text-sm text-muted">Checks run from a hardened worker that refuses private network targets.</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
