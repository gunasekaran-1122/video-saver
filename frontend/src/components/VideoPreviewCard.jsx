import { useEffect, useState } from "react";

function formatViews(value) {
  if (!value) return "";
  try {
    return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
  } catch {
    return String(value);
  }
}

export default function VideoPreviewCard({
  info,
  loading = false,
  error = "",
  compact = false,
}) {
  const [playerFailed, setPlayerFailed] = useState(false);

  useEffect(() => {
    setPlayerFailed(false);
  }, [info?.preview_url]);

  if (loading) {
    return (
      <div className={`video-preview preview-loading ${compact ? "compact" : ""}`}>
        <div className="preview-skeleton-media">
          <span className="preview-spinner" />
        </div>
        <div className="preview-skeleton-lines">
          <span />
          <span />
          <span className="short" />
          <p>Fetching video details…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`video-preview preview-error ${compact ? "compact" : ""}`}>
        <div className="preview-error-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <div>
          <strong>Preview unavailable</strong>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!info) return null;

  const hasPlayer = Boolean(info.preview_url) && !playerFailed && !info.is_live;
  const platform = info.platform || "Video";

  return (
    <div className="video-preview">
      {/* Left: Thumbnail column - 50% on desktop, full on mobile */}
      <div className="preview-thumbnail-column">
        {hasPlayer ? (
          <video
            key={info.preview_url}
            src={info.preview_url}
            poster={info.thumbnail || undefined}
            playsInline
            muted
            loop
            autoPlay
            className="preview-video"
          >
            Your browser does not support the video tag.
          </video>
        ) : info.thumbnail ? (
          <img
            src={info.thumbnail}
            alt={info.title || "Video thumbnail"}
            loading="lazy"
            className="preview-thumbnail-img"
          />
        ) : (
          <div className="preview-thumbnail-empty">
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="m10 9 5 3-5 3z" />
            </svg>
            <span>No preview available</span>
          </div>
        )}
        <span className="platform-chip preview-platform-chip">{platform}</span>
      </div>

      {/* Right: Details column - vertically centered */}
      <div className="preview-details-column">
        <div className="preview-heading">
          <span className="preview-eyebrow">Video details</span>
          {hasPlayer ? (
            <span className="preview-status is-ready">Ready to download</span>
          ) : info.preview_supported ? (
            <span className="preview-status">Preview blocked</span>
          ) : null}
        </div>

        <h3 className="preview-title">{info.title || "Untitled video"}</h3>

        <div className="preview-meta">
          {info.duration && <span>{info.duration}</span>}
          {info.filesize && <span>{info.filesize}</span>}
          <span className="preview-quality">{info.quality || "Best Max"}</span>
        </div>

        {hasPlayer && (
          <span className="preview-download-badge">Ready to download</span>
        )}

        {!hasPlayer && info.preview_supported && (
          <p className="preview-note">
            Direct playback is blocked for this platform. You can still preview the thumbnail, then
            download using the Download button.
          </p>
        )}
      </div>
    </div>
  );
}