import { Navigate, Outlet, useLocation } from "react-router";
import { useSelector } from "react-redux";
import { PageLoader } from "../components/feedback.jsx";

export function RequireAuth() {
  const status = useSelector((state) => state.auth.status);
  const location = useLocation();

  if (status === "loading") return <PageLoader label="Restoring your session" />;
  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}

export function GuestOnly() {
  const status = useSelector((state) => state.auth.status);
  if (status === "loading") return <PageLoader label="Restoring your session" />;
  if (status === "authenticated") return <Navigate to="/" replace />;
  return <Outlet />;
}
