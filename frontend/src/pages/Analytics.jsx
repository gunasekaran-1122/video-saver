import { useEffect, useState } from "react";
import client from "../api/client";
import { StatCard } from "./Dashboard";

export default function Analytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const { data: analytics } = await client.get("/me/analytics/");
      setData(analytics);
    } catch {
      setError("Could not load your analytics. Please try again.");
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

  if (!data) return <p className="page-loading">Loading analytics…</p>;

  const total = data.total_downloads || 0;
  const weekly = data.weekly || [];
  const monthly = data.monthly || [];
  const maxWeekly = Math.max(1, ...weekly.map((week) => week.count));

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <line x1="18" y1="20" x2="18" y2="10"/>
          <line x1="12" y1="20" x2="12" y2="4"/>
          <line x1="6" y1="20" x2="6" y2="14"/>
        </svg>
        <span>My Analytics</span>
      </h1>

      <div className="stat-grid">
        <StatCard
          label="Total downloads"
          value={data.total_downloads}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>}
        />
        <StatCard
          label="Completed"
          value={data.completed}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>}
        />
        <StatCard
          label="Failed"
          value={data.failed}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>}
        />
        <StatCard
          label="Today"
          value={data.downloads_today}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/></svg>}
        />
        <StatCard
          label="This month"
          value={data.downloads_this_month}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ec4899" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>}
        />
      </div>

      <div className="analytics-grid">
        <section className="card chart-card">
          <div className="section-heading-inline">
            <div>
              <h2 className="card-title">Weekly activity</h2>
              <p className="muted chart-subtitle">Downloads recorded over the last 8 weeks.</p>
            </div>
          </div>
          {weekly.length === 0 ? (
            <p className="muted chart-empty">No activity recorded yet.</p>
          ) : (
            <div className="bar-chart" role="img" aria-label="Downloads per week">
              {weekly.map((week) => (
                <div className="bar-column" key={week.period}>
                  <span className="bar-value">{week.count}</span>
                  <div className="bar-track">
                    <span
                      className="bar-fill"
                      style={{ height: `${Math.max(6, (week.count / maxWeekly) * 100)}%` }}
                    />
                  </div>
                  <span className="bar-label">{week.period}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card chart-card">
          <div className="section-heading-inline">
            <div>
              <h2 className="card-title">Monthly summary</h2>
              <p className="muted chart-subtitle">Your download volume by month.</p>
            </div>
          </div>
          {monthly.length === 0 ? (
            <p className="muted chart-empty">No monthly activity yet.</p>
          ) : (
            <ul className="monthly-list">
              {monthly.map((month) => (
                <li key={month.period}>
                  <span>{month.period}</span>
                  <strong>{month.count} download{month.count === 1 ? "" : "s"}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="section-heading-inline">
        <h2 className="section-inline-title">Platform breakdown</h2>
        <span className="muted">{total} total</span>
      </div>
      <div className="table-wrapper">
        <table className="table">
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
                  No platform data yet — your first download will show up here.
                </td>
              </tr>
            )}
            {data.platform_breakdown.map((p) => {
              const pct = total > 0 ? Math.round((p.count / total) * 100) : 0;
              return (
                <tr key={p.platform}>
                  <td style={{ fontWeight: 600 }}>{p.platform}</td>
                  <td>{p.count}</td>
                  <td style={{ width: "35%" }}>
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
