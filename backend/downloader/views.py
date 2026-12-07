import csv
import glob
import io
import json
import os
import re
import shutil
import tempfile
import threading
import time
from urllib.parse import urlparse

from django.conf import settings
from django.db.models import Count, Sum, Q
from django.db.models.functions import TruncMonth, TruncWeek
from django.http import FileResponse, HttpResponse, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

import yt_dlp
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, generics, permissions, status, views
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.permissions import IsAdminRole

from .filters import AdminDownloadHistoryFilter, DownloadHistoryFilter
from .models import AppSettings, DownloadHistory
from .serializers import (
    AdminDownloadHistorySerializer,
    AppSettingsSerializer,
    DownloadHistorySerializer,
)

COOKIES_FILE = getattr(settings, "COOKIES_FILE", os.path.join(settings.BASE_DIR, "cookies.txt"))

MEDIA_DIRS = {
    "YouTube": os.path.join(settings.MEDIA_ROOT, "youtube_videos"),
    "Instagram": os.path.join(settings.MEDIA_ROOT, "instagram_videos"),
    "Audio": os.path.join(settings.MEDIA_ROOT, "audio"),
}


def get_cookies_option():
    if os.path.exists(COOKIES_FILE):
        return {"cookiefile": COOKIES_FILE}
    return {}


# ─── HELPERS ──────────────────────────────────────────────────────────────

def convert_size(size_bytes):
    if not size_bytes:
        return "Unknown"
    size_bytes = int(size_bytes)
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.2f} KB"
    elif size_bytes < 1024 * 1024 * 1024:
        return f"{size_bytes / (1024 * 1024):.2f} MB"
    return f"{size_bytes / (1024 * 1024 * 1024):.2f} GB"


ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")


def strip_ansi(value):
    """Remove terminal colour/control codes from yt-dlp progress strings."""
    return ANSI_ESCAPE_RE.sub("", str(value or "")).strip()


def format_duration(seconds):
    if not seconds:
        return "Unknown"
    seconds = int(seconds)
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def safe_filename(title):
    return "".join(c for c in title if c.isalnum() or c in " _-").strip()


def get_storage_usage():
    breakdown = {}
    total = 0
    for platform, folder in MEDIA_DIRS.items():
        size = 0
        if os.path.isdir(folder):
            for f in glob.glob(os.path.join(folder, "*")):
                if os.path.isfile(f):
                    size += os.path.getsize(f)
        breakdown[platform] = {"bytes": size, "readable": convert_size(size)}
        total += size
    disk = shutil.disk_usage(settings.MEDIA_ROOT if os.path.isdir(settings.MEDIA_ROOT) else settings.BASE_DIR)
    return {
        "total_bytes": total, "total_readable": convert_size(total), "breakdown": breakdown,
        "disk_total": convert_size(disk.total), "disk_free": convert_size(disk.free),
    }


def _safe_delete_media_file(file_path):
    """Only ever deletes files that live inside MEDIA_ROOT — never an arbitrary
    filesystem path, even if a stored file_path were somehow tampered with."""
    if not file_path:
        return
    media_root = os.path.realpath(str(settings.MEDIA_ROOT))
    real_path = os.path.realpath(file_path)
    if not real_path.startswith(media_root + os.sep):
        return
    if os.path.exists(real_path):
        try:
            os.remove(real_path)
        except OSError:
            pass


# ─── DASHBOARD ────────────────────────────────────────────────────────────

