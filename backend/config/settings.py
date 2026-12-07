"""
Django settings for config project.

Production-ready configuration:
- PostgreSQL only (no SQLite, no fallback)
- All secrets/config read from environment variables (.env in dev)
- DRF + SimpleJWT authentication
- CORS opened for the separate React frontend (frontend/)
"""

import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from a .env file in the project root, if present.
try:
    from dotenv import load_dotenv
    load_dotenv(BASE_DIR / '.env')
except ImportError:
    pass


def env(key, default=None, required=False):
    value = os.environ.get(key, default)
    if required and (value is None or value == ""):
        raise RuntimeError(
            f"Required environment variable '{key}' is not set. "
            f"Copy .env.example to .env and fill it in."
        )
    return value


def env_bool(key, default=False):
    val = os.environ.get(key)
    if val is None:
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


def env_list(key, default=""):
    val = os.environ.get(key, default)
    return [item.strip() for item in val.split(",") if item.strip()]


# ─── CORE / SECURITY ────────────────────────────────────────────────────
SECRET_KEY = env("DJANGO_SECRET_KEY", required=True)

DEBUG = env_bool("DJANGO_DEBUG", default=False)

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")

# ─── APPLICATIONS ────────────────────────────────────────────────────────
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'django_filters',
    'corsheaders',

    'accounts',
    'downloader',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        # Only used for the built-in Django admin site and outgoing emails now
        # (the user-facing app is the separate React frontend/).
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# ─── DATABASE — PostgreSQL only, no SQLite fallback ──────────────────────
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': env('DB_NAME', required=True),
        'USER': env('DB_USER', required=True),
        'PASSWORD': env('DB_PASSWORD', required=True),
        'HOST': env('DB_HOST', default='localhost'),
        'PORT': env('DB_PORT', default='5432'),
        'CONN_MAX_AGE': int(env('DB_CONN_MAX_AGE', default='60')),
    }
}

# ─── PASSWORD VALIDATION ──────────────────────────────────────────────────
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
    {'NAME': 'accounts.validators.StrongPasswordValidator'},
]

# ─── PASSWORD HASHING ───────────────────────────────────────────────────────
# Argon2 is the primary hasher: verifying a password takes ~0.1s here instead
# of the ~1-3s that PBKDF2's default 1.5M iterations costs, so logins return
# almost immediately. The slower legacy hashers stay listed so existing
# PBKDF2/Scrypt hashes keep working and are transparently re-hashed to Argon2
# on the user's next successful login.
PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher',
    'django.contrib.auth.hashers.BCryptSHA256PasswordHasher',
    'django.contrib.auth.hashers.ScryptPasswordHasher',
]

# ─── I18N ───────────────────────────────────────────────────────────────────
LANGUAGE_CODE = 'en-us'
TIME_ZONE = env('DJANGO_TIME_ZONE', default='Asia/Kolkata')
USE_I18N = True
USE_TZ = True

# ─── STATIC / MEDIA ───────────────────────────────────────────────────────
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
# An empty MEDIA_ROOT in .env means "use the default media directory" rather
# than the current working directory.
MEDIA_ROOT = Path(env('MEDIA_ROOT') or (BASE_DIR / 'media'))

# Serve uploaded media through Django when no external web server is configured.
# Set SERVE_MEDIA=False in production if nginx/S3/etc. handles /media/ instead.
SERVE_MEDIA = env_bool('SERVE_MEDIA', default=True)

# Avatar uploads are validated at 5 MB in the serializers; allow enough request
# headroom for multipart form-data overhead.
DATA_UPLOAD_MAX_MEMORY_SIZE = int(env('DATA_UPLOAD_MAX_MEMORY_SIZE', default=str(10 * 1024 * 1024)))

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ─── EMAIL (OTP delivery) ──────────────────────────────────────────────────
EMAIL_HOST_USER = env('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = env('EMAIL_HOST_PASSWORD', default='')

if EMAIL_HOST_USER and EMAIL_HOST_PASSWORD:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
    EMAIL_HOST = env('EMAIL_HOST', default='smtp.gmail.com')
    EMAIL_PORT = int(env('EMAIL_PORT', default='587'))
    EMAIL_USE_TLS = env_bool('EMAIL_USE_TLS', default=True)
    EMAIL_USE_SSL = env_bool('EMAIL_USE_SSL', default=False)
    # Don't let a stalled SMTP server hold a worker/thread indefinitely.
    EMAIL_TIMEOUT = int(env('EMAIL_TIMEOUT', default='10'))
    DEFAULT_FROM_EMAIL = f'VideoSaver <{EMAIL_HOST_USER}>'
else:
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
    DEFAULT_FROM_EMAIL = 'VideoSaver <noreply@videosaver.local>'

# ─── CORS — allow the separate React frontend to call this API ────────────
CORS_ALLOWED_ORIGINS = env_list(
    'CORS_ALLOWED_ORIGINS',
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000',
)
CORS_ALLOW_CREDENTIALS = True

# ─── DJANGO REST FRAMEWORK ──────────────────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'accounts.authentication.QueryParamOrHeaderJWTAuthentication',
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_THROTTLE_CLASSES': (
        'rest_framework.throttling.ScopedRateThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'auth_login': env('THROTTLE_LOGIN', default='10/min'),
        'auth_register': env('THROTTLE_REGISTER', default='5/min'),
        'auth_password_reset': env('THROTTLE_PASSWORD_RESET', default='5/min'),
        'auth_otp': env('THROTTLE_OTP', default='10/min'),
    },
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=int(env('JWT_ACCESS_TOKEN_MINUTES', default='15'))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=int(env('JWT_REFRESH_TOKEN_DAYS', default='7'))),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'SIGNING_KEY': env('JWT_SIGNING_KEY', default=SECRET_KEY),
    'ALGORITHM': 'HS256',
}

AUTH_USER_MODEL = 'auth.User'

# ─── ADMIN BRANDING ──────────────────────────────────────────────────────────
ADMIN_SITE_HEADER = 'VideoSaver Admin'
ADMIN_SITE_TITLE = 'VideoSaver Admin Portal'
ADMIN_INDEX_TITLE = 'Dashboard'

# ─── SECURITY (production) ───────────────────────────────────────────────────
SECURE_SSL_REDIRECT = env_bool(
    "DJANGO_SECURE_SSL_REDIRECT",
    default=False
)

if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 7
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = 'DENY'

# Where the yt-dlp browser cookie export file lives (optional, gitignored)
COOKIES_FILE = BASE_DIR / 'cookies.txt'
