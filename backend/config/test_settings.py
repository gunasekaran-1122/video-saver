"""Local test settings: identical to production settings, but backed by SQLite.

Run the suite with:

    python manage.py test --settings=config.test_settings

Production continues to use PostgreSQL from config/settings.py; nothing here is
imported unless that flag is passed explicitly.
"""
import tempfile

from .settings import *  # noqa: F401,F403

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "test_db.sqlite3",  # noqa: F405
    }
}

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

MEDIA_ROOT = tempfile.mkdtemp(prefix="videosaver-test-media-")
SERVE_MEDIA = True

# Throttles would otherwise make repeated auth calls in tests flaky.
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_CLASSES": (),
}