class DashboardView(views.APIView):
    """GET /api/me/dashboard/ — summary for the authenticated user only."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = DownloadHistory.objects.filter(user=request.user)
        week_ago = timezone.now() - timezone.timedelta(days=7)
        return Response({
            "youtube_count": qs.filter(platform="YouTube").count(),
            "instagram_count": qs.filter(platform="Instagram").count(),
            "audio_count": qs.filter(platform="Audio").count(),
            "total_downloads": qs.count(),
            "completed_count": qs.filter(status=DownloadHistory.Status.COMPLETED).count(),
            "failed_count": qs.filter(status=DownloadHistory.Status.FAILED).count(),
            "recent": DownloadHistorySerializer(qs.order_by("-id")[:5], many=True).data,
            "storage": get_storage_usage(),
            "downloads_this_week": qs.filter(created_at__gte=week_ago).count(),
        })


# ─── VIDEO INFO (no persistence — safe for any authenticated user) ───────

def detect_platform(info, url):
    """Best-effort human-readable platform name for the preview card."""
    extractor = (info.get("extractor_key") or info.get("extractor") or "").lower()
    host = urlparse(url).netloc.lower() if url else ""
    if "youtube" in extractor or "youtu" in host:
        return "YouTube"
    if "instagram" in extractor or "instagram" in host:
        return "Instagram"
    if "tiktok" in extractor or "tiktok" in host:
        return "TikTok"
    if "facebook" in extractor or "facebook" in host:
        return "Facebook"
    if "twitter" in extractor or "x.com" in host:
        return "Twitter / X"
    if "vimeo" in extractor or "vimeo" in host:
        return "Vimeo"
    return info.get("extractor_key") or info.get("extractor") or "Video"


def pick_preview_url(info):
    """Return a browser-playable progressive URL when the platform exposes one.

    This never downloads the media: it only reuses the stream URL that yt-dlp
    already returned as part of the metadata. HLS/DASH manifests are skipped
    because a plain HTML5 <video> element cannot play them consistently.
    """
    if info.get("is_live"):
        return ""

    formats = info.get("formats") or []
    candidates = []
    for fmt in formats:
        stream_url = fmt.get("url")
        if not stream_url:
            continue
        if fmt.get("vcodec") in (None, "none") or fmt.get("acodec") in (None, "none"):
            continue
        ext = (fmt.get("ext") or "").lower()
        protocol = (fmt.get("protocol") or "").lower()
        if ext not in ("mp4", "webm", "m4v"):
            continue
        if "m3u8" in protocol or "dash" in protocol or "manifest" in protocol:
            continue
        height = fmt.get("height") or 0
        # Prefer mp4, then formats at/under 720p, then the tallest available.
        candidates.append((
            0 if ext == "mp4" else 1,
            0 if 0 < height <= 720 else 1,
            -height,
            stream_url,
        ))

    if candidates:
        candidates.sort(key=lambda item: (item[0], item[1], item[2]))
        return candidates[0][3]

    # Some extractors (e.g. Instagram) expose a single direct URL at the top
    # level instead of a formats list.
    direct = info.get("url")
    direct_ext = (info.get("ext") or "").lower()
    direct_protocol = (info.get("protocol") or "").lower()
    if direct and direct_ext in ("mp4", "webm", "m4v") and "m3u8" not in direct_protocol:
        return direct
    return ""


class VideoInfoView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        url = request.query_params.get("url", "").strip()
        if not url:
            return Response({"error": "No URL provided"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            options = {"quiet": True, "no_warnings": True, "skip_download": True}
            options.update(get_cookies_option())
            with yt_dlp.YoutubeDL(options) as ydl:
                info = ydl.extract_info(url, download=False)

            filesize = None
            formats = info.get("formats", [])
            if formats:
                best = formats[-1]
                filesize = best.get("filesize") or best.get("filesize_approx")
            if not filesize:
                filesize = info.get("filesize") or info.get("filesize_approx")

            thumbnail = info.get("thumbnail", "")
            for t in reversed(info.get("thumbnails", [])):
                if t.get("url"):
                    thumbnail = t["url"]
                    break

            preview_url = pick_preview_url(info)

            return Response({
                "title": info.get("title", "Unknown title"),
                "thumbnail": thumbnail,
                "platform": detect_platform(info, url),
                "duration": format_duration(info.get("duration")),
                "duration_secs": info.get("duration", 0),
                "uploader": info.get("uploader") or info.get("channel", "Unknown"),
                "filesize": convert_size(filesize) if filesize else "Estimating…",
                "filesize_bytes": filesize or 0,
                "view_count": info.get("view_count", 0),
                "upload_date": info.get("upload_date", ""),
                "description": (info.get("description") or "")[:120],
                "preview_url": preview_url,
                "preview_supported": bool(preview_url),
                "is_live": bool(info.get("is_live")),
                "webpage_url": info.get("webpage_url") or url,
            })
        except Exception:
            # Don't leak internal yt-dlp/library error internals to the client.
            return Response({"error": "Could not fetch video info for that URL."}, status=status.HTTP_400_BAD_REQUEST)


# ─── PROGRESS (SSE) & CANCELLATION ───────────────────────────────────────

class DownloadCancelledException(Exception):
    """Raised when an in-progress download is cancelled by the user."""
    pass


_progress_store = {}
_cancel_store = {}
_progress_lock = threading.Lock()


def _make_progress_hook(token, pending_record=None):
    def hook(d):
        with _progress_lock:
            if _cancel_store.get(token):
                raise DownloadCancelledException("Download cancelled by user")

            status_str = d.get("status")
            if status_str == "downloading":
                raw = strip_ansi(d.get("_percent_str", "0%"))
                try:
                    pct = float(raw.replace("%", ""))
                except ValueError:
                    pct = 0
                _progress_store[token] = {
                    "status": "DOWNLOADING",
                    "percent": round(pct, 1),
                    "speed": strip_ansi(d.get("_speed_str", "")),
                    "eta": strip_ansi(d.get("_eta_str", "")),
                    "downloaded": d.get("downloaded_bytes", 0),
                    "total": d.get("total_bytes") or d.get("total_bytes_estimate", 0),
                    "done": False,
                    "error": "",
                    "download_id": pending_record.id if pending_record else None,
                }
                if pending_record and pending_record.status != DownloadHistory.Status.DOWNLOADING:
                    pending_record.status = DownloadHistory.Status.DOWNLOADING
                    pending_record.save(update_fields=["status"])
            elif status_str == "finished":
                _progress_store[token] = {
                    "status": "PROCESSING",
                    "percent": 100,
                    "speed": "",
                    "eta": "0s",
                    "downloaded": d.get("downloaded_bytes", 0),
                    "total": d.get("downloaded_bytes", 0),
                    "done": False,
                    "error": "",
                    "download_id": pending_record.id if pending_record else None,
                }
                if pending_record and pending_record.status != DownloadHistory.Status.PROCESSING:
                    pending_record.status = DownloadHistory.Status.PROCESSING
                    pending_record.save(update_fields=["status"])
            elif status_str == "error":
                _progress_store[token] = {
                    "status": "FAILED",
                    "percent": 0,
                    "speed": "",
                    "eta": "",
                    "downloaded": 0,
                    "total": 0,
                    "done": True,
                    "error": "Download error",
                    "download_id": pending_record.id if pending_record else None,
                }
    return hook


class ProgressStreamView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, token):
        def event_stream():
            last_pct = -1
            last_status = ""
            start = time.time()
            while time.time() - start < 300:
                with _progress_lock:
                    state = dict(_progress_store.get(token, {}))
                pct = state.get("percent", 0)
                cur_status = state.get("status", "")
                done = state.get("done", False)
                err = state.get("error", "")

                if pct != last_pct or cur_status != last_status or done or err:
                    last_pct = pct
                    last_status = cur_status
                    yield f"data: {json.dumps(state)}\n\n"
                if done or err:
                    break
                time.sleep(0.3)
            with _progress_lock:
                _progress_store.pop(token, None)
                _cancel_store.pop(token, None)

        response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


class ProgressStatusView(views.APIView):
    """GET /api/me/progress/<token>/status/ — returns current progress snapshot as JSON."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, token):
        with _progress_lock:
            state = dict(_progress_store.get(token, {
                "status": "PROCESSING",
                "percent": 0,
                "speed": "",
                "eta": "",
                "downloaded": 0,
                "total": 0,
                "done": False,
                "error": "",
            }))
        return Response(state)


