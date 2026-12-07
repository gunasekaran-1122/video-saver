import { useEffect, useRef, useState } from "react";
import axios from "axios";
import client, { getTokens } from "../api/client";
import { extractApiError } from "../api/errors";
import VideoPreviewCard from "./VideoPreviewCard";
import PlatformSelect from "./PlatformSelect";

const PLATFORM_ENDPOINTS = {
  YouTube: "/me/downloads/youtube/",
  Instagram: "/me/downloads/instagram/",
  Audio: "/me/downloads/audio/",
};

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

const ANSI_PATTERN = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

function cleanMetric(value) {
  return String(value || "").replace(ANSI_PATTERN, "").trim();
}

function formatSpeed(value) {
  return cleanMetric(value).replace(/(\d)([A-Za-z])/g, "$1 $2");
}

export default function DownloadStudio({ compact = false, onCompleted }) {
  const [platform, setPlatform] = useState("YouTube");
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("best");
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [formError, setFormError] = useState("");
  const [formNotice, setFormNotice] = useState("");
  const [activeTask, setActiveTask] = useState(null);
  const [preview, setPreview] = useState({ loading: false, error: "", data: null });

  const abortControllerRef = useRef(null);
  const eventSourceRef = useRef(null);
  const pollIntervalRef = useRef(null);
  const previewAbortRef = useRef(null);
  const previewTimerRef = useRef(null);

  function cleanupActiveListeners() {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      cleanupActiveListeners();
      abortControllerRef.current?.abort();
      previewAbortRef.current?.abort();
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, []);

  // Fetch preview metadata shortly after the user stops typing. The backend
  // only extracts metadata (download=False) — it never downloads the video.
  useEffect(() => {
    const target = url.trim();
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    if (target.length < 10) {
      previewAbortRef.current?.abort();
      setPreview({ loading: false, error: "", data: null });
      return;
    }

    previewTimerRef.current = setTimeout(() => {
      fetchPreview(target);
    }, 750);

    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  async function fetchPreview(target) {
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    setPreview({ loading: true, error: "", data: null });

    try {
      const { data } = await client.get("/me/video-info/", {
        params: { url: target },
        signal: controller.signal,
      });
      setPreview({ loading: false, error: "", data });
    } catch (err) {
      if (axios.isCancel(err) || err.name === "CanceledError" || err.code === "ERR_CANCELED") {
        return;
      }
      setPreview({
        loading: false,
        error: extractApiError(err, "Could not fetch video details for this URL."),
        data: null,
      });
    }
  }

  function startPolling(token) {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await client.get(`/me/progress/${token}/status/`);
        const data = res.data;
        setActiveTask((prev) => {
          if (!prev || prev.token !== token) return prev;
          return {
            ...prev,
            status: data.status || (data.percent > 0 ? "DOWNLOADING" : "PROCESSING"),
            percent: data.percent ?? prev.percent,
            speed: data.speed || prev.speed,
            eta: data.eta || prev.eta,
            downloaded: data.downloaded || prev.downloaded,
            total: data.total || prev.total,
            error: data.error || prev.error,
          };
        });
        if (data.done || data.status === "FAILED") {
          cleanupActiveListeners();
        }
      } catch {
        cleanupActiveListeners();
      }
    }, 450);
  }

  async function startDownload() {
    if (submitting) return;
    if (!url.trim()) {
      setFormError("Please paste a video URL first.");
      return;
    }

    setFormError("");
    setFormNotice("");
    setSubmitting(true);
    setCancelling(false);

    const token = "dl_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9);
    abortControllerRef.current = new AbortController();

    setActiveTask({
      token,
      url,
      platform,
      quality,
      status: "PROCESSING",
      percent: 0,
      speed: "",
      eta: "",
      downloaded: 0,
      total: 0,
      title: preview.data?.title || url,
      error: "",
    });

    const { access } = getTokens();
    cleanupActiveListeners();
    if (access && typeof window.EventSource !== "undefined") {
      try {
        const es = new EventSource(`${API_BASE}/me/progress/${token}/?token=${encodeURIComponent(access)}`);
        eventSourceRef.current = es;
        es.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            setActiveTask((prev) => {
              if (!prev || prev.token !== token) return prev;
              return {
                ...prev,
                status: data.status || (data.percent > 0 ? "DOWNLOADING" : "PROCESSING"),
                percent: data.percent ?? prev.percent,
                speed: data.speed || prev.speed,
                eta: data.eta || prev.eta,
                downloaded: data.downloaded || prev.downloaded,
                total: data.total || prev.total,
                error: data.error || prev.error,
              };
            });
            if (data.done || data.status === "FAILED") {
              cleanupActiveListeners();
            }
          } catch {
            // Ignore malformed SSE frames.
          }
        };
        es.onerror = () => {
          cleanupActiveListeners();
          startPolling(token);
        };
      } catch {
        startPolling(token);
      }
    } else {
      startPolling(token);
    }

    try {
      const payload =
        platform === "Audio"
          ? { url, audio_quality: "192", progress_token: token }
          : { url, quality, progress_token: token };

      const res = await client.post(PLATFORM_ENDPOINTS[platform], payload, {
        signal: abortControllerRef.current.signal,
      });

      cleanupActiveListeners();

      if (res.data?.status === "FAILED") {
        setActiveTask((prev) => (prev ? { ...prev, status: "FAILED", error: "Download cancelled by user." } : null));
        setFormError("Download cancelled.");
      } else {
        const downloadedItem = res.data?.download;
        setActiveTask((prev) =>
          prev
            ? {
                ...prev,
                status: "COMPLETED",
                percent: 100,
                title: downloadedItem?.file_name || prev.title,
                file_id: downloadedItem?.id,
              }
            : null
        );
        setFormNotice("Download completed and saved to your library.");
        setUrl("");
        setPreview({ loading: false, error: "", data: null });
      }
      onCompleted?.();
    } catch (err) {
      cleanupActiveListeners();
      const isCanceled =
        axios.isCancel(err) || err.name === "CanceledError" || err.code === "ERR_CANCELED";
      if (isCanceled) {
        setActiveTask((prev) => (prev ? { ...prev, status: "FAILED", error: "Download cancelled by user." } : null));
        setFormError("Download cancelled.");
      } else {
        const errorMsg = extractApiError(err, "Download failed. Please check the URL.");
        setActiveTask((prev) => (prev ? { ...prev, status: "FAILED", error: errorMsg } : null));
        setFormError(errorMsg);
      }
      onCompleted?.();
    } finally {
      setSubmitting(false);
      setCancelling(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    startDownload();
  }

  async function handleCancelDownload() {
    if (!activeTask || cancelling) return;
    setCancelling(true);
    cleanupActiveListeners();
    abortControllerRef.current?.abort();

    try {
      await client.post("/me/downloads/cancel/", { progress_token: activeTask.token });
    } catch {
      // Ignore network errors on cancel.
    } finally {
      setActiveTask((prev) => (prev ? { ...prev, status: "FAILED", error: "Download cancelled by user." } : null));
      setFormError("Download cancelled.");
      setSubmitting(false);
      setCancelling(false);
      onCompleted?.();
    }
  }

  function handleDismissActiveTask() {
    cleanupActiveListeners();
    setActiveTask(null);
  }

  const isTaskActive =
    activeTask && (activeTask.status === "PROCESSING" || activeTask.status === "DOWNLOADING");

  return (
    <div className={`download-studio ${compact ? "compact" : ""}`}>
      {activeTask && (
        <div className="active-download-card">
          <div className="active-download-header">
            <div className="active-download-title">
              {isTaskActive ? (
                <div className="active-download-spinner" />
              ) : activeTask.status === "COMPLETED" ? (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
              )}

              <div>
                <div className="active-title-line">
                  <span>
                    {activeTask.status === "PROCESSING" && "Processing media…"}
                    {activeTask.status === "DOWNLOADING" && `Downloading: ${activeTask.percent}%`}
                    {activeTask.status === "COMPLETED" && "Download complete"}
                    {activeTask.status === "FAILED" &&
                      (activeTask.error === "Download cancelled by user."
                        ? "Download cancelled"
                        : "Download failed")}
                  </span>
                  <span className={`pill pill-${activeTask.status.toLowerCase()}`}>{activeTask.status}</span>
                </div>
                <div className="muted active-title-url">{activeTask.title}</div>
              </div>
            </div>

            <div>
              {isTaskActive ? (
                <button
                  type="button"
                  className="icon-action icon-action-danger"
                  onClick={handleCancelDownload}
                  disabled={cancelling}
                  aria-label={cancelling ? "Cancelling download" : "Cancel download"}
                  title={cancelling ? "Cancelling…" : "Cancel download"}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                </button>
              ) : (
                <button type="button" className="btn-ghost" onClick={handleDismissActiveTask}>
                  Dismiss
                </button>
              )}
            </div>
          </div>

          <div className="progress-track">
            <div
              className={`progress-fill ${activeTask.status === "PROCESSING" && activeTask.percent === 0 ? "indeterminate" : ""}`}
              style={{
                width: activeTask.status === "COMPLETED" ? "100%" : `${Math.max(activeTask.percent, 0)}%`,
                background:
                  activeTask.status === "FAILED" ? "var(--danger-gradient)" : "var(--accent-gradient)",
              }}
            />
          </div>

          <div className="progress-metrics">
            <div className="progress-metrics-left">
              {activeTask.status === "DOWNLOADING" && (
                <div className="progress-stats">
                  <div className="progress-stat">
                    <span className="progress-stat-label">Progress</span>
                    <span className="progress-stat-value">{activeTask.percent}%</span>
                  </div>
                  {formatSpeed(activeTask.speed) && (
                    <div className="progress-stat">
                      <span className="progress-stat-label">Speed</span>
                      <span className="progress-stat-value">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                        {formatSpeed(activeTask.speed)}
                      </span>
                    </div>
                  )}
                  {cleanMetric(activeTask.eta) && (
                    <div className="progress-stat">
                      <span className="progress-stat-label">ETA</span>
                      <span className="progress-stat-value">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" />
                          <polyline points="12 7 12 12 15 14" />
                        </svg>
                        {cleanMetric(activeTask.eta)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {activeTask.status === "PROCESSING" && (
                <span className="metric-badge">Converting formats & finishing audio/video…</span>
              )}
              {activeTask.status === "FAILED" && (
                <span className="metric-danger">{activeTask.error || "The download could not be completed."}</span>
              )}
              {activeTask.status === "COMPLETED" && (
                <span className="metric-success">Ready in your download library!</span>
              )}
            </div>
            <div className="metric-platform">
              Platform: {activeTask.platform} • Quality: {activeTask.quality}
            </div>
          </div>
        </div>
      )}

      <form className="card download-studio-card" onSubmit={handleSubmit}>
        <div className="studio-header">
          <div>
            <h2>{compact ? "Quick download" : "New media download"}</h2>
            <p className="muted">
              Paste a link to preview it first, then download in your preferred quality.
            </p>
          </div>
          <span className="studio-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m13 2-9 12h7l-1 8 9-12h-7z" />
            </svg>
            Fast HD
          </span>
        </div>

        {formError && (
          <p className="error">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{formError}</span>
          </p>
        )}
        {formNotice && (
          <p className="notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>{formNotice}</span>
          </p>
        )}

        <div className="form-row studio-form-row">
          <PlatformSelect
            value={platform}
            onChange={setPlatform}
            disabled={submitting}
          />

          <input
            className="grow"
            placeholder="Paste a YouTube, Instagram or audio URL…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={submitting}
            required
            aria-label="Video URL"
          />

          {platform !== "Audio" && (
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              disabled={submitting}
              className="studio-quality"
              aria-label="Quality"
            >
              <option value="best">✨ Best (Max)</option>
              <option value="1080">1080p Full HD</option>
              <option value="720">720p HD</option>
              <option value="360">360p Compact</option>
            </select>
          )}

          <button type="submit" disabled={submitting} className="studio-submit">
            {submitting ? (
              <>
                <span className="preview-spinner small" /> Processing…
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download
              </>
            )}
          </button>
        </div>

        {(preview.loading || preview.error || preview.data) && (
          <VideoPreviewCard
            info={preview.data}
            loading={preview.loading}
            error={preview.error}
            compact={compact}
          />
        )}
      </form>
    </div>
  );
}
