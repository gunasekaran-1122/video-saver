# VideoSaver

A multi-user video and audio downloader. Users sign up with email OTP, download YouTube and Instagram videos or MP3 audio, and manage their history. Admins manage users and view analytics and audit logs.

## Features

- Email OTP signup, JWT login, forgot/reset password
- Download YouTube video (best / 1080p / 720p / 360p), Instagram video, or MP3 audio
- Video preview, live progress bar, cancel button
- Download history with search, filter, export to CSV / Excel / PDF
- Personal analytics, profile with avatar, light/dark theme
- Admin panel: user management, all downloads, platform analytics, audit logs
- Role-based access, Argon2 passwords, rate limiting

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router, Axios, Vite |
| Backend | Django 6, Django REST Framework, JWT |
| Database | PostgreSQL |
| Downloading | yt-dlp, ffmpeg |

## Project structure

```
video-downloader/
├── backend/     Django REST API (accounts, downloader, config)
├── frontend/    React app (src/pages, components, api, context)
├── README.md
└── .gitignore
```

## Prerequisites

- Python 3.12+
- Node.js 18+
- PostgreSQL 13+
- ffmpeg on your `PATH` (`ffmpeg -version` should work)

## Quick start

**1. Database**

```sql
CREATE DATABASE video_downloader;
CREATE USER videosaver_user WITH PASSWORD 'change-me';
GRANT ALL PRIVILEGES ON DATABASE video_downloader TO videosaver_user;
```

**2. Backend** (http://127.0.0.1:8000)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
python manage.py migrate
python manage.py createsuperuser   # becomes ADMIN automatically
python manage.py runserver
```

**3. Frontend** (http://localhost:5173)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

In development, Vite proxies `/api` to the backend, so no CORS setup is needed.

## Configuration

Edit `backend/.env` (never commit it). The important ones:

| Variable | Purpose |
|---|---|
| `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` | Long random secrets, different from each other |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | PostgreSQL connection |
| `DJANGO_ALLOWED_HOSTS` | Allowed hostnames |
| `CORS_ALLOWED_ORIGINS` | Frontend URL, e.g. `http://localhost:5173` |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | SMTP login (Gmail App Password). Leave blank to print OTPs in the terminal |

Frontend: `VITE_API_BASE_URL` (default `/api`). For production on a different domain, set the full backend URL and rebuild.

Optional: for some Instagram or age-restricted videos, save your browser cookies as `backend/cookies.txt` (git-ignored).

## Tests

```bash
cd backend
python manage.py test --settings=config.test_settings
```

## Deployment

- **Frontend:** `npm run build`, then host `frontend/dist/` on Vercel, Netlify or nginx (set Root Directory to `frontend`, and add a single-page-app fallback to `index.html`).
- **Backend:** run with gunicorn on a host with **persistent disk and ffmpeg** (VPS, Render, Railway, Docker). Serverless platforms like Vercel will not work. Set `DJANGO_DEBUG=False`, add the frontend URL to `CORS_ALLOWED_ORIGINS`, and use a long `--timeout` (downloads run inside the request).

## Known limitations

- Downloads run synchronously (no Celery/Redis queue yet)
- Files are stored on local disk, with no automatic cleanup

## Troubleshooting

- **ffmpeg not found:** install it and restart the terminal.
- **Database connection refused:** check PostgreSQL is running and the `DB_*` values.
- **CORS error:** add the exact frontend origin to `CORS_ALLOWED_ORIGINS`.
- **Downloads suddenly fail:** `pip install -U yt-dlp`.

## Legal notice

For downloading content you own or have permission to download, for personal use only. Downloading copyrighted material may violate YouTube's and Instagram's Terms of Service and copyright law.