class CancelDownloadView(views.APIView):
    """POST /api/me/downloads/cancel/ — cancel an active in-progress download."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        token = request.data.get("progress_token") or request.data.get("token")
        download_id = request.data.get("id")

        with _progress_lock:
            if token:
                _cancel_store[token] = True
                if token in _progress_store:
                    _progress_store[token]["status"] = "FAILED"
                    _progress_store[token]["done"] = True
                    _progress_store[token]["error"] = "Download cancelled by user."

        # Mark active database records as FAILED and delete partial files
        qs = DownloadHistory.objects.filter(
            user=request.user,
            status__in=[
                DownloadHistory.Status.PROCESSING,
                DownloadHistory.Status.DOWNLOADING,
            ]
        )
        if download_id:
            qs = qs.filter(id=download_id)

        cancelled_count = 0
        for item in qs:
            if item.file_path and os.path.exists(item.file_path):
                _safe_delete_media_file(item.file_path)
                item.file_path = ""
            item.status = DownloadHistory.Status.FAILED
            item.error_message = "Download cancelled by user."
            item.completed_at = timezone.now()
            item.save(update_fields=["status", "error_message", "completed_at", "file_path"])
            cancelled_count += 1

        return Response({
            "detail": "Download cancelled.",
            "status": "FAILED",
            "cancelled_count": cancelled_count,
        }, status=status.HTTP_200_OK)


# ─── DOWNLOAD ENGINE (shared runner) ──────────────────────────────────────

def _save_download_record(user, title, ext, platform, tmp_file, thumbnail_url=""):
    """Move a downloaded temp file into permanent media storage and log it,
    always attached to the authenticated user who requested it."""
    folder = MEDIA_DIRS[platform]
    os.makedirs(folder, exist_ok=True)

    filename = f"{safe_filename(title)}.{ext}"
    dest = os.path.join(folder, filename)
    base, extension = os.path.splitext(dest)
    counter = 1
    while os.path.exists(dest):
        dest = f"{base}_{counter}{extension}"
        counter += 1

    shutil.move(tmp_file, dest)
    filesize = os.path.getsize(dest)

    record = DownloadHistory.objects.create(
        user=user,
        file_name=os.path.basename(dest),
        file_size=convert_size(filesize),
        file_size_bytes=filesize,
        platform=platform,
        file_path=dest,
        thumbnail_url=thumbnail_url or "",
        status=DownloadHistory.Status.COMPLETED,
        started_at=timezone.now(),
        completed_at=timezone.now(),
    )
    return record, dest, filesize, os.path.basename(dest)


def _run_download(request, platform, ydl_options_builder, out_prefix, ext_for_filename=None):
    """
    Runs synchronously (as in the original app). Every DownloadHistory row this
    creates is attached to request.user — there is no code path that creates a
    download record without an authenticated owner.
    """
    url = request.data.get("url")
    token = request.data.get("progress_token", "")
    if not url:
        return Response({"error": "url is required"}, status=status.HTTP_400_BAD_REQUEST)

    pending = DownloadHistory.objects.create(
        user=request.user, file_name=url[:290], platform=platform,
        status=DownloadHistory.Status.PROCESSING, started_at=timezone.now(),
    )

    if token:
        with _progress_lock:
            _cancel_store[token] = False
            _progress_store[token] = {
                "status": "PROCESSING",
                "percent": 0,
                "speed": "",
                "eta": "",
                "downloaded": 0,
                "total": 0,
                "done": False,
                "error": "",
                "download_id": pending.id,
            }

    tmp_dir = None
    try:
        tmp_dir = tempfile.mkdtemp()
        out_tmpl = os.path.join(tmp_dir, f"{out_prefix}.%(ext)s")

        options = ydl_options_builder(out_tmpl, request)
        options.update(get_cookies_option())
        if token:
            options["progress_hooks"] = [_make_progress_hook(token, pending_record=pending)]

        # Check cancellation before starting
        if token and _cancel_store.get(token):
            raise DownloadCancelledException("Download cancelled by user")

        pending.status = DownloadHistory.Status.PROCESSING
        pending.save(update_fields=["status"])
        if token:
            with _progress_lock:
                if token in _progress_store:
                    _progress_store[token]["status"] = "PROCESSING"

        with yt_dlp.YoutubeDL(options) as ydl:
            if token and _cancel_store.get(token):
                raise DownloadCancelledException("Download cancelled by user")
            info = ydl.extract_info(url, download=True)
            title = info.get("title", out_prefix)
            thumbnail_url = info.get("thumbnail") or ""
            for thumb in reversed(info.get("thumbnails") or []):
                if thumb.get("url"):
                    thumbnail_url = thumb["url"]
                    break

        if token and _cancel_store.get(token):
            raise DownloadCancelledException("Download cancelled by user")

        matches = glob.glob(os.path.join(tmp_dir, f"{out_prefix}.*"))
        if ext_for_filename:
            preferred = [m for m in matches if m.endswith(f".{ext_for_filename}")]
            if preferred:
                matches = preferred
        if not matches:
            raise FileNotFoundError("yt-dlp produced no output file")

        tmp_file = matches[0]
        ext = ext_for_filename or tmp_file.rsplit(".", 1)[-1]

        pending.delete()  # replaced by the completed record below
        record, dest, filesize, filename = _save_download_record(
            request.user, title, ext, platform, tmp_file, thumbnail_url=thumbnail_url
        )
        if tmp_dir and os.path.exists(tmp_dir):
            shutil.rmtree(tmp_dir, ignore_errors=True)

        if token:
            with _progress_lock:
                _progress_store[token] = {
                    "status": "COMPLETED",
                    "percent": 100,
                    "speed": "",
                    "eta": "",
                    "downloaded": filesize,
                    "total": filesize,
                    "done": True,
                    "error": "",
                    "download_id": record.id,
                }

        return Response({
            "detail": "Download completed.",
            "download": DownloadHistorySerializer(record).data,
            "file_url": f"/api/me/downloads/{record.id}/file/",
        }, status=status.HTTP_201_CREATED)

    except DownloadCancelledException:
        pending.status = DownloadHistory.Status.FAILED
        pending.error_message = "Download cancelled by user."
        pending.completed_at = timezone.now()
        pending.save(update_fields=["status", "error_message", "completed_at"])
        if tmp_dir and os.path.exists(tmp_dir):
            shutil.rmtree(tmp_dir, ignore_errors=True)
        if token:
            with _progress_lock:
                _progress_store[token] = {
                    "status": "FAILED",
                    "percent": 0,
                    "speed": "",
                    "eta": "",
                    "downloaded": 0,
                    "total": 0,
                    "done": True,
                    "error": "Download cancelled by user.",
                    "download_id": pending.id,
                }
        return Response({
            "detail": "Download cancelled.",
            "status": "FAILED",
        }, status=status.HTTP_200_OK)

    except yt_dlp.utils.DownloadError as e:
        pending.status = DownloadHistory.Status.FAILED
        pending.error_message = str(e)[:2000]
        pending.completed_at = timezone.now()
        pending.save(update_fields=["status", "error_message", "completed_at"])
        if tmp_dir and os.path.exists(tmp_dir):
            shutil.rmtree(tmp_dir, ignore_errors=True)
        if token:
            with _progress_lock:
                _progress_store[token] = {
                    "status": "FAILED",
                    "percent": 0,
                    "speed": "",
                    "eta": "",
                    "downloaded": 0,
                    "total": 0,
                    "done": True,
                    "error": str(e),
                    "download_id": pending.id,
                }
        return Response({"error": "Download failed. The URL may be invalid, private, or unsupported."}, status=status.HTTP_400_BAD_REQUEST)

    except Exception as e:
        pending.status = DownloadHistory.Status.FAILED
        pending.error_message = str(e)[:2000]
        pending.completed_at = timezone.now()
        pending.save(update_fields=["status", "error_message", "completed_at"])
        if tmp_dir and os.path.exists(tmp_dir):
            shutil.rmtree(tmp_dir, ignore_errors=True)
        if token:
            with _progress_lock:
                _progress_store[token] = {
                    "status": "FAILED",
                    "percent": 0,
                    "speed": "",
                    "eta": "",
                    "downloaded": 0,
                    "total": 0,
                    "done": True,
                    "error": "An unexpected error occurred while downloading.",
                    "download_id": pending.id,
                }
        return Response({"error": "An unexpected error occurred while downloading."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class YoutubeDownloadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        def build_options(out_tmpl, req):
            quality = req.data.get("quality", "best")
            fmt = {
                "360": "bestvideo[height<=360]+bestaudio/best[height<=360]",
                "720": "bestvideo[height<=720]+bestaudio/best[height<=720]",
                "1080": "bestvideo[height<=1080]+bestaudio/best[height<=1080]",
            }.get(quality, "bestvideo+bestaudio/best")
            return {"format": fmt, "outtmpl": out_tmpl, "merge_output_format": "mp4", "quiet": True, "no_warnings": True}

        return _run_download(request, "YouTube", build_options, "video", ext_for_filename="mp4")


class InstagramDownloadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        def build_options(out_tmpl, req):
            return {"format": "best", "outtmpl": out_tmpl, "quiet": True, "no_warnings": True}

        return _run_download(request, "Instagram", build_options, "video", ext_for_filename="mp4")


class AudioDownloadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        def build_options(out_tmpl, req):
            audio_quality = req.data.get("audio_quality", "192")
            return {
                "format": "bestaudio/best", "outtmpl": out_tmpl, "quiet": True, "no_warnings": True,
                "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": audio_quality}],
            }

        return _run_download(request, "Audio", build_options, "audio", ext_for_filename="mp3")


# ─── HISTORY — OWNER-ONLY (the critical isolation boundary) ──────────────

class DownloadHistoryListView(generics.ListAPIView):
    """
    GET /api/me/downloads/
    Always filtered to request.user. Never DownloadHistory.objects.all().
    Search, platform/status filter, and pagination all operate only within
    that already-scoped queryset, so none of them can be used to see another
    user's rows.
    """
    serializer_class = DownloadHistorySerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = DownloadHistoryFilter
    search_fields = ["file_name"]
    ordering_fields = ["created_at", "file_size_bytes"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return DownloadHistory.objects.filter(user=self.request.user)


class DownloadHistoryDetailView(generics.RetrieveDestroyAPIView):
    """
    GET/DELETE /api/me/downloads/<id>/
    get_object_or_404(..., user=request.user) — an ID for someone else's
    download simply does not exist in this queryset, so it 404s rather than
    ever returning another user's data.
    """
    serializer_class = DownloadHistorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return get_object_or_404(DownloadHistory, id=self.kwargs["pk"], user=self.request.user)

    def perform_destroy(self, instance):
        _safe_delete_media_file(instance.file_path)
        instance.delete()


class DownloadFileView(views.APIView):
    """GET /api/me/downloads/<id>/file/ — streams the actual file, owner-only."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        entry = get_object_or_404(DownloadHistory, id=pk, user=request.user)
        if not entry.file_path or not os.path.exists(entry.file_path):
            raise NotFound("File not found — it may have already been deleted from the server.")
        content_type = "audio/mpeg" if entry.platform == "Audio" else "video/mp4"
        return FileResponse(open(entry.file_path, "rb"), content_type=content_type, as_attachment=True, filename=entry.file_name)


