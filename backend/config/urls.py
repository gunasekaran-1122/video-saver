"""
URL configuration for config project.

API-only backend (the user-facing app is the separate React frontend/).
"""
from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve as serve_media

admin.site.site_header = getattr(settings, 'ADMIN_SITE_HEADER', 'Django Administration')
admin.site.site_title = getattr(settings, 'ADMIN_SITE_TITLE', 'Django Site Admin')
admin.site.index_title = getattr(settings, 'ADMIN_INDEX_TITLE', 'Site Administration')

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('accounts.urls')),
    path('api/', include('downloader.urls')),
]

# Uploaded avatars and downloaded media. `static()` intentionally does nothing
# when DEBUG is False, so use Django's serve view directly when SERVE_MEDIA is on.
if getattr(settings, 'SERVE_MEDIA', False):
    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve_media, {'document_root': settings.MEDIA_ROOT}),
    ]
