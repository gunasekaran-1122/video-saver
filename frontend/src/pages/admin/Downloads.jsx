import { useEffect, useState } from "react";
import client from "../../api/client";
import { StatusPill } from "../Dashboard";

export default function AdminDownloads() {
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await client.get("/admin/downloads/", {
        params: { page, search: search || undefined, platform: platformFilter || undefined, status: statusFilter || undefined },
      });
      setRows(data.results);
      setCount(data.count);
    } catch {
      setLoadError("Could not load the downloads archive. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, platformFilter, statusFilter]);

  async function handleDelete(id) {
    if (!confirm("Delete this download record and file?")) return;
    try {
      await client.delete(`/admin/downloads/${id}/`);
      await load();
    } catch {
      setLoadError("Could not delete this download. Please try again.");
    }
  }

  const totalPages = Math.max(1, Math.ceil(count / 20));

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <ellipse cx="12" cy="5" rx="9" ry="3"/>
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/>
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
        </svg>
        <span>Global Downloads Archive</span>
      </h1>

      <div className="toolbar">
        <input 
          placeholder="Search file, username, email…" 
          value={search} 
          onChange={(e) => { setPage(1); setSearch(e.target.value); }} 
        />
        <select value={platformFilter} onChange={(e) => { setPage(1); setPlatformFilter(e.target.value); }}>
          <option value="">All platforms</option>
          <option value="YouTube">YouTube</option>
          <option value="Instagram">Instagram</option>
          <option value="Audio">Audio</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}>
          <option value="">All statuses</option>
          <option value="PROCESSING">Processing</option>
          <option value="DOWNLOADING">Downloading</option>
          <option value="COMPLETED">Completed</option>
          <option value="FAILED">Failed</option>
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
              <th>File</th>
              <th>Owner</th>
              <th>Platform</th>
              <th>Status</th>
              <th>Date</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>Loading all downloads…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>No downloads found.</td></tr>}
            {!loading && rows.map((d) => (
              <tr key={d.id}>
                <td data-label="File" style={{ fontWeight: 600, maxWidth: "260px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {d.file_name}
                </td>
                <td data-label="Owner" style={{ color: "var(--accent-primary)", fontWeight: 500 }}>{d.owner_username}</td>
                <td data-label="Platform">
                  <span className="inline-chip" data-platform={d.platform}>
                    {d.platform}
                  </span>
                </td>
                <td data-label="Status"><StatusPill status={d.status} /></td>
                <td data-label="Date" style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>{new Date(d.created_at).toLocaleString()}</td>
                <td data-label="Actions" className="row-actions" style={{ justifyContent: "flex-end" }}>
                  <button className="btn-link btn-danger" onClick={() => handleDelete(d.id)} style={{ fontSize: "0.85rem" }}>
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