class DeleteFileOnlyView(views.APIView):
    """POST /api/me/downloads/<id>/delete-file/ — remove the file but keep the record."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        entry = get_object_or_404(DownloadHistory, id=pk, user=request.user)
        _safe_delete_media_file(entry.file_path)
        entry.file_path = ""
        entry.save(update_fields=["file_path"])
        return Response(DownloadHistorySerializer(entry).data)


class ClearHistoryView(views.APIView):
    """POST /api/me/downloads/clear/ — deletes only the authenticated user's own history."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        qs = DownloadHistory.objects.filter(user=request.user)
        for entry in qs:
            _safe_delete_media_file(entry.file_path)
        count = qs.count()
        qs.delete()
        return Response({"detail": f"Deleted {count} record(s)."})


# ─── ANALYTICS — OWNER-ONLY ────────────────────────────────────────────────

class UserAnalyticsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = DownloadHistory.objects.filter(user=request.user)
        now = timezone.now()
        today = now.date()
        week_ago = now - timezone.timedelta(days=7)
        month_ago = now - timezone.timedelta(days=30)

        weekly = (qs.annotate(period=TruncWeek("created_at")).values("period")
                  .annotate(count=Count("id"), total_bytes=Sum("file_size_bytes")).order_by("-period")[:8])
        monthly = (qs.annotate(period=TruncMonth("created_at")).values("period")
                   .annotate(count=Count("id"), total_bytes=Sum("file_size_bytes")).order_by("-period")[:6])
        platform_totals = qs.values("platform").annotate(count=Count("id"), total_bytes=Sum("file_size_bytes")).order_by("-count")

        return Response({
            "total_downloads": qs.count(),
            "completed": qs.filter(status=DownloadHistory.Status.COMPLETED).count(),
            "failed": qs.filter(status=DownloadHistory.Status.FAILED).count(),
            "downloads_today": qs.filter(created_at__date=today).count(),
            "downloads_this_week": qs.filter(created_at__gte=week_ago).count(),
            "downloads_this_month": qs.filter(created_at__gte=month_ago).count(),
            "weekly": [{"period": w["period"].strftime("%b %d"), "count": w["count"], "total_bytes": w["total_bytes"] or 0} for w in reversed(list(weekly))],
            "monthly": [{"period": m["period"].strftime("%b %Y"), "count": m["count"], "total_bytes": m["total_bytes"] or 0} for m in reversed(list(monthly))],
            "platform_breakdown": list(platform_totals),
        })


