import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import client from "../../api/client";
import { StatusPill } from "../Dashboard";

export default function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [downloads, setDownloads] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      const [userResp, downloadsResp] = await Promise.all([
        client.get(`/admin/users/${id}/`),
        client.get(`/admin/users/${id}/downloads/`),
      ]);
      setUser(userResp.data);
      setDownloads(downloadsResp.data.results);
    } catch {
      setError("Could not load this user.");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function toggleActive() {
    const currentlyActive = user.account_status === "Active";
    try {
      await client.patch(`/admin/users/${id}/`, { is_active: !currentlyActive });
      await load();
    } catch {
      setError("Could not update this user. Please try again.");
    }
  }

  async function deleteUser() {
    if (!confirm(`Permanently delete ${user.username}? This cannot be undone.`)) return;
    try {
      await client.delete(`/admin/users/${id}/`);
      navigate("/admin/users");
    } catch {
      setError("Could not delete this user. Please try again.");
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!user) return <p className="page-loading">Loading user profile…</p>;

  const isActive = user.account_status === "Active";
  const initial = user.username ? user.username.charAt(0).toUpperCase() : "U";

  return (
    <div>
      <div style={{ marginBottom: "1rem" }}>
        <Link to="/admin/users" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          Back to Users
        </Link>
      </div>

      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>
        <span>User Profile</span>
      </h1>

      {/* Hero Glass Info Card */}
      <div className="card admin-user-hero">
        <div className="admin-user-avatar">
          {initial}
        </div>
        <div style={{ flex: 1, minWidth: "220px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.4rem", color: "var(--text-primary)" }}>{user.username}</h2>
            <span className={`pill ${isActive ? "pill-completed" : "pill-failed"}`}>{user.account_status}</span>
            <span className="badge">{user.role}</span>
          </div>
          <div className="muted" style={{ marginTop: "0.25rem" }}>{user.email}</div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, marginBottom: "1.25rem" }}>User Account Details</h2>
        <dl className="detail-list">
          <dt>Full Name</dt><dd>{[user.first_name, user.last_name].filter(Boolean).join(" ") || "—"}</dd>
          <dt>Date Registered</dt><dd>{new Date(user.date_joined).toLocaleString()}</dd>
          <dt>Last Active</dt><dd>{user.last_login ? new Date(user.last_login).toLocaleString() : "Never logged in"}</dd>
          <dt>Total Downloads</dt><dd style={{ color: "var(--accent-primary)" }}>{user.total_downloads}</dd>
          <dt>Successful</dt><dd style={{ color: "var(--ok)" }}>{user.successful_downloads}</dd>
          <dt>Failed</dt><dd style={{ color: "var(--danger)" }}>{user.failed_downloads}</dd>
        </dl>
        <div className="row-actions" style={{ marginTop: "1.5rem", borderTop: "1px solid var(--glass-border)", paddingTop: "1.25rem" }}>
          <button 
            type="button" 
            onClick={toggleActive} 
            style={{ 
              background: isActive ? "var(--warn-bg)" : "var(--ok-bg)",
              borderColor: isActive ? "var(--warn-border)" : "var(--ok-border)",
              color: isActive ? "var(--warn)" : "var(--ok)",
              boxShadow: "none"
            }}
          >
            {isActive ? "Deactivate User" : "Reactivate User"}
          </button>
          <button type="button" className="btn-danger" onClick={deleteUser}>
            Permanently Delete User
          </button>
        </div>
      </div>

      <h2>Complete Download History ({downloads.length})</h2>
      <div className="table-wrapper">
        <table className="table table-stack">
          <thead>
            <tr>
              <th>File</th>
              <th>Platform</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {downloads.length === 0 && (
              <tr><td colSpan={4} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>No downloads found for this user.</td></tr>
            )}
            {downloads.map((d) => (
              <tr key={d.id}>
                <td data-label="File" style={{ fontWeight: 600 }}>{d.file_name}</td>
                <td data-label="Platform">
                  <span className="inline-chip" data-platform={d.platform}>
                    {d.platform}
                  </span>
                </td>
                <td data-label="Status"><StatusPill status={d.status} /></td>
                <td data-label="Date" style={{ color: "var(--text-secondary)" }}>{new Date(d.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
