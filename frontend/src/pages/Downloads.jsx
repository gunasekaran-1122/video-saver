import { useEffect, useState } from "react";
import client, { getTokens } from "../api/client";

const TABS = [
  { key: "", label: "All" },
  { key: "COMPLETED", label: "Completed" },
  { key: "FAILED", label: "Failed" },
];

function PlatformIcon({ platform }) {
  if (platform === "YouTube") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="4" />
        <path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (platform === "Instagram") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="6" />
        <circle cx="12" cy="12" r="4" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function displayTitle(fileName) {
  if (!fileName) return "Untitled download";
  return fileName.replace(/\.[^.]+$/, "");
}

export default function Downloads() {
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [actionError, setActionError] = useState("");

  async function load(filters = {}) {
    setLoading(true);
    setLoadError("");
    const nextPage = filters.page ?? page;
    const nextSearch = filters.search ?? search;
    const nextPlatform = filters.platform ?? platformFilter;
    const nextStatus = filters.status ?? statusFilter;
    try {
      const { data } = await client.get("/me/downloads/", {
        params: {
          page: nextPage,
          search: nextSearch || undefined,
          platform: nextPlatform || undefined,
          status: nextStatus || undefined,
        },
      });
      setRows(data.results);
      setCount(data.count);
    } catch (err) {
      setLoadError("Could not load your downloads. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, platformFilter, statusFilter]);

  async function handleGetFile(e, item) {
    e.preventDefault();
    setDownloadingId(item.id);
    setActionNotice("");
    setActionError("");
    try {
      const response = await client.get(`/me/downloads/${item.id}/file/`, {
        responseType: "blob",
      });
      const blob = new Blob([response.data]);
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = item.file_name || `download_${item.id}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      setActionNotice(`“${item.file_name}” is being saved by your browser.`);
    } catch {
      const { access } = getTokens();
      const fallbackUrl = `/api/me/downloads/${item.id}/file/${access ? `?token=${encodeURIComponent(access)}` : ""}`;
      window.open(fallbackUrl, "_blank");
      setActionNotice("Opened the file in a new tab.");
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(id) {
    if (!confirm("Delete this download record and file?")) return;
    setActionError("");
    setActionNotice("");
    try {
      await client.delete(`/me/downloads/${id}/`);
      setActionNotice("Download deleted.");
      await load();
    } catch {
      setActionError("Could not delete this download. Please try again.");
    }
  }

  async function handleClearAll() {
    if (!confirm("Delete ALL of your download history? This cannot be undone.")) return;
    setActionError("");
    setActionNotice("");
    try {
      await client.post("/me/downloads/clear/");
      setPage(1);
      setRows([]);
      setCount(0);
      setActionNotice("Your download history has been cleared.");
    } catch {
      setActionError("Could not clear your download history. Please try again.");
    }
  }

  const totalPages = Math.max(1, Math.ceil(count / 20));
  const { access: currentToken } = getTokens();

  return (
    <div>
      <h1>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>My Downloads</span>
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
      {actionError && (
        <p className="error" role="alert">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{actionError}</span>
        </p>
      )}
      {actionNotice && (
        <p className="notice" role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <span>{actionNotice}</span>
        </p>
      )}

      <div className="downloads-heading">
        <div>
          <h2 className="section-inline-title">Your library</h2>
          <p className="muted">{count} download{count === 1 ? "" : "s"} saved</p>
        </div>
        <div className="filter-tabs" role="tablist" aria-label="Download status filters">
          {TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.key}
              className={`filter-tab ${statusFilter === tab.key ? "active" : ""}`}
              onClick={() => {
                setPage(1);
                setStatusFilter(tab.key);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar">
        <input
          placeholder="Search by file name…"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          aria-label="Search downloads"
        />
        <select
          value={platformFilter}
          onChange={(e) => {
            setPage(1);
            setPlatformFilter(e.target.value);
          }}
          aria-label="Filter by platform"
        >
          <option value="">All platforms</option>
          <option value="YouTube">YouTube</option>
          <option value="Instagram">Instagram</option>
          <option value="Audio">Audio</option>
        </select>

        <div className="spacer" />

        <button className="btn-danger" onClick={handleClearAll}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </svg>
          Clear all
        </button>
      </div>

      {loading ? (
        <div className="download-grid">
          {[1, 2, 3].map((n) => (
            <div className="download-card skeleton-card" key={n}>
              <div className="download-thumb skeleton-block" />
              <div className="download-card-body">
                <span className="skeleton-line" />
                <span className="skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="empty-state card">
          <div className="empty-state-icon">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <h3>
            {statusFilter === "COMPLETED"
              ? "No completed downloads yet"
              : statusFilter === "FAILED"
                ? "No failed downloads"
                : "No downloads found"}
          </h3>
          <p className="muted">
            {statusFilter === "COMPLETED"
              ? "Completed downloads will appear here once a download finishes."
              : statusFilter === "FAILED"
                ? "Great — none of your downloads have failed."
                : "Start a download from your dashboard and it will appear here."}
          </p>
        </div>
      ) : (
        <div className="download-grid">
          {rows.map((d) => {
            const fileDownloadUrl = `/api/me/downloads/${d.id}/file/${currentToken ? `?token=${encodeURIComponent(currentToken)}` : ""}`;
            const isDownloadingThis = downloadingId === d.id;
            const canDownloadFile = d.status === "COMPLETED";
            const progressWidth =
              d.status === "COMPLETED" ? "100%" : d.status === "FAILED" ? "100%" : "42%";

            return (
              <article className="download-card" key={d.id}>
                <div className={`download-thumb platform-${(d.platform || "video").toLowerCase()}`}>
                  {d.thumbnail_url ? (
                    <>
                      <img
                        className="download-thumb-bg"
                        src={d.thumbnail_url}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                      />
                      <img
                        className="download-thumb-img"
                        src={d.thumbnail_url}
                        alt=""
                        loading="lazy"
                      />
                    </>
                  ) : (
                    <div className="download-thumb-placeholder">
                      <PlatformIcon platform={d.platform} />
                    </div>
                  )}
                  <span className="platform-chip">{d.platform}</span>
                  <span className={`pill pill-${d.status.toLowerCase()}`}>{d.status}</span>
                </div>

                <div className="download-card-body">
                  <h3 title={d.file_name}>{displayTitle(d.file_name)}</h3>
                  <div className="download-meta">
                    <span>{d.file_size || "Size pending"}</span>
                    <span>{new Date(d.created_at).toLocaleDateString()}</span>
                  </div>

                  <div className={`download-progress ${d.status.toLowerCase()}`}>
                    <span
                      className={d.status === "PROCESSING" || d.status === "DOWNLOADING" ? "indeterminate" : ""}
                      style={{ width: progressWidth }}
                    />
                  </div>

                  <div className="download-card-actions">
                    {canDownloadFile ? (
                      <a
                        href={fileDownloadUrl}
                        onClick={(e) => handleGetFile(e, d)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-soft btn-small"
                      >
                        {isDownloadingThis ? (
                          <>
                            <span className="preview-spinner small" /> Saving…
                          </>
                        ) : (
                          <>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                              <polyline points="7 10 12 15 17 10" />
                              <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            Get file
                          </>
                        )}
                      </a>
                    ) : (
                      <span className="muted download-status-note">
                        {d.status === "FAILED" ? d.error_message || "Download failed" : "Processing…"}
                      </span>
                    )}

                    <button
                      type="button"
                      className="icon-action icon-action-danger icon-action-labeled"
                      onClick={() => handleDelete(d.id)}
                      aria-label="Delete download"
                      title="Delete download"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          ← Prev
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
          Next →
        </button>
      </div>
    </div>
  );
}