# ─── EXPORT — OWNER-ONLY ────────────────────────────────────────────────────

def _rows_for(qs):
    return qs.order_by("-id").values_list("file_name", "platform", "file_size", "created_at")


class ExportCSVView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="download_history.csv"'
        writer = csv.writer(response)
        writer.writerow(["File Name", "Platform", "Size", "Downloaded At"])
        for row in _rows_for(DownloadHistory.objects.filter(user=request.user)):
            writer.writerow([row[0], row[1], row[2], row[3].strftime("%Y-%m-%d %H:%M")])
        return response


class ExportExcelView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from openpyxl import Workbook
        from openpyxl.styles import Font

        wb = Workbook()
        ws = wb.active
        ws.title = "Download History"
        ws.append(["File Name", "Platform", "Size", "Downloaded At"])
        for cell in ws[1]:
            cell.font = Font(bold=True)
        for row in _rows_for(DownloadHistory.objects.filter(user=request.user)):
            ws.append([row[0], row[1], row[2], row[3].strftime("%Y-%m-%d %H:%M")])
        for i, width in enumerate([45, 14, 12, 20], start=1):
            ws.column_dimensions[chr(64 + i)].width = width

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        response = HttpResponse(buf.read(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        response["Content-Disposition"] = 'attachment; filename="download_history.xlsx"'
        return response


class ExportPDFView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import cm
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        buf = io.BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=A4, topMargin=1.5 * cm, bottomMargin=1.5 * cm)
        styles = getSampleStyleSheet()
        elements = [Paragraph("VideoSaver — Download History", styles["Title"]), Spacer(1, 12)]

        data = [["File Name", "Platform", "Size", "Downloaded At"]]
        for row in _rows_for(DownloadHistory.objects.filter(user=request.user)):
            data.append([row[0][:45], row[1], row[2], row[3].strftime("%Y-%m-%d %H:%M")])

        table = Table(data, repeatRows=1, colWidths=[8 * cm, 3 * cm, 2.5 * cm, 4 * cm])
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f6fb")]),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        elements.append(table)
        doc.build(elements)
        buf.seek(0)
        response = HttpResponse(buf.read(), content_type="application/pdf")
        response["Content-Disposition"] = 'attachment; filename="download_history.pdf"'
        return response


# ─── APP SETTINGS (global cosmetic prefs — not privacy sensitive) ────────

class AppSettingsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(AppSettingsSerializer(AppSettings.load()).data)

    def post(self, request):
        app_settings = AppSettings.load()
        serializer = AppSettingsSerializer(app_settings, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


# ─── ADMIN — cross-user access, always via IsAdminRole ───────────────────

class AdminDownloadListView(generics.ListAPIView):
    """GET /api/admin/downloads/ — every user's downloads, admin only."""

    serializer_class = AdminDownloadHistorySerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = AdminDownloadHistoryFilter
    search_fields = ["file_name", "user__username", "user__email"]
    ordering_fields = ["created_at", "file_size_bytes"]
    ordering = ["-created_at"]
    queryset = DownloadHistory.objects.select_related("user").all()


class AdminDownloadDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = AdminDownloadHistorySerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    queryset = DownloadHistory.objects.select_related("user").all()

    def perform_destroy(self, instance):
        AuditLog.record(
            admin_user=self.request.user, action=AuditLog.Action.DOWNLOAD_DELETED,
            target_user=instance.user, target_object_id=instance.id,
            description=f"Deleted download #{instance.id} ({instance.file_name})", request=self.request,
        )
        _safe_delete_media_file(instance.file_path)
        instance.delete()


class AdminUserDownloadsView(generics.ListAPIView):
    """GET /api/admin/users/<user_id>/downloads/ — one target user's full history."""

    serializer_class = AdminDownloadHistorySerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ["platform", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        from django.contrib.auth.models import User
        target = get_object_or_404(User, pk=self.kwargs["user_id"])
        AuditLog.record(
            admin_user=self.request.user, action=AuditLog.Action.DOWNLOAD_VIEWED,
            target_user=target, description=f"Viewed download history for user #{target.id}", request=self.request,
        )
        return DownloadHistory.objects.filter(user=target)


class AdminAnalyticsView(views.APIView):
    """GET /api/admin/analytics/ — aggregated across all users. Never exposed on
    any normal-user endpoint."""

    permission_classes = [permissions.IsAuthenticated, IsAdminRole]

    def get(self, request):
        from django.contrib.auth.models import User

        qs = DownloadHistory.objects.all()
        now = timezone.now()
        today = now.date()
        week_ago = now - timezone.timedelta(days=7)
        month_ago = now - timezone.timedelta(days=30)

        return Response({
            "total_users": User.objects.count(),
            "active_users": User.objects.filter(is_active=True).count(),
            "inactive_users": User.objects.filter(is_active=False).count(),
            "total_downloads": qs.count(),
            "completed_downloads": qs.filter(status=DownloadHistory.Status.COMPLETED).count(),
            "failed_downloads": qs.filter(status=DownloadHistory.Status.FAILED).count(),
            "downloads_today": qs.filter(created_at__date=today).count(),
            "downloads_this_week": qs.filter(created_at__gte=week_ago).count(),
            "downloads_this_month": qs.filter(created_at__gte=month_ago).count(),
            "legacy_unassigned_downloads": qs.filter(user__isnull=True).count(),
            "platform_breakdown": list(qs.values("platform").annotate(count=Count("id"))),
        })
