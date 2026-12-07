import { useEffect, useState } from "react";
import client from "../../api/client";

export default function AdminAuditLogs() {
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await client.get("/admin/audit-logs/", { params: { page } });
      setRows(data.results);
      setCount(data.count);
    } catch {
      setLoadError("Could not load audit records. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const totalPages = Math.max(1, Math.ceil(count / 20));

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
        <span>Security &amp; Audit Logs</span>
      </h1>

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
              <th>Timestamp</th>
              <th>Admin Operator</th>
              <th>Action</th>
              <th>Target Account</th>
              <th>Details</th>
              <th>IP Address</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>Loading audit records…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "2.5rem" }}>No audit log entries recorded yet.</td></tr>}
            {!loading && rows.map((log) => (
              <tr key={log.id}>
                <td data-label="Timestamp" style={{ color: "var(--text-secondary)", fontSize: "0.85rem", whiteSpace: "nowrap" }}>
                  {new Date(log.created_at).toLocaleString()}
                </td>
                <td data-label="Admin" style={{ fontWeight: 600, color: "var(--accent-primary)" }}>{log.admin_username || "—"}</td>
                <td data-label="Action">
                  <span className="action-badge">
                    {log.action}
                  </span>
                </td>
                <td data-label="Target" style={{ color: "var(--text-primary)" }}>{log.target_username || "—"}</td>
                <td data-label="Details" style={{ color: "var(--text-secondary)" }}>{log.description}</td>
                <td data-label="IP Address" style={{ color: "var(--text-muted)", fontFamily: "monospace", fontSize: "0.85rem" }}>
                  {log.ip_address || "—"}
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
