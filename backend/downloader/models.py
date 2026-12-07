from django.conf import settings
from django.db import models


class DownloadHistory(models.Model):

    class Status(models.TextChoices):
        PROCESSING = "PROCESSING", "Processing"
        DOWNLOADING = "DOWNLOADING", "Downloading"
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    # Nullable on purpose: pre-existing rows migrated from the old (ownerless)
    # schema land here as "legacy/unassigned" instead of being silently assigned
    # to some user. New rows must ALWAYS be created with a user attached — see
    # downloader.views, which never calls .create() without user=request.user.
    # Legacy/unassigned rows (user=None) are visible to admins only.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="download_history",
        null=True,
        blank=True,
    )

    file_name = models.CharField(max_length=300)
    file_size = models.CharField(max_length=50, blank=True, default="")
    file_size_bytes = models.BigIntegerField(default=0)
    platform = models.CharField(max_length=50)
    file_path = models.CharField(max_length=500, blank=True, default="")
    # Remote thumbnail captured from yt-dlp metadata (never downloaded to disk).
    thumbnail_url = models.URLField(max_length=1000, blank=True, default="")

    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PROCESSING)
    error_message = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["status"]),
            models.Index(fields=["platform"]),
        ]

    def __str__(self):
        return self.file_name

    @property
    def is_legacy_unassigned(self):
        return self.user_id is None


class AppSettings(models.Model):
    """Single-row table holding app-wide preferences (default quality, theme)."""

    THEME_CHOICES = [("dark", "Dark"), ("light", "Light")]
    QUALITY_CHOICES = [("best", "Best"), ("1080", "1080p"), ("720", "720p"), ("360", "360p")]

    default_quality = models.CharField(max_length=10, choices=QUALITY_CHOICES, default="best")
    theme = models.CharField(max_length=10, choices=THEME_CHOICES, default="dark")

    class Meta:
        verbose_name = "App Settings"
        verbose_name_plural = "App Settings"

    def __str__(self):
        return "App Settings"

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
