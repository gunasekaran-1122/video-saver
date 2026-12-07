from django.urls import path

from . import views

urlpatterns = [
    # ── self (owner-scoped) ──────────────────────────────────
    path("me/dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("me/video-info/", views.VideoInfoView.as_view(), name="video_info"),
    path("me/progress/<str:token>/", views.ProgressStreamView.as_view(), name="progress_stream"),
    path("me/progress/<str:token>/status/", views.ProgressStatusView.as_view(), name="progress_status"),

    path("me/downloads/youtube/", views.YoutubeDownloadView.as_view(), name="download_youtube"),
    path("me/downloads/instagram/", views.InstagramDownloadView.as_view(), name="download_instagram"),
    path("me/downloads/audio/", views.AudioDownloadView.as_view(), name="download_audio"),
    path("me/downloads/cancel/", views.CancelDownloadView.as_view(), name="download_cancel"),

    path("me/downloads/", views.DownloadHistoryListView.as_view(), name="history_list"),
    path("me/downloads/clear/", views.ClearHistoryView.as_view(), name="history_clear"),
    path("me/downloads/<int:pk>/", views.DownloadHistoryDetailView.as_view(), name="history_detail"),
    path("me/downloads/<int:pk>/file/", views.DownloadFileView.as_view(), name="download_file"),
    path("me/downloads/<int:pk>/delete-file/", views.DeleteFileOnlyView.as_view(), name="delete_file_only"),

    path("me/analytics/", views.UserAnalyticsView.as_view(), name="analytics"),
    path("me/downloads/export/csv/", views.ExportCSVView.as_view(), name="export_csv"),
    path("me/downloads/export/excel/", views.ExportExcelView.as_view(), name="export_excel"),
    path("me/downloads/export/pdf/", views.ExportPDFView.as_view(), name="export_pdf"),

    path("me/settings/", views.AppSettingsView.as_view(), name="app_settings"),

    # ── admin ─────────────────────────────────────────────────
    path("admin/downloads/", views.AdminDownloadListView.as_view(), name="admin_downloads_list"),
    path("admin/downloads/<int:pk>/", views.AdminDownloadDetailView.as_view(), name="admin_download_detail"),
    path("admin/users/<int:user_id>/downloads/", views.AdminUserDownloadsView.as_view(), name="admin_user_downloads"),
    path("admin/analytics/", views.AdminAnalyticsView.as_view(), name="admin_analytics"),
]
