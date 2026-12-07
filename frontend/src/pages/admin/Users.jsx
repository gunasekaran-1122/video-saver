import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../../api/client";

export default function AdminUsers() {
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [ordering, setOrdering] = useState("-date_joined");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await client.get("/admin/users/", {
        params: { page, search: search || undefined, is_active: activeFilter || undefined, ordering },
      });
      setRows(data.results);
      setCount(data.count);
    } catch (err) {
      setLoadError(describeError(err));
    } finally {
      setLoading(false);
    }
  }

  function describeError(err) {
    const status = err.response?.status;
    if (status === 401) return "Your session expired. Please log in again.";
    if (status === 403) return "You do not have permission to view users.";
    if (status >= 500) return "The server could not load users. Please try again.";
    if (!err.response) return "Cannot reach the server. Check your connection and retry.";
    return "Could not load users. Please try again.";
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, activeFilter, ordering]);

  async function toggleActive(user) {
    try {
      await client.patch(`/admin/users/${user.id}/`, { is_active: !user.is_active });
      await load();
    } catch {
      setLoadError("Could not update this user. Please try again.");
    }
  }

  async function deleteUser(user) {
    if (!confirm(`Permanently delete ${user.username}? This cannot be undone.`)) return;
    try {
      await client.delete(`/admin/users/${user.id}/`);
      await load();
    } catch {
      setLoadError("Could not delete this user. Please try again.");
    }
  }

  const totalPages = Math.max(1, Math.ceil(count / 20));

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        <span>User Management</span>
      </h1>

      <div className="toolbar">
        <input 
          placeholder="Search username or email…" 
          value={search} 
          onChange={(e) => { setPage(1); setSearch(e.target.value); }} 
        />
        <select value={activeFilter} onChange={(e) => { setPage(1); setActiveFilter(e.target.value); }} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </select>
        <select value={ordering} onChange={(e) => { setPage(1); setOrdering(e.target.value); }} aria-label="Sort users">
          <option value="-date_joined">Newest first</option>
          <option value="date_joined">Oldest first</option>
          <option value="-total_downloads">Most downloads</option>
          <option value="username">Username A–Z</option>
        </select>
      </div>

      {loadError && (
        <p className="error" role="alert">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{loadError}</span>
          <button type="button" className="btn-link" onClick={load}>Retry</button>
        </p>
      )}

      <div className="table-wrapper">
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Username</th>
              <th>Email</th>
              <th>Created</th>
              <th>Downloads</th>
              <th>Status</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>Loading users…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>No users found.</td></tr>}
            {!loading && rows.map((u) => (
              <tr key={u.id}>
                <td data-label="Username">
                  <Link to={`/admin/users/${u.id}`} style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                    {u.username}
                  </Link>
                </td>
                <td data-label="Email" style={{ color: "var(--text-secondary)" }}>{u.email}</td>
                <td data-label="Created" style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                  {new Date(u.date_joined).toLocaleDateString()}
                </td>
                <td data-label="Downloads" style={{ fontWeight: 600, color: "var(--accent-primary)" }}>{u.total_downloads}</td>
                <td data-label="Status">
                  <span className={`pill ${u.is_active ? "pill-completed" : "pill-failed"}`}>
                    {u.account_status}
                  </span>
                </td>
                <td data-label="Actions" className="row-actions" style={{ justifyContent: "flex-end" }}>
                  <Link 
                    to={`/admin/users/${u.id}`}
                    className="row-view-link"
                  >
                    View
                  </Link>
                  <button 
                    className={`btn-link status-toggle ${u.is_active ? "is-deactivate" : "is-reactivate"}`}
                    onClick={() => toggleActive(u)}
                  >
                    {u.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                  <button 
                    className="btn-link btn-danger" 
                    onClick={() => deleteUser(u)}
                    style={{ fontSize: "0.85rem" }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next →</button>
      </div>
    </div>
  );
}
