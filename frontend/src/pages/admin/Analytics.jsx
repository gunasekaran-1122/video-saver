import { useEffect, useState } from "react";
import client from "../../api/client";
import { StatCard } from "../Dashboard";

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const { data: analytics } = await client.get("/admin/analytics/");
      setData(analytics);
    } catch {
      setError("Could not load platform metrics. Please try again.");
    }
  }

  useEffect(() => {
    load();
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
        <h3>Analytics unavailable</h3>
        <p className="muted">{error}</p>
        <button type="button" className="btn-soft" onClick={load}>Try again</button>
      </div>
    );
  }

  if (!data) return <p className="page-loading">Loading platform metrics…</p>;

  const total = data.total_downloads || 0;

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/>
          <polyline points="17 6 23 6 23 12"/>
        </svg>
        <span>Global System Analytics</span>
      </h1>

      <div className="stat-grid">
        <StatCard
          label="Total users"
          value={data.total_users}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>}
        />
        <StatCard
          label="Active users"
          value={data.active_users}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>}
        />
        <StatCard
          label="Inactive users"
          value={data.inactive_users}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>}
        />
        <StatCard
          label="Total downloads"
          value={data.total_downloads}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/></svg>}
        />
        <StatCard
          label="Completed"
          value={data.completed_downloads}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg>}
        />
        <StatCard
          label="Failed"
          value={data.failed_downloads}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fb7185" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>}
        />
        <StatCard
          label="Today"
          value={data.downloads_today}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2"><circle cx="12" cy="12" r="4"/></svg>}
        />
        <StatCard
          label="This week"
          value={data.downloads_this_week}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/></svg>}
        />
        <StatCard
          label="This month"
          value={data.downloads_this_month}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ec4899" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>}
        />
      </div>

      <h2>Platform Distribution</h2>
      <div className="table-wrapper">
        <table className="table table-analytics">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Downloads</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            {data.platform_breakdown.length === 0 && (
              <tr>
                <td colSpan={3} className="muted" style={{ textAlign: "center", padding: "2rem" }}>
                  No download data recorded yet.
                </td>
              </tr>
            )}
            {data.platform_breakdown.map((p) => {
              const pct = total > 0 ? Math.round((p.count / total) * 100) : 0;
              return (
                <tr key={p.platform}>
                  <td style={{ fontWeight: 600 }}>{p.platform}</td>
                  <td>{p.count}</td>
                  <td style={{ width: "40%" }}>
                    <div className="share-bar-row">
                      <div className="share-bar-track">
                        <div className="share-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="share-bar-value">{pct}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
