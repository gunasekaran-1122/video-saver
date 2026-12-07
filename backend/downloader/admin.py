from django.contrib import admin
from .models import DownloadHistory, AppSettings


@admin.register(DownloadHistory)
class DownloadHistoryAdmin(admin.ModelAdmin):
    list_display = ("file_name", "user", "platform", "status", "file_size", "created_at")
    list_filter = ("platform", "status", "created_at")
    search_fields = ("file_name", "user__username", "user__email")
    ordering = ("-id",)
    autocomplete_fields = ("user",)


@admin.register(AppSettings)
class AppSettingsAdmin(admin.ModelAdmin):
    list_display = ("default_quality", "theme")
