import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { user, loading, isAdmin } = useAuth();
  if (loading) return <div className="page-loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  // Client-side check is a UX convenience ONLY — every admin API call is
  // re-checked server-side by IsAdminRole regardless of what this renders.
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
