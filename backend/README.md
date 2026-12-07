# VideoSaver — Backend

Django REST API for VideoSaver: JWT auth with email OTP, role-based access, downloads (yt-dlp + ffmpeg), history, analytics, exports and admin management. The React app is in [`../frontend`](../frontend).

## Features

- Register with email OTP, login, logout, forgot/reset password
- Download YouTube video, Instagram video, or MP3 audio
- Live progress (Server-Sent Events) and cancel
- History with search, filter, pagination; export to CSV / Excel / PDF
- Personal dashboard and analytics, profile and avatar
- Admin: manage users, view all downloads, platform analytics, audit logs
- Argon2 passwords, rate limiting, per-user data isolation

## Tech stack

Django 6, Django REST Framework, simplejwt, PostgreSQL, yt-dlp, ffmpeg, openpyxl, reportlab

## Prerequisites

- Python 3.12+
- PostgreSQL 13+
- ffmpeg on your `PATH` (`ffmpeg -version` should work)

## Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
```

Create the database:

```sql
CREATE DATABASE video_downloader;
CREATE USER videosaver_user WITH PASSWORD 'change-me';
GRANT ALL PRIVILEGES ON DATABASE video_downloader TO videosaver_user;
```

Edit `.env`, then:

```bash
python manage.py migrate
python manage.py createsuperuser   # becomes ADMIN automatically
python manage.py runserver         # http://127.0.0.1:8000
```

## Environment variables

Never commit `.env`.

| Variable | Purpose |
|---|---|
| `DJANGO_SECRET_KEY` | Django secret (long random string) |
| `JWT_SIGNING_KEY` | JWT signing key (different from the secret key) |
| `DJANGO_DEBUG` | `False` in production |
| `DJANGO_ALLOWED_HOSTS` | Allowed hostnames, comma-separated |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | PostgreSQL connection |
| `CORS_ALLOWED_ORIGINS` | Frontend URL, e.g. `http://localhost:5173` |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | SMTP login (Gmail App Password). Blank prints OTPs in the terminal |
| `MEDIA_ROOT` | Where files are stored (blank = `backend/media/`) |
| `SERVE_MEDIA` | `False` when nginx or object storage serves `/media/` |

Generate a key: `python -c "from django.core.management.utils import get_random_secret_key as k; print(k())"`

Optional: for some Instagram or age-restricted videos, save browser cookies (Netscape format) as `backend/cookies.txt`. It is git-ignored; never share it.

## API overview

All endpoints are under `/api/`. Send `Authorization: Bearer <access_token>`.

| Group | Endpoints |
|---|---|
| Auth | `auth/register/`, `verify-otp/`, `resend-otp/`, `login/`, `refresh/`, `logout/`, `forgot-password/`, `reset-password/` |
| Profile | `me/`, `me/email/verify/`, `me/delete/`, `me/settings/` |
| Downloads | `me/video-info/`, `me/downloads/youtube/`, `instagram/`, `audio/`, `cancel/`, `me/progress/<token>/` |
| History | `me/downloads/`, `me/downloads/<id>/`, `<id>/file/`, `clear/`, `export/csv/`, `excel/`, `pdf/` |
| Stats | `me/dashboard/`, `me/analytics/` |
| Admin | `admin/users/`, `admin/users/<id>/`, `admin/downloads/`, `admin/analytics/`, `admin/audit-logs/` |

Full routes: `accounts/urls.py` and `downloader/urls.py`. Django admin site: `/admin/`.

## Tests

```bash
python manage.py test --settings=config.test_settings
```

Uses a temporary SQLite database, so your PostgreSQL data is untouched.

## Deployment

```bash
pip install gunicorn
gunicorn config.wsgi:application --bind 0.0.0.0:8000 --timeout 600
```

- Set `DJANGO_DEBUG=False`, real `DJANGO_ALLOWED_HOSTS`, and the frontend URL in `CORS_ALLOWED_ORIGINS`.
- Set secrets as host environment variables; do not upload `.env`.
- Use a host with **persistent disk and ffmpeg** (VPS, Render, Railway, Docker). Vercel and other serverless platforms will not work.
- Downloads run inside the request, so keep a long `--timeout`.

## Known limitations

- Downloads are synchronous (no Celery/Redis queue yet)
- Files live on local disk with no automatic cleanup

## Troubleshooting

- **ffmpeg not found:** install it and restart the terminal.
- **Database connection refused:** check PostgreSQL is running and the `DB_*` values.
- **`permission denied for schema public`:** run `GRANT ALL ON SCHEMA public TO videosaver_user;` inside the database (PostgreSQL 15+).
- **CORS error:** add the exact frontend origin to `CORS_ALLOWED_ORIGINS`.
- **Downloads suddenly fail:** `pip install -U yt-dlp`.

## Legal notice

For content you own or have permission to download, for personal use only. Downloading copyrighted material may violate YouTube's and Instagram's Terms of Service and copyright law.