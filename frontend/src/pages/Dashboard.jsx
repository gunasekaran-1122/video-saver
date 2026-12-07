import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import DownloadStudio from "../components/DownloadStudio";
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      const { data: dashboard } = await client.get("/me/dashboard/");
      setData(dashboard);
      setError("");
    } catch {
      setError("Could not load your dashboard. Please refresh the page.");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error && !data) {
    return (
      <div className="empty-state card">
        <div className="empty-state-icon">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <h3>Dashboard unavailable</h3>
        <p className="muted">{error}</p>
        <button type="button" className="btn-soft" onClick={load}>
          Try again
        </button>
      </div>
    );
  }

  if (!data) return <p className="page-loading">Loading dashboard…</p>;

  const initial = user?.username ? user.username.charAt(0).toUpperCase() : "U";
  const totalDownloads =
    data.total_downloads ??
    (data.youtube_count || 0) + (data.instagram_count || 0) + (data.audio_count || 0);
  const completed = data.completed_count ?? null;

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome card">
        <div className="dashboard-welcome-avatar">
          {user?.avatar_url ? <img src={user.avatar_url} alt="" /> : initial}
        </div>
        <div className="dashboard-welcome-copy">
          <span className="section-eyebrow">Overview</span>
          <h1>Welcome back, {user?.username || "there"}</h1>
          <p className="muted">
            Paste a link below to preview and download media in your preferred quality.
          </p>
        </div>
      </section>

      <div id="new-download">
        <DownloadStudio compact onCompleted={load} />
      </div>

      <div className="stat-grid">
        <StatCard
          label="Total downloads"
          value={totalDownloads}
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          }
        />
        <StatCard
          label="YouTube downloads"
          value={data.youtube_count}
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
              <polygon points="10 15 15 12 10 9 10 15" fill="#ef4444" />
            </svg>
          }
        />
        <StatCard
          label="Instagram downloads"
          value={data.instagram_count}
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ec4899" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
            </svg>
          }
        />
        <StatCard
          label="Audio downloads"
          value={data.audio_count}
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#06b6d4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          }
        />
        <StatCard
          label={completed === null ? "This week" : "Completed"}
          value={completed === null ? data.downloads_this_week : completed}
          icon={
            completed === null ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            )
          }
        />
      </div>

      <div className="section-heading-inline">
        <h2 className="section-inline-title">Recent downloads</h2>
        <Link to="/downloads" className="btn-link">View all</Link>
      </div>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr><th>File</th><th>Platform</th><th>Status</th><th>Date</th></tr>
          </thead>
          <tbody>
            {data.recent.length === 0 && (
              <tr><td colSpan={4} className="muted" style={{ textAlign: "center", padding: "2rem" }}>No downloads yet. Paste a link above to get started!</td></tr>
            )}
            {data.recent.map((d) => (
              <tr key={d.id}>
                <td style={{ fontWeight: 500 }}>{d.file_name}</td>
                <td>
                  <span className="inline-chip" data-platform={d.platform}>{d.platform}</span>
                </td>
                <td><StatusPill status={d.status} /></td>
                <td style={{ color: "var(--text-secondary)" }}>{new Date(d.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Storage details</h2>
      <div className="card storage-card">
        <div className="storage-card-left">
          <div className="storage-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <ellipse cx="12" cy="5" rx="9" ry="3" />
              <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
              <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
            </svg>
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: "1rem" }}>Storage Status</div>
            <div className="muted">{data.storage.total_readable} used by your downloads</div>
          </div>
        </div>
        <div className="storage-free-badge">
          {data.storage.disk_free} free on server disk
        </div>
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon }) {
  return (
    <div className="stat-card">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
        <div className="stat-label">{label}</div>
        {icon && <div>{icon}</div>}
      </div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

export function StatusPill({ status }) {
  return <span className={`pill pill-${status.toLowerCase()}`}>{status}</span>;
}